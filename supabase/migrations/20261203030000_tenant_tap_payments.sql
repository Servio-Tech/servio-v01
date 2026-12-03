-- Merchant-owned Tap configuration and private payment sessions.
-- The API key is intentionally unavailable through PostgREST; only the service-role
-- Edge Function can read or write it after verifying the tenant administrator.
CREATE TABLE IF NOT EXISTS public.restaurant_payment_settings (
  restaurant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'tap' CHECK (provider = 'tap'),
  api_key text,
  is_active boolean NOT NULL DEFAULT false,
  require_payment_confirmation boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT restaurant_payment_settings_required_needs_active
    CHECK (NOT require_payment_confirmation OR is_active)
);

ALTER TABLE public.restaurant_payment_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_payment_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.restaurant_payment_settings TO service_role;
GRANT SELECT (restaurant_id, provider, is_active, require_payment_confirmation, updated_at)
  ON TABLE public.restaurant_payment_settings TO authenticated;
CREATE POLICY restaurant_payment_settings_manager_read
  ON public.restaurant_payment_settings
  FOR SELECT TO authenticated
  USING (public.tenant_match(restaurant_id) AND public.is_current_tenant_admin());

COMMENT ON TABLE public.restaurant_payment_settings IS
  'Per-tenant Tap settings. The api_key column is server-only and is never granted to client roles.';
COMMENT ON COLUMN public.restaurant_payment_settings.api_key IS
  'Tap secret API key. Read and write only through the tenant-payments service-role Edge Function.';

CREATE TABLE IF NOT EXISTS public.restaurant_payment_transactions (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  request_id uuid NOT NULL UNIQUE,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  charge_id text UNIQUE,
  checkout_url text,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency IN ('SAR', 'AED', 'USD')),
  status text NOT NULL DEFAULT 'creating'
    CHECK (status IN ('creating', 'initiated', 'captured', 'failed')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  captured_at timestamptz,
  failed_at timestamptz
);
CREATE INDEX IF NOT EXISTS restaurant_payment_transactions_tenant_created_idx
  ON public.restaurant_payment_transactions (tenant_id, created_at DESC);
ALTER TABLE public.restaurant_payment_transactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_payment_transactions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.restaurant_payment_transactions TO service_role;

-- payment_pending is a private staging state: the customer can track it, but it is
-- not a kitchen order until Tap verifies the successful capture.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'preparing', 'ready', 'awaiting_payment', 'payment_pending', 'served', 'unclaimed', 'cancelled'));

CREATE OR REPLACE FUNCTION public.guard_required_online_payment_for_public_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.tracking_token_hash IS NOT NULL
     AND NEW.status = 'pending'
     AND COALESCE(NEW.payment_status, 'unpaid') = 'unpaid'
     AND EXISTS (
       SELECT 1
       FROM public.restaurant_payment_settings s
       WHERE s.restaurant_id = NEW.tenant_id
         AND s.provider = 'tap'
         AND s.is_active IS TRUE
         AND s.require_payment_confirmation IS TRUE
     ) THEN
    RAISE EXCEPTION 'ONLINE_PAYMENT_REQUIRED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS orders_guard_required_online_payment ON public.orders;
CREATE TRIGGER orders_guard_required_online_payment
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_required_online_payment_for_public_order();
REVOKE ALL ON FUNCTION public.guard_required_online_payment_for_public_order() FROM PUBLIC, anon, authenticated;

-- Idempotent service-role-only order creation for the Tap path. The client supplies
-- a random request ID and tracking token so safe retries do not create duplicate
-- orders or charges; the stored order contains only the token hash.
CREATE OR REPLACE FUNCTION public.create_public_payment_order_with_tracking(
  p_slug text,
  p_items jsonb,
  p_total_price numeric,
  p_table_number text,
  p_notes text,
  p_branch_slug text,
  p_tracking_token text,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_catalog
AS $function$
DECLARE
  result public.orders;
  existing_tx public.restaurant_payment_transactions;
  target_tenant_id uuid;
  target_branch_id uuid;
  normalized_table text := NULLIF(pg_catalog.btrim(p_table_number), '');
  safe_items jsonb;
  v_currency text;
  v_session_id uuid;
  v_token_hash text;
BEGIN
  IF p_request_id IS NULL OR p_tracking_token IS NULL OR p_tracking_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid payment request' USING ERRCODE = '22023';
  END IF;

  SELECT t.id INTO target_tenant_id
  FROM public.tenants t
  WHERE t.slug = pg_catalog.lower(pg_catalog.btrim(p_slug))
  LIMIT 1;
  target_branch_id := public.resolve_branch_id(p_slug, p_branch_slug);
  IF target_tenant_id IS NULL OR target_branch_id IS NULL THEN
    RAISE EXCEPTION 'Tenant or branch not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_payment_settings s
    WHERE s.restaurant_id = target_tenant_id
      AND s.provider = 'tap' AND s.is_active IS TRUE
      AND NULLIF(pg_catalog.btrim(s.api_key), '') IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'PAYMENT_GATEWAY_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(NULLIF(pg_catalog.btrim(st.currency), ''), 'SAR') INTO v_currency
  FROM public.store st WHERE st.tenant_id = target_tenant_id LIMIT 1;
  v_currency := COALESCE(v_currency, 'SAR');
  IF v_currency NOT IN ('SAR', 'AED', 'USD') THEN
    RAISE EXCEPTION 'Unsupported store currency' USING ERRCODE = '22023';
  END IF;

  v_token_hash := pg_catalog.encode(extensions.digest(p_tracking_token, 'sha256'), 'hex');
  SELECT * INTO existing_tx
  FROM public.restaurant_payment_transactions t
  WHERE t.request_id = p_request_id
  FOR UPDATE;
  IF FOUND THEN
    IF existing_tx.tenant_id <> target_tenant_id OR existing_tx.order_id IS NULL THEN
      RAISE EXCEPTION 'PAYMENT_REQUEST_CONFLICT' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO result FROM public.orders o
    WHERE o.id = existing_tx.order_id AND o.tracking_token_hash = v_token_hash;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PAYMENT_REQUEST_CONFLICT' USING ERRCODE = '23505';
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'order_id', result.id,
      'tracking_token', p_tracking_token,
      'payment_session_id', existing_tx.id,
      'payment_status', existing_tx.status,
      'status', result.status,
      'created_at', result.created_at,
      'total_price', result.total_price,
      'table_number', result.table_number
    );
  END IF;

  IF normalized_table IS NULL OR normalized_table = 'غير محدد' THEN
    normalized_table := 'غير محدد';
  ELSIF normalized_table <> 'كاشير' AND NOT EXISTS (
    SELECT 1 FROM public."table" tb
    WHERE tb.tenant_id = target_tenant_id
      AND tb.branch_id = target_branch_id
      AND tb.table_number::text = normalized_table
  ) THEN
    RAISE EXCEPTION 'Invalid table number for this branch' USING ERRCODE = '22023';
  END IF;

  safe_items := public.compact_public_order_items(COALESCE(p_items, '[]'::jsonb));
  INSERT INTO public.orders (
    tenant_id, branch_id, items, total_price, table_number, notes,
    status, is_completed, completed_at, payment_status, tracking_token_hash
  ) VALUES (
    target_tenant_id,
    target_branch_id,
    safe_items,
    COALESCE(p_total_price, 0),
    normalized_table,
    NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), ''),
    'payment_pending', false, NULL, 'unpaid', v_token_hash
  ) RETURNING * INTO result;

  INSERT INTO public.restaurant_payment_transactions (
    tenant_id, request_id, order_id, amount, currency, status
  ) VALUES (
    target_tenant_id, p_request_id, result.id, result.total_price, v_currency, 'creating'
  ) RETURNING id INTO v_session_id;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', result.id,
    'tracking_token', p_tracking_token,
    'payment_session_id', v_session_id,
    'payment_status', 'creating',
    'status', result.status,
    'created_at', result.created_at,
    'total_price', result.total_price,
    'table_number', result.table_number
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.create_public_payment_order_with_tracking(text, jsonb, numeric, text, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_payment_order_with_tracking(text, jsonb, numeric, text, text, text, text, uuid) TO service_role;

-- Update the payment session and its kitchen-order visibility in one database
-- transaction so a late failure event cannot cancel a charge already captured.
CREATE OR REPLACE FUNCTION public.finalize_restaurant_payment(
  p_transaction_id uuid,
  p_charge_id text,
  p_result text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  payment_tx public.restaurant_payment_transactions%ROWTYPE;
  payment_order public.orders%ROWTYPE;
BEGIN
  IF p_result IS NULL OR p_result NOT IN ('captured', 'failed') OR p_transaction_id IS NULL
     OR (p_charge_id IS NOT NULL AND NULLIF(pg_catalog.btrim(p_charge_id), '') IS NULL)
     OR (p_result = 'captured' AND p_charge_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid payment finalization' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO payment_tx
  FROM public.restaurant_payment_transactions t
  WHERE t.id = p_transaction_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment session not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_charge_id IS NOT NULL AND payment_tx.charge_id IS NOT NULL AND payment_tx.charge_id <> p_charge_id THEN
    RAISE EXCEPTION 'Payment charge mismatch' USING ERRCODE = '23505';
  END IF;

  SELECT * INTO payment_order
  FROM public.orders o
  WHERE o.id = payment_tx.order_id AND o.tenant_id = payment_tx.tenant_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment order not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_result = 'captured' THEN
    IF COALESCE(payment_order.payment_status, 'unpaid') <> 'paid'
       AND payment_order.status <> 'payment_pending'
       AND NOT (payment_tx.status = 'failed' AND payment_order.status = 'cancelled') THEN
      RAISE EXCEPTION 'Payment order state conflict' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.restaurant_payment_transactions
    SET charge_id = COALESCE(p_charge_id, payment_tx.charge_id), status = 'captured',
        captured_at = COALESCE(captured_at, pg_catalog.now()), updated_at = pg_catalog.now()
    WHERE id = payment_tx.id;
    UPDATE public.orders
    SET status = 'pending', payment_status = 'paid', paid_at = COALESCE(paid_at, pg_catalog.now()),
        payment_method = 'card', cash_amount = 0, card_amount = payment_tx.amount
    WHERE id = payment_order.id AND tenant_id = payment_tx.tenant_id
      AND COALESCE(payment_status, 'unpaid') <> 'paid';
    RETURN pg_catalog.jsonb_build_object('status', 'captured', 'order_id', payment_order.id);
  END IF;

  IF payment_tx.status = 'captured' OR COALESCE(payment_order.payment_status, 'unpaid') = 'paid' THEN
    UPDATE public.restaurant_payment_transactions
    SET charge_id = COALESCE(p_charge_id, payment_tx.charge_id), status = 'captured',
        captured_at = COALESCE(captured_at, pg_catalog.now()), updated_at = pg_catalog.now()
    WHERE id = payment_tx.id;
    RETURN pg_catalog.jsonb_build_object('status', 'captured', 'order_id', payment_order.id);
  END IF;

  UPDATE public.restaurant_payment_transactions
  SET charge_id = COALESCE(p_charge_id, payment_tx.charge_id), status = 'failed',
      failed_at = COALESCE(failed_at, pg_catalog.now()), updated_at = pg_catalog.now()
  WHERE id = payment_tx.id;
  UPDATE public.orders
  SET status = 'cancelled'
  WHERE id = payment_order.id AND tenant_id = payment_tx.tenant_id
    AND status = 'payment_pending';
  RETURN pg_catalog.jsonb_build_object('status', 'failed', 'order_id', payment_order.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.finalize_restaurant_payment(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_restaurant_payment(uuid, text, text) TO service_role;
