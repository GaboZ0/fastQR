-- PayPal Sandbox: atomic, idempotent fulfilment routines.
-- Only service_role may invoke these functions; browser clients cannot grant benefits.

CREATE OR REPLACE FUNCTION public.paypal_fulfill_credit_order(
  p_order_id uuid,
  p_provider_payment_id text,
  p_amount numeric,
  p_currency text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.credit_orders%ROWTYPE;
  v_lot_id uuid;
BEGIN
  IF p_order_id IS NULL OR NULLIF(trim(p_provider_payment_id), '') IS NULL
     OR p_amount IS NULL OR p_amount <= 0 OR p_currency IS DISTINCT FROM 'USD' THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_order FROM public.credit_orders
  WHERE id = p_order_id AND provider = 'paypal'
  FOR UPDATE;
  IF NOT FOUND OR v_order.provider_environment <> 'test' THEN RETURN FALSE; END IF;

  IF v_order.status = 'approved' THEN
    RETURN v_order.provider_payment_id = p_provider_payment_id;
  END IF;
  IF v_order.status <> 'pending'
     OR v_order.amount_usd IS DISTINCT FROM p_amount
     OR EXISTS (
       SELECT 1 FROM public.credit_orders
       WHERE provider = 'paypal' AND provider_payment_id = p_provider_payment_id
         AND id <> p_order_id
     ) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.credit_orders
  SET status = 'approved', provider_payment_id = p_provider_payment_id,
      approved_at = now(), updated_at = now()
  WHERE id = p_order_id;

  INSERT INTO public.credit_lots (
    user_id, order_id, credit_type, credits_granted, credits_remaining,
    credited_at, expires_at, status
  ) VALUES (
    v_order.user_id, v_order.id, v_order.credit_type,
    v_order.credits_granted, v_order.credits_granted,
    now(), now() + interval '1 year', 'active'
  ) RETURNING id INTO v_lot_id;

  INSERT INTO public.credit_transactions (
    user_id, lot_id, order_id, credit_type, transaction_type,
    credits_delta, description, metadata
  ) VALUES (
    v_order.user_id, v_lot_id, v_order.id, v_order.credit_type, 'purchase',
    v_order.credits_granted,
    CASE WHEN v_order.credit_type = 'dynamic_qr'
      THEN 'Compra de créditos para QR dinámicos'
      ELSE 'Compra de créditos para enlaces cortos' END,
    jsonb_build_object('provider','paypal','provider_payment_id',p_provider_payment_id)
  );

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.paypal_fulfill_premium_payment(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_amount numeric,
  p_currency text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment public.premium_payments%ROWTYPE;
  v_new_until timestamptz;
BEGIN
  IF p_payment_id IS NULL OR NULLIF(trim(p_provider_payment_id), '') IS NULL
     OR p_amount IS NULL OR p_amount <= 0 OR p_currency IS DISTINCT FROM 'USD' THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_payment FROM public.premium_payments
  WHERE id = p_payment_id AND provider = 'paypal'
  FOR UPDATE;
  IF NOT FOUND OR v_payment.payment_type <> 'one_time'
     OR v_payment.metadata->>'environment' <> 'sandbox'
     OR v_payment.duration_months NOT IN (6,12)
     OR v_payment.plan_code NOT IN ('premium_6m','premium_12m')
     OR v_payment.currency <> 'USD'
     OR v_payment.amount IS DISTINCT FROM p_amount
     OR v_payment.reference_amount_usd IS DISTINCT FROM p_amount THEN
    RETURN FALSE;
  END IF;

  IF v_payment.status = 'approved' THEN
    RETURN v_payment.provider_payment_id = p_provider_payment_id;
  END IF;
  IF v_payment.status <> 'pending'
     OR EXISTS (
       SELECT 1 FROM public.premium_payments
       WHERE provider = 'paypal' AND provider_payment_id = p_provider_payment_id
         AND id <> p_payment_id
     ) THEN
    RETURN FALSE;
  END IF;

  SELECT GREATEST(COALESCE(premium_until, now()), now())
  INTO v_new_until
  FROM public.profiles WHERE id = v_payment.user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  UPDATE public.profiles
  SET plan = 'premium',
      premium_until = v_new_until + make_interval(months => v_payment.duration_months)
  WHERE id = v_payment.user_id;

  UPDATE public.premium_payments
  SET status = 'approved', provider_payment_id = p_provider_payment_id,
      approved_at = now(), updated_at = now()
  WHERE id = p_payment_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.paypal_fulfill_credit_order(uuid,text,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.paypal_fulfill_premium_payment(uuid,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_credit_order(uuid,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_premium_payment(uuid,text,numeric,text) TO service_role;
