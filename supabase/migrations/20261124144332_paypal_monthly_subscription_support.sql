-- Private PayPal Sandbox catalog cache and recurring monthly fulfilment.
CREATE TABLE IF NOT EXISTS public.paypal_catalog (
  environment text PRIMARY KEY CHECK (environment IN ('sandbox','live')),
  product_id text NOT NULL,
  monthly_plan_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.paypal_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paypal_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.paypal_catalog TO service_role;

CREATE OR REPLACE FUNCTION public.paypal_fulfill_subscription_payment(
  p_subscription_id uuid,
  p_provider_payment_id text,
  p_amount numeric,
  p_currency text,
  p_paid_at timestamptz DEFAULT now()
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub public.premium_subscriptions%ROWTYPE;
  v_existing public.premium_payments%ROWTYPE;
  v_paid_at timestamptz := COALESCE(p_paid_at, now());
  v_start timestamptz;
  v_end timestamptz;
BEGIN
  IF p_subscription_id IS NULL OR NULLIF(trim(p_provider_payment_id),'') IS NULL
     OR p_amount IS NULL OR p_amount <= 0 OR p_currency IS DISTINCT FROM 'USD' THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_sub FROM public.premium_subscriptions
  WHERE id = p_subscription_id AND provider = 'paypal'
  FOR UPDATE;
  IF NOT FOUND OR v_sub.provider_environment <> 'test'
     OR v_sub.plan_code <> 'premium_monthly'
     OR v_sub.reference_amount_usd IS DISTINCT FROM 3 THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_existing FROM public.premium_payments
  WHERE provider = 'paypal' AND provider_payment_id = p_provider_payment_id
  LIMIT 1;
  IF FOUND THEN
    RETURN v_existing.user_id = v_sub.user_id
       AND v_existing.status = 'approved'
       AND v_existing.payment_type = 'subscription';
  END IF;

  IF p_amount IS DISTINCT FROM 3 OR v_sub.status IN ('cancelled','expired') THEN
    RETURN FALSE;
  END IF;
  IF v_sub.last_payment_at IS NOT NULL AND v_paid_at <= v_sub.last_payment_at THEN
    RETURN FALSE;
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = v_sub.user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  INSERT INTO public.premium_payments (
    user_id, provider, provider_payment_id, payment_type, status,
    amount, currency, approved_at, reference_amount_usd, plan_code,
    duration_months, metadata
  ) VALUES (
    v_sub.user_id, 'paypal', p_provider_payment_id, 'subscription', 'approved',
    p_amount, 'USD', v_paid_at, 3, 'premium_monthly', 1,
    jsonb_build_object('environment','sandbox','subscription_id',v_sub.provider_subscription_id)
  );

  UPDATE public.profiles
  SET plan = 'premium',
      premium_until = GREATEST(COALESCE(premium_until,v_paid_at),v_paid_at) + interval '1 month'
  WHERE id = v_sub.user_id;

  v_start := GREATEST(COALESCE(v_sub.current_period_end,v_paid_at),v_paid_at);
  v_end := v_start + interval '1 month';
  UPDATE public.premium_subscriptions
  SET current_period_start = v_start,
      current_period_end = v_end,
      last_payment_at = v_paid_at,
      next_payment_date = v_end,
      status = CASE WHEN cancel_at_period_end THEN 'cancelled' ELSE 'active' END,
      updated_at = now()
  WHERE id = v_sub.id;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.paypal_fulfill_subscription_payment(uuid,text,numeric,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.paypal_fulfill_subscription_payment(uuid,text,numeric,text,timestamptz) TO service_role;
