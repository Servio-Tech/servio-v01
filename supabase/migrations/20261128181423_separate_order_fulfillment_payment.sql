-- Fulfillment and payment are independent facts: a ready order may be paid or
-- unpaid, and a served order may remain unpaid until the cashier collects it.
-- Keep the public cashier RPC wrappers intact: they enforce subscription access.
DO $$
BEGIN
  IF pg_catalog.to_regprocedure('servio_subscription_private.close_cashier_session(uuid,numeric,text)') IS NULL
     OR pg_catalog.to_regprocedure('servio_subscription_private.refresh_cashier_session_totals(uuid)') IS NULL
     OR pg_catalog.to_regprocedure('public.close_cashier_session(uuid,numeric,text)') IS NULL
     OR pg_catalog.to_regprocedure('public.refresh_cashier_session_totals(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Expected subscription-gated cashier session RPCs are not installed';
  END IF;

  IF pg_catalog.strpos(
       pg_catalog.pg_get_functiondef('public.close_cashier_session(uuid,numeric,text)'::pg_catalog.regprocedure),
       'servio_subscription_private.close_cashier_session'
     ) = 0
     OR pg_catalog.strpos(
       pg_catalog.pg_get_functiondef('public.close_cashier_session(uuid,numeric,text)'::pg_catalog.regprocedure),
       'platform_subscription_current_user_allowed'
     ) = 0
     OR pg_catalog.strpos(
       pg_catalog.pg_get_functiondef('public.refresh_cashier_session_totals(uuid)'::pg_catalog.regprocedure),
       'servio_subscription_private.refresh_cashier_session_totals'
     ) = 0 THEN
    RAISE EXCEPTION 'Expected subscription-gated cashier session RPC wrappers are not installed';
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS orders_guard_ready_payment_state ON public.orders;
DROP TRIGGER IF EXISTS orders_guard_unpaid_completion_state ON public.orders;
DROP TRIGGER IF EXISTS orders_sync_fulfillment_completion ON public.orders;

CREATE OR REPLACE FUNCTION public.sync_order_fulfillment_completion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  -- Older clients submitted payment and "served" in one write when settling an
  -- awaiting-payment order. Treat that as payment only; handoff needs its own write.
  IF TG_OP = 'UPDATE'
     AND OLD.status IN ('ready', 'awaiting_payment')
     AND NEW.status = 'served'
     AND COALESCE(OLD.payment_status, 'unpaid') <> 'paid'
     AND COALESCE(NEW.payment_status, 'unpaid') = 'paid' THEN
    NEW.status := 'ready';
  END IF;

  -- Compatibility for stale clients still writing the legacy payment queue state.
  IF NEW.status = 'awaiting_payment' THEN
    NEW.status := 'ready';
  END IF;

  IF NEW.status IN ('served', 'unclaimed', 'cancelled') THEN
    NEW.is_completed := true;
    NEW.completed_at := COALESCE(NEW.completed_at, pg_catalog.now());
  ELSE
    NEW.is_completed := false;
    NEW.completed_at := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER orders_sync_fulfillment_completion
BEFORE INSERT OR UPDATE OF status, payment_status, is_completed, completed_at
ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.sync_order_fulfillment_completion();

-- Normalize any legacy payment-queue rows after removing the old state guards.
UPDATE public.orders
SET status = 'ready', is_completed = false, completed_at = NULL
WHERE status = 'awaiting_payment';

COMMENT ON FUNCTION public.sync_order_fulfillment_completion() IS
  'Keeps completion fields aligned with fulfillment status and prevents legacy payment settlement from implying customer handoff.';

-- A NULL method is the explicit Unspecified selection. It is valid only when no
-- cash or card split is claimed; all other price, item and split checks remain.
CREATE OR REPLACE FUNCTION public.validate_order_pricing_and_split()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_line jsonb;
  v_item public.menu_items%ROWTYPE;
  v_raw_id text;
  v_item_id uuid;
  v_quantity numeric;
  v_client_price numeric;
  v_expected_total numeric := 0;
  v_total numeric;
  v_payment_status text := COALESCE(NEW.payment_status, 'unpaid');
  v_method text := NEW.payment_method;
  v_cash numeric := COALESCE(NEW.cash_amount, 0);
  v_card numeric := COALESCE(NEW.card_amount, 0);
  v_validate_items boolean := TG_OP = 'INSERT' OR NEW.items IS DISTINCT FROM OLD.items OR NEW.total_price IS DISTINCT FROM OLD.total_price;
BEGIN
  IF v_validate_items AND (NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' OR jsonb_array_length(NEW.items) = 0) THEN
    RAISE EXCEPTION 'Order must contain menu items' USING ERRCODE = '22023';
  END IF;
  IF v_validate_items AND NEW.branch_id IS NULL THEN
    RAISE EXCEPTION 'Order branch is required' USING ERRCODE = '22023';
  END IF;

  IF v_validate_items THEN
    FOR v_line IN SELECT value FROM jsonb_array_elements(NEW.items) AS line(value)
    LOOP
      IF jsonb_typeof(v_line) <> 'object' THEN
        RAISE EXCEPTION 'Order contains an invalid menu item' USING ERRCODE = '22023';
      END IF;
      v_raw_id := COALESCE(NULLIF(v_line ->> 'id', ''), NULLIF(v_line ->> 'menu_item_id', ''));
      BEGIN
        v_item_id := v_raw_id::uuid;
      EXCEPTION WHEN invalid_text_representation OR null_value_not_allowed THEN
        RAISE EXCEPTION 'Order contains an invalid menu item' USING ERRCODE = '22023';
      END;
      IF COALESCE(v_line ->> 'quantity', '') !~ '^[0-9]+$' THEN
        RAISE EXCEPTION 'Order quantity must be a positive integer' USING ERRCODE = '22023';
      END IF;
      v_quantity := (v_line ->> 'quantity')::numeric;
      IF v_quantity < 1 OR v_quantity > 100 OR v_quantity <> trunc(v_quantity) THEN
        RAISE EXCEPTION 'Order quantity must be an integer between 1 and 100' USING ERRCODE = '22023';
      END IF;

      SELECT mi.* INTO v_item
      FROM public.menu_items mi
      WHERE mi.id = v_item_id
        AND mi.tenant_id = NEW.tenant_id
        AND mi.branch_id = NEW.branch_id
        AND mi.available IS TRUE
      LIMIT 1;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'MENU_ITEM_NOT_IN_BRANCH_OR_UNAVAILABLE' USING ERRCODE = 'P0001';
      END IF;
      BEGIN
        v_client_price := (v_line ->> 'price')::numeric;
      EXCEPTION WHEN invalid_text_representation OR null_value_not_allowed THEN
        RAISE EXCEPTION 'Order item price is invalid' USING ERRCODE = '22023';
      END;
      IF v_client_price IS NULL OR v_client_price < 0 OR v_client_price <> v_item.price THEN
        RAISE EXCEPTION 'ORDER_ITEM_PRICE_MISMATCH' USING ERRCODE = '22023';
      END IF;
      v_expected_total := v_expected_total + (v_item.price * v_quantity);
    END LOOP;
  END IF;

  v_total := COALESCE(NEW.total_price, 0);
  IF v_validate_items AND (v_total <= 0 OR v_total <> v_expected_total) THEN
    RAISE EXCEPTION 'ORDER_TOTAL_MISMATCH' USING ERRCODE = '22023';
  END IF;
  IF v_payment_status = 'paid' THEN
    IF v_cash < 0 OR v_card < 0 THEN
      RAISE EXCEPTION 'Split payment amounts cannot be negative' USING ERRCODE = '22023';
    END IF;
    IF v_method IS NULL AND (v_cash <> 0 OR v_card <> 0) THEN
      RAISE EXCEPTION 'Unspecified payment cannot contain cash or card portions' USING ERRCODE = '22023';
    ELSIF v_method = 'split' AND v_cash + v_card <> v_total THEN
      RAISE EXCEPTION 'Split payment must equal the order total' USING ERRCODE = '22023';
    ELSIF v_method = 'cash' AND v_cash <> v_total THEN
      RAISE EXCEPTION 'Cash payment must equal the order total' USING ERRCODE = '22023';
    ELSIF v_method = 'card' AND v_card <> v_total THEN
      RAISE EXCEPTION 'Card payment must equal the order total' USING ERRCODE = '22023';
    ELSIF v_method IN ('wallet', 'transfer', 'other') AND (v_cash <> 0 OR v_card <> 0) THEN
      RAISE EXCEPTION 'Non-cash payments cannot contain cash or card portions' USING ERRCODE = '22023';
    END IF;
  ELSIF v_payment_status = 'unpaid' AND (v_method IS NOT NULL OR v_cash <> 0 OR v_card <> 0) THEN
    RAISE EXCEPTION 'Unpaid orders cannot contain payment details' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

-- Preserve the definer-only implementation; the public refresh RPC wrapper is
-- left untouched so subscription checks and its ACL remain in force.
CREATE OR REPLACE FUNCTION servio_subscription_private.refresh_cashier_session_totals(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_session_id IS NULL THEN RETURN; END IF;
  PERFORM 1 FROM public.cashier_sessions cs WHERE cs.id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE public.cashier_sessions cs
  SET total_sales = s.total_sales,
      cash_sales = s.cash_sales,
      card_sales = s.card_sales,
      wallet_sales = s.wallet_sales,
      transfer_sales = s.transfer_sales,
      other_sales = s.other_sales
  FROM (
    SELECT
      COALESCE(pg_catalog.sum(o.total_price), 0)::numeric(12,2) AS total_sales,
      COALESCE(pg_catalog.sum(CASE WHEN o.payment_method = 'split' THEN COALESCE(o.cash_amount,0) WHEN o.payment_method = 'cash' THEN o.total_price ELSE 0 END), 0)::numeric(12,2) AS cash_sales,
      COALESCE(pg_catalog.sum(CASE WHEN o.payment_method = 'split' THEN COALESCE(o.card_amount,0) WHEN o.payment_method = 'card' THEN o.total_price ELSE 0 END), 0)::numeric(12,2) AS card_sales,
      COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method = 'wallet'), 0)::numeric(12,2) AS wallet_sales,
      COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method = 'transfer'), 0)::numeric(12,2) AS transfer_sales,
      COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method IS NULL OR o.payment_method = 'other'), 0)::numeric(12,2) AS other_sales
    FROM public.orders o
    WHERE o.cashier_session_id = p_session_id
      AND o.status <> 'cancelled'
      AND COALESCE(o.payment_status, 'unpaid') = 'paid'
  ) s
  WHERE cs.id = p_session_id;
END;
$$;

-- Update the private implementation only. The public function is a wrapper
-- that enforces the active-subscription gate before delegating here.
CREATE OR REPLACE FUNCTION servio_subscription_private.close_cashier_session(p_session_id uuid, p_closing_cash numeric, p_notes text DEFAULT NULL)
RETURNS public.cashier_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  result public.cashier_sessions%ROWTYPE;
  v_tenant uuid;
  v_role text;
  v_total numeric;
  v_cash numeric;
  v_card numeric;
  v_wallet numeric;
  v_transfer numeric;
  v_other numeric;
BEGIN
  IF p_closing_cash IS NULL OR p_closing_cash < 0 OR p_closing_cash::text IN ('NaN', 'Infinity', '-Infinity') THEN
    RAISE EXCEPTION 'Closing cash must be finite and non-negative' USING ERRCODE = '22023';
  END IF;

  -- Lock the requesting profile so a concurrent role/tenant change cannot
  -- authorize a stale close. Inaccessible and non-existent shifts are identical.
  SELECT p.tenant_id, p.role INTO v_tenant, v_role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.role IN ('admin', 'cashier')
  FOR SHARE;
  IF NOT FOUND OR v_tenant IS NULL THEN
    RAISE EXCEPTION 'Open cashier session not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT cs.* INTO result
  FROM public.cashier_sessions cs
  WHERE cs.id = p_session_id
    AND cs.tenant_id = v_tenant
    AND cs.status = 'open'
    AND EXISTS (SELECT 1 FROM public.branches b WHERE b.id = cs.branch_id AND b.tenant_id = cs.tenant_id)
    AND EXISTS (
      SELECT 1 FROM public.cashiers c
      WHERE c.id = cs.cashier_id AND c.tenant_id = cs.tenant_id
        AND (v_role = 'admin' OR (v_role = 'cashier' AND cs.auth_user_id = auth.uid()
          AND c.auth_user_id = auth.uid() AND c.is_active IS TRUE))
    )
  FOR UPDATE OF cs;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Open cashier session not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(pg_catalog.sum(o.total_price), 0),
    COALESCE(pg_catalog.sum(CASE WHEN o.payment_method = 'cash' THEN o.total_price WHEN o.payment_method = 'split' THEN COALESCE(o.cash_amount,0) ELSE 0 END), 0),
    COALESCE(pg_catalog.sum(CASE WHEN o.payment_method = 'card' THEN o.total_price WHEN o.payment_method = 'split' THEN COALESCE(o.card_amount,0) ELSE 0 END), 0),
    COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method = 'wallet'), 0),
    COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method = 'transfer'), 0),
    COALESCE(pg_catalog.sum(o.total_price) FILTER (WHERE o.payment_method = 'other' OR o.payment_method IS NULL), 0)
  INTO v_total, v_cash, v_card, v_wallet, v_transfer, v_other
  FROM public.orders o
  WHERE o.cashier_session_id = result.id
    AND o.status <> 'cancelled'
    AND COALESCE(o.payment_status, 'unpaid') = 'paid';

  IF v_total <> v_cash + v_card + v_wallet + v_transfer + v_other THEN
    RAISE EXCEPTION 'SHIFT_PAYMENT_RECONCILIATION_MISMATCH';
  END IF;

  UPDATE public.cashier_sessions cs
  SET status = 'closed',
      closed_at = pg_catalog.now(),
      closing_cash = p_closing_cash,
      notes = NULLIF(pg_catalog.btrim(p_notes), ''),
      total_sales = v_total,
      cash_sales = v_cash,
      card_sales = v_card,
      wallet_sales = v_wallet,
      transfer_sales = v_transfer,
      other_sales = v_other
  WHERE cs.id = result.id
  RETURNING cs.* INTO result;
  RETURN result;
END;
$$;
