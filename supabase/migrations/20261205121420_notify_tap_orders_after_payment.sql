-- Online Tap orders are created as payment_pending before the payer leaves for Tap.
-- Do not notify the store at checkout creation; notify only after payment is captured.
CREATE OR REPLACE FUNCTION public.queue_new_cashier_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net, pg_temp
AS $$
DECLARE
  v_secret text;
  v_event_type text;
BEGIN
  v_event_type := CASE WHEN TG_TABLE_NAME = 'orders' THEN 'order' ELSE 'waiter_call' END;

  IF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'INSERT' AND NEW.status = 'payment_pending' THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NOT (
      OLD.status = 'payment_pending'
      AND NEW.status = 'pending'
      AND COALESCE(OLD.payment_status, 'unpaid') <> 'paid'
      AND NEW.payment_status = 'paid'
    ) THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'servio_notify_webhook_secret'
  LIMIT 1;

  IF v_secret IS NULL THEN
    RAISE WARNING 'SERVIO Web Push secret is not configured; notification was skipped';
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := 'https://servio-mvp.vercel.app/api/notifications/dispatch',
    body := jsonb_build_object('event_type', v_event_type, 'event_id', NEW.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret
    ),
    timeout_milliseconds := 3000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'SERVIO Web Push enqueue failed for % (SQLSTATE %)', TG_TABLE_NAME, SQLSTATE;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_new_cashier_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_queue_cashier_notification ON public.orders;
CREATE TRIGGER orders_queue_cashier_notification
AFTER INSERT OR UPDATE OF payment_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.queue_new_cashier_notification();
