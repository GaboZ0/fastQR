CREATE OR REPLACE FUNCTION public.activate_premium_from_payment(
  p_payment_record_id uuid,
  p_provider_payment_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_payment RECORD;
  v_premium_until TIMESTAMPTZ;
BEGIN
  IF p_payment_record_id IS NULL
     OR p_provider_payment_id IS NULL
     OR length(trim(p_provider_payment_id)) = 0 THEN
    RETURN FALSE;
  END IF;

  SELECT *
  INTO v_payment
  FROM public.premium_payments
  WHERE id = p_payment_record_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF v_payment.provider <> 'mercadopago'
     OR v_payment.payment_type <> 'one_time' THEN
    RETURN FALSE;
  END IF;

  IF v_payment.status = 'approved' THEN
    RETURN v_payment.provider_payment_id = p_provider_payment_id;
  END IF;

  IF v_payment.status <> 'pending' THEN
    RETURN FALSE;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.premium_payments
    WHERE provider = 'mercadopago'
      AND provider_payment_id = p_provider_payment_id
      AND id <> p_payment_record_id
  ) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
  SET
    plan = 'premium',
    premium_until =
      GREATEST(COALESCE(premium_until, NOW()), NOW())
      + INTERVAL '30 days'
  WHERE id = v_payment.user_id
  RETURNING premium_until INTO v_premium_until;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe el perfil del usuario del pago.';
  END IF;

  UPDATE public.premium_payments
  SET
    status = 'approved',
    provider_payment_id = p_provider_payment_id,
    approved_at = NOW(),
    updated_at = NOW()
  WHERE id = p_payment_record_id;

  RETURN TRUE;
END;
$function$;

REVOKE ALL ON FUNCTION public.activate_premium_from_payment(uuid, text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_premium_from_payment(uuid, text)
TO service_role;
