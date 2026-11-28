\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.expect_error(command text, expected_state text, expected_message text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual_state text; actual_message text;
BEGIN
  BEGIN
    EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_message = MESSAGE_TEXT;
    IF actual_state IS DISTINCT FROM expected_state OR
       (expected_message IS NOT NULL AND actual_message IS DISTINCT FROM expected_message) THEN
      RAISE EXCEPTION 'Unexpected error for %: [%] %, expected [%] %',
        command, actual_state, actual_message, expected_state, expected_message;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'SECURITY/VALIDATION FAILURE: command unexpectedly succeeded: %', command;
END;
$$;

-- The production schema already binds this validator; the disposable fixtures
-- install the same binding locally so NULL-method behavior is exercised in SQL.
CREATE TRIGGER order_fulfillment_payment_regression_validator
BEFORE INSERT OR UPDATE OF items, total_price, payment_status, payment_method,
  cash_amount, card_amount
ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.validate_order_pricing_and_split();

DO $test$
DECLARE
  v_tenant_id uuid;
  v_branch_id uuid;
  v_session_id uuid := 'f0000000-0000-0000-0000-000000000001';
  v_pending_id uuid := 'e0000000-0000-0000-0000-000000000014';
  v_ready_id uuid := 'e0000000-0000-0000-0000-000000000011';
  v_served_id uuid := 'e0000000-0000-0000-0000-000000000012';
  v_legacy_id uuid := 'e0000000-0000-0000-0000-000000000013';
  v_status text;
  v_completed boolean;
  v_completed_at timestamptz;
  v_payment text;
  v_total numeric;
  v_cash numeric;
  v_card numeric;
  v_other numeric;
BEGIN
  SELECT tenant_id, branch_id INTO v_tenant_id, v_branch_id
  FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_tenant_id IS NULL OR v_branch_id IS NULL THEN
    RAISE EXCEPTION 'security fixture cashier session missing';
  END IF;

  INSERT INTO public.menu_items(id, tenant_id, branch_id, name, price, available) VALUES
    ('d0000000-0000-0000-0000-000000000014', v_tenant_id, v_branch_id, 'Regression 3', 3, true),
    ('d0000000-0000-0000-0000-000000000011', v_tenant_id, v_branch_id, 'Regression 15', 15, true),
    ('d0000000-0000-0000-0000-000000000012', v_tenant_id, v_branch_id, 'Regression 10', 10, true),
    ('d0000000-0000-0000-0000-000000000013', v_tenant_id, v_branch_id, 'Regression 8', 8, true);

  -- A paid order counts in the shift immediately even if fulfillment is pending.
  INSERT INTO public.orders(
    id, tenant_id, branch_id, cashier_session_id, status, payment_status,
    payment_method, cash_amount, card_amount, total_price, items
  ) VALUES (
    v_pending_id, v_tenant_id, v_branch_id, v_session_id, 'pending', 'paid',
    'card', 0, 3, 3,
    jsonb_build_array(jsonb_build_object('id', 'd0000000-0000-0000-0000-000000000014', 'price', 3, 'quantity', 1))
  );
  SELECT total_sales, cash_sales, card_sales INTO v_total, v_cash, v_card
  FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_total <> 3 OR v_cash <> 0 OR v_card <> 3 THEN
    RAISE EXCEPTION 'paid pending order did not reach cashier totals';
  END IF;
  UPDATE public.orders SET status = 'preparing' WHERE id = v_pending_id;
  SELECT total_sales INTO v_total FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_total <> 3 THEN
    RAISE EXCEPTION 'paid in-progress order disappeared from cashier totals';
  END IF;

  -- Unpaid orders can become ready without being rewritten into a payment state.
  INSERT INTO public.orders(
    id, tenant_id, branch_id, cashier_session_id, status, payment_status,
    payment_method, total_price, items, is_completed, completed_at
  ) VALUES (
    v_ready_id, v_tenant_id, v_branch_id, v_session_id, 'ready', 'unpaid',
    NULL, 15,
    jsonb_build_array(jsonb_build_object('id', 'd0000000-0000-0000-0000-000000000011', 'price', 15, 'quantity', 1)),
    true, pg_catalog.now()
  );
  SELECT status, is_completed, completed_at INTO v_status, v_completed, v_completed_at
  FROM public.orders WHERE id = v_ready_id;
  IF v_status <> 'ready' OR v_completed OR v_completed_at IS NOT NULL THEN
    RAISE EXCEPTION 'ready unpaid order was rewritten or marked complete';
  END IF;

  -- Simulate the previous frontend's combined payment + served write. The
  -- compatibility guard records payment but requires a separate handoff action.
  UPDATE public.orders
  SET status = 'served', payment_status = 'paid', payment_method = 'cash',
      cash_amount = 15, card_amount = 0, paid_at = pg_catalog.now(),
      is_completed = true, completed_at = pg_catalog.now()
  WHERE id = v_ready_id;
  SELECT status, is_completed, completed_at, payment_status
  INTO v_status, v_completed, v_completed_at, v_payment
  FROM public.orders WHERE id = v_ready_id;
  IF v_status <> 'ready' OR v_completed OR v_completed_at IS NOT NULL OR v_payment <> 'paid' THEN
    RAISE EXCEPTION 'legacy payment write incorrectly implied handoff';
  END IF;

  SELECT total_sales, cash_sales INTO v_total, v_cash
  FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_total <> 18 OR v_cash <> 15 OR v_card <> 3 THEN
    RAISE EXCEPTION 'paid ready sale did not reach cashier totals';
  END IF;

  -- A distinct handoff action completes fulfillment without changing payment.
  UPDATE public.orders SET status = 'served' WHERE id = v_ready_id;
  SELECT status, is_completed, completed_at, payment_status
  INTO v_status, v_completed, v_completed_at, v_payment
  FROM public.orders WHERE id = v_ready_id;
  IF v_status <> 'served' OR NOT v_completed OR v_completed_at IS NULL OR v_payment <> 'paid' THEN
    RAISE EXCEPTION 'explicit handoff did not complete fulfillment';
  END IF;

  -- Unpaid handoff is also valid and remains outstanding until a later payment.
  INSERT INTO public.orders(
    id, tenant_id, branch_id, cashier_session_id, status, payment_status,
    payment_method, total_price, items, is_completed, completed_at
  ) VALUES (
    v_served_id, v_tenant_id, v_branch_id, v_session_id, 'served', 'unpaid',
    NULL, 10,
    jsonb_build_array(jsonb_build_object('id', 'd0000000-0000-0000-0000-000000000012', 'price', 10, 'quantity', 1)),
    false, NULL
  );
  SELECT status, is_completed, completed_at INTO v_status, v_completed, v_completed_at
  FROM public.orders WHERE id = v_served_id;
  IF v_status <> 'served' OR NOT v_completed OR v_completed_at IS NULL THEN
    RAISE EXCEPTION 'served unpaid order did not retain fulfillment state';
  END IF;
  SELECT total_sales INTO v_total FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_total <> 18 THEN
    RAISE EXCEPTION 'served unpaid order was counted as revenue';
  END IF;

  -- An unspecified method is accepted only with zero cash/card portions.
  PERFORM pg_temp.expect_error(
    format('UPDATE public.orders SET payment_status = %L, payment_method = NULL, cash_amount = 1, card_amount = 0 WHERE id = %L', 'paid', v_served_id),
    '22023', 'Unspecified payment cannot contain cash or card portions'
  );
  PERFORM pg_temp.expect_error(
    format('UPDATE public.orders SET payment_status = %L, payment_method = NULL, cash_amount = 0, card_amount = 1 WHERE id = %L', 'paid', v_served_id),
    '22023', 'Unspecified payment cannot contain cash or card portions'
  );
  UPDATE public.orders
  SET payment_status = 'paid', payment_method = NULL,
      cash_amount = 0, card_amount = 0, paid_at = pg_catalog.now()
  WHERE id = v_served_id;
  SELECT status, is_completed, payment_status
  INTO v_status, v_completed, v_payment
  FROM public.orders WHERE id = v_served_id;
  IF v_status <> 'served' OR NOT v_completed OR v_payment <> 'paid' THEN
    RAISE EXCEPTION 'collecting later payment changed served fulfillment';
  END IF;
  SELECT total_sales, cash_sales, other_sales INTO v_total, v_cash, v_other
  FROM public.cashier_sessions WHERE id = v_session_id;
  IF v_total <> 28 OR v_cash <> 15 OR v_card <> 3 OR v_other <> 10 THEN
    RAISE EXCEPTION 'unspecified paid order did not reconcile to the other-method bucket';
  END IF;

  -- A stale client writing the legacy state is normalized to ready, not served.
  INSERT INTO public.orders(
    id, tenant_id, branch_id, cashier_session_id, status, payment_status,
    payment_method, total_price, items, is_completed, completed_at
  ) VALUES (
    v_legacy_id, v_tenant_id, v_branch_id, v_session_id, 'awaiting_payment', 'unpaid',
    NULL, 8,
    jsonb_build_array(jsonb_build_object('id', 'd0000000-0000-0000-0000-000000000013', 'price', 8, 'quantity', 1)),
    true, pg_catalog.now()
  );
  SELECT status, is_completed, completed_at INTO v_status, v_completed, v_completed_at
  FROM public.orders WHERE id = v_legacy_id;
  IF v_status <> 'ready' OR v_completed OR v_completed_at IS NOT NULL THEN
    RAISE EXCEPTION 'legacy awaiting_payment state was not normalized to ready';
  END IF;

  -- Prove the preserved public RPC still enforces the subscription gate instead
  -- of reaching its now-replaced private implementation.
  UPDATE public.tenant_subscriptions
  SET starts_at = pg_catalog.now() - interval '2 seconds',
      ends_at = pg_catalog.now() - interval '1 second'
  WHERE tenant_id = v_tenant_id;
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
  PERFORM pg_temp.expect_error(
    'SELECT public.close_cashier_session(''ffffffff-ffff-ffff-ffff-ffffffffffff'', 0, NULL)',
    '42501', 'Service unavailable'
  );
END;
$test$;
ROLLBACK;
