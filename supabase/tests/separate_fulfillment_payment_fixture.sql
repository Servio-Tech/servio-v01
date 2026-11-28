-- Disposable local fixture for the new migration's public wrapper preconditions.
-- The production subscription wrapper migration creates refresh_cashier_session_totals;
-- close_cashier_session is not present in the legacy RPC subset, so model its exact
-- public-to-private delegation and subscription gate here.
CREATE FUNCTION servio_subscription_private.close_cashier_session(
  p_session_id uuid,
  p_closing_cash numeric,
  p_notes text DEFAULT NULL
)
RETURNS public.cashier_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION servio_subscription_private.close_cashier_session(uuid,numeric,text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.close_cashier_session(
  p_session_id uuid,
  p_closing_cash numeric,
  p_notes text DEFAULT NULL
)
RETURNS public.cashier_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.role() = 'authenticated'
     AND NOT public.platform_subscription_current_user_allowed() THEN
    RAISE EXCEPTION 'Service unavailable' USING ERRCODE = '42501';
  END IF;
  RETURN servio_subscription_private.close_cashier_session(
    p_session_id, p_closing_cash, p_notes
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.close_cashier_session(uuid,numeric,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_cashier_session(uuid,numeric,text)
  TO authenticated, service_role;
