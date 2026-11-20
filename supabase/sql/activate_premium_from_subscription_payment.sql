CREATE OR REPLACE FUNCTION public.activate_premium_from_subscription_payment(
    p_provider_subscription_id TEXT,
    p_authorized_payment_id TEXT,
    p_provider_payment_id TEXT,
    p_amount NUMERIC,
    p_currency TEXT,
    p_paid_at TIMESTAMPTZ DEFAULT NOW(),
    p_next_payment_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_subscription public.premium_subscriptions%ROWTYPE;
    v_profile public.profiles%ROWTYPE;
    v_existing_payment public.premium_payments%ROWTYPE;
    v_paid_at TIMESTAMPTZ;
    v_period_start TIMESTAMPTZ;
    v_period_end TIMESTAMPTZ;
BEGIN
    IF p_provider_subscription_id IS NULL
       OR LENGTH(TRIM(p_provider_subscription_id)) = 0
       OR p_authorized_payment_id IS NULL
       OR LENGTH(TRIM(p_authorized_payment_id)) = 0
       OR p_provider_payment_id IS NULL
       OR LENGTH(TRIM(p_provider_payment_id)) = 0
       OR p_amount IS NULL
       OR p_amount <= 0
       OR p_currency IS DISTINCT FROM 'ARS' THEN
        RETURN FALSE;
    END IF;

    v_paid_at := COALESCE(p_paid_at, NOW());

    SELECT * INTO v_subscription
    FROM public.premium_subscriptions
    WHERE provider = 'mercadopago'
      AND provider_subscription_id = p_provider_subscription_id
    FOR UPDATE;

    IF NOT FOUND THEN RETURN FALSE; END IF;

    IF v_subscription.current_amount_ars IS NULL
       OR ABS(v_subscription.current_amount_ars - p_amount) >= 0.01 THEN
        RETURN FALSE;
    END IF;

    -- Idempotencia: un mismo pago o factura no puede acreditarse dos veces.
    SELECT * INTO v_existing_payment
    FROM public.premium_payments
    WHERE provider = 'mercadopago'
      AND (provider_authorized_payment_id = p_authorized_payment_id
        OR provider_payment_id = p_provider_payment_id)
    LIMIT 1;

    IF FOUND THEN
        RETURN (
            v_existing_payment.provider_authorized_payment_id = p_authorized_payment_id
            AND v_existing_payment.provider_payment_id = p_provider_payment_id
            AND v_existing_payment.user_id = v_subscription.user_id
            AND v_existing_payment.status = 'approved'
        );
    END IF;

    -- Evitar acreditar renovaciones antiguas o fuera de orden.
    IF v_subscription.last_payment_at IS NOT NULL
       AND v_paid_at <= v_subscription.last_payment_at THEN
        RETURN FALSE;
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles
    WHERE id = v_subscription.user_id
    FOR UPDATE;

    IF NOT FOUND OR v_profile.role = 'ceo' THEN RETURN FALSE; END IF;

    INSERT INTO public.premium_payments (
        user_id, provider, provider_payment_id, provider_authorized_payment_id,
        payment_type, status, amount, currency, approved_at
    ) VALUES (
        v_subscription.user_id, 'mercadopago', p_provider_payment_id,
        p_authorized_payment_id, 'subscription', 'approved', p_amount, 'ARS', v_paid_at
    );

    UPDATE public.profiles
    SET plan = 'premium',
        premium_until = GREATEST(COALESCE(premium_until, v_paid_at), v_paid_at) + INTERVAL '1 month'
    WHERE id = v_subscription.user_id;

    v_period_start := GREATEST(COALESCE(v_subscription.current_period_end, v_paid_at), v_paid_at);
    v_period_end := v_period_start + INTERVAL '1 month';

    UPDATE public.premium_subscriptions
    SET current_period_start = v_period_start,
        current_period_end = v_period_end,
        last_authorized_payment_id = p_authorized_payment_id,
        last_payment_at = v_paid_at,
        next_payment_date = COALESCE(p_next_payment_date, next_payment_date),
        status = CASE WHEN cancel_at_period_end = TRUE THEN 'cancelled' ELSE 'active' END,
        updated_at = NOW()
    WHERE id = v_subscription.id;

    RETURN TRUE;
END;
$function$;
