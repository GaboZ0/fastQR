-- Extend atomic PayPal fulfilment to both historical Sandbox and real LIVE transactions.
-- Existing test rows remain isolated; LIVE rows use provider_environment='production' and metadata.environment='live'.
-- Tighten PayPal fulfilment predicates: reject missing metadata and nullable plan fields.
CREATE OR REPLACE FUNCTION public.paypal_fulfill_credit_order(
  p_order_id uuid, p_provider_payment_id text, p_amount numeric, p_currency text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_order public.credit_orders%ROWTYPE; v_lot_id uuid;
BEGIN
  IF p_order_id IS NULL OR NULLIF(trim(p_provider_payment_id),'') IS NULL
     OR p_amount IS NULL OR p_amount <= 0 OR p_currency IS DISTINCT FROM 'USD' THEN RETURN FALSE; END IF;
  SELECT * INTO v_order FROM public.credit_orders WHERE id=p_order_id AND provider='paypal' FOR UPDATE;
  IF NOT FOUND OR NOT ((v_order.provider_environment = 'test' AND v_order.metadata->>'environment' = 'sandbox') OR (v_order.provider_environment = 'production' AND v_order.metadata->>'environment' = 'live'))
     OR v_order.currency IS DISTINCT FROM 'ARS'
     OR v_order.metadata->>'payment_currency' IS DISTINCT FROM 'USD' THEN RETURN FALSE; END IF;
  IF v_order.status='approved' THEN RETURN v_order.provider_payment_id=p_provider_payment_id; END IF;
  IF v_order.status<>'pending' OR v_order.amount_usd IS DISTINCT FROM p_amount
     OR EXISTS(SELECT 1 FROM public.credit_orders WHERE provider='paypal'
       AND provider_payment_id=p_provider_payment_id AND id<>p_order_id) THEN RETURN FALSE; END IF;
  UPDATE public.credit_orders SET status='approved',provider_payment_id=p_provider_payment_id,
    approved_at=now(),updated_at=now() WHERE id=p_order_id;
  INSERT INTO public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status)
  VALUES(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,now(),now()+interval '1 year','active')
  RETURNING id INTO v_lot_id;
  INSERT INTO public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata)
  VALUES(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,
    CASE WHEN v_order.credit_type='dynamic_qr' THEN 'Compra de créditos para QR dinámicos' ELSE 'Compra de créditos para enlaces cortos' END,
    jsonb_build_object('provider','paypal','provider_payment_id',p_provider_payment_id));
  RETURN TRUE;
END; $$;

CREATE OR REPLACE FUNCTION public.paypal_fulfill_premium_payment(
  p_payment_id uuid,p_provider_payment_id text,p_amount numeric,p_currency text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_payment public.premium_payments%ROWTYPE; v_new_until timestamptz;
BEGIN
  IF p_payment_id IS NULL OR NULLIF(trim(p_provider_payment_id),'') IS NULL
     OR p_amount IS NULL OR p_amount<=0 OR p_currency IS DISTINCT FROM 'USD' THEN RETURN FALSE; END IF;
  SELECT * INTO v_payment FROM public.premium_payments WHERE id=p_payment_id AND provider='paypal' FOR UPDATE;
  IF NOT FOUND OR v_payment.payment_type IS DISTINCT FROM 'one_time'
     OR v_payment.metadata->>'environment' IS NULL OR v_payment.metadata->>'environment' NOT IN ('sandbox','live')
     OR v_payment.duration_months IS NULL OR v_payment.duration_months NOT IN (6,12)
     OR v_payment.plan_code IS NULL OR v_payment.plan_code NOT IN ('premium_6m','premium_12m')
     OR v_payment.currency IS DISTINCT FROM 'USD'
     OR v_payment.amount IS DISTINCT FROM p_amount
     OR v_payment.reference_amount_usd IS DISTINCT FROM p_amount THEN RETURN FALSE; END IF;
  IF v_payment.status='approved' THEN RETURN v_payment.provider_payment_id=p_provider_payment_id; END IF;
  IF v_payment.status<>'pending' OR EXISTS(SELECT 1 FROM public.premium_payments
    WHERE provider='paypal' AND provider_payment_id=p_provider_payment_id AND id<>p_payment_id) THEN RETURN FALSE; END IF;
  SELECT GREATEST(COALESCE(premium_until,now()),now()) INTO v_new_until
  FROM public.profiles WHERE id=v_payment.user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  UPDATE public.profiles SET plan='premium',premium_until=v_new_until+make_interval(months=>v_payment.duration_months)
  WHERE id=v_payment.user_id;
  UPDATE public.premium_payments SET status='approved',provider_payment_id=p_provider_payment_id,
    approved_at=now(),updated_at=now() WHERE id=p_payment_id;
  RETURN TRUE;
END; $$;

CREATE OR REPLACE FUNCTION public.paypal_fulfill_subscription_payment(
  p_subscription_id uuid,p_provider_payment_id text,p_amount numeric,p_currency text,p_paid_at timestamptz DEFAULT now()
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_sub public.premium_subscriptions%ROWTYPE; v_existing public.premium_payments%ROWTYPE;
  v_paid_at timestamptz:=COALESCE(p_paid_at,now()); v_start timestamptz; v_end timestamptz;
BEGIN
  IF p_subscription_id IS NULL OR NULLIF(trim(p_provider_payment_id),'') IS NULL
     OR p_amount IS NULL OR p_amount<=0 OR p_currency IS DISTINCT FROM 'USD' THEN RETURN FALSE; END IF;
  SELECT * INTO v_sub FROM public.premium_subscriptions WHERE id=p_subscription_id AND provider='paypal' FOR UPDATE;
  IF NOT FOUND OR v_sub.provider_environment NOT IN ('test','production')
     OR v_sub.plan_code IS DISTINCT FROM 'premium_monthly'
     OR v_sub.reference_amount_usd IS DISTINCT FROM 3
     OR v_sub.status NOT IN ('pending','authorized','active','past_due') THEN RETURN FALSE; END IF;
  SELECT * INTO v_existing FROM public.premium_payments
    WHERE provider='paypal' AND provider_payment_id=p_provider_payment_id LIMIT 1;
  IF FOUND THEN RETURN v_existing.user_id=v_sub.user_id AND v_existing.status='approved'
    AND v_existing.payment_type='subscription'; END IF;
  IF p_amount IS DISTINCT FROM 3 OR (v_sub.last_payment_at IS NOT NULL AND v_paid_at<=v_sub.last_payment_at) THEN RETURN FALSE; END IF;
  PERFORM 1 FROM public.profiles WHERE id=v_sub.user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  INSERT INTO public.premium_payments(user_id,provider,provider_payment_id,payment_type,status,amount,currency,approved_at,reference_amount_usd,plan_code,duration_months,metadata)
  VALUES(v_sub.user_id,'paypal',p_provider_payment_id,'subscription','approved',p_amount,'USD',v_paid_at,3,'premium_monthly',1,
    jsonb_build_object('environment',CASE WHEN v_sub.provider_environment='production' THEN 'live' ELSE 'sandbox' END,'subscription_id',v_sub.provider_subscription_id));
  UPDATE public.profiles SET plan='premium',premium_until=GREATEST(COALESCE(premium_until,v_paid_at),v_paid_at)+interval '1 month'
  WHERE id=v_sub.user_id;
  v_start:=GREATEST(COALESCE(v_sub.current_period_end,v_paid_at),v_paid_at); v_end:=v_start+interval '1 month';
  UPDATE public.premium_subscriptions SET current_period_start=v_start,current_period_end=v_end,
    last_payment_at=v_paid_at,next_payment_date=v_end,
    status=CASE WHEN cancel_at_period_end THEN 'cancelled' ELSE 'active' END,updated_at=now()
  WHERE id=v_sub.id;
  RETURN TRUE;
END; $$;

REVOKE ALL ON FUNCTION public.paypal_fulfill_credit_order(uuid,text,numeric,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.paypal_fulfill_premium_payment(uuid,text,numeric,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.paypal_fulfill_subscription_payment(uuid,text,numeric,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_credit_order(uuid,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_premium_payment(uuid,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_subscription_payment(uuid,text,numeric,text,timestamptz) TO service_role;
