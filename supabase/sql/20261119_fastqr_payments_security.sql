-- FastQR: endurecimiento de permisos para el flujo de pagos.
-- Mantiene RLS habilitado y sin políticas para acceso directo desde el cliente.
-- Las Edge Functions utilizan service_role desde el servidor.

BEGIN;

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_subscriptions ENABLE ROW LEVEL SECURITY;

-- Los clientes públicos/autenticados no deben acceder directamente a estas tablas.
REVOKE ALL PRIVILEGES ON TABLE
  public.payment_webhook_events,
  public.premium_payments,
  public.premium_subscriptions
FROM anon, authenticated;

-- Permisos mínimos requeridos por las Edge Functions actuales.
REVOKE ALL PRIVILEGES ON TABLE
  public.payment_webhook_events,
  public.premium_payments,
  public.premium_subscriptions
FROM service_role;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.payment_webhook_events,
  public.premium_payments,
  public.premium_subscriptions
TO service_role;

-- Solo el backend de confianza puede ejecutar las RPC de activación.
REVOKE ALL ON FUNCTION public.activate_premium_from_payment(uuid, text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_premium_from_payment(uuid, text)
TO service_role;

REVOKE ALL ON FUNCTION public.activate_premium_from_subscription_payment(
  text, text, text, numeric, text, timestamptz, timestamptz
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_premium_from_subscription_payment(
  text, text, text, numeric, text, timestamptz, timestamptz
) TO service_role;

COMMIT;
