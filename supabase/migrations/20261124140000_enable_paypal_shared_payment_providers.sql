-- Keep the already-applied PayPal provider/schema compatibility changes in migration history.
-- This migration is intentionally additive and preserves existing Mercado Pago records.

ALTER TABLE public.credit_orders
  DROP CONSTRAINT IF EXISTS credit_orders_provider_check;
ALTER TABLE public.credit_orders
  ADD CONSTRAINT credit_orders_provider_check
  CHECK (provider = ANY (ARRAY['mercadopago'::text, 'paypal'::text]));

ALTER TABLE public.premium_payments
  DROP CONSTRAINT IF EXISTS premium_payments_provider_payment_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS premium_payments_provider_payment_unique
  ON public.premium_payments (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

ALTER TABLE public.premium_subscriptions
  DROP CONSTRAINT IF EXISTS premium_subscriptions_provider_subscription_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS premium_subscriptions_provider_subscription_unique
  ON public.premium_subscriptions (provider, provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

ALTER TABLE public.premium_payments
  ADD COLUMN IF NOT EXISTS plan_code text,
  ADD COLUMN IF NOT EXISTS duration_months integer,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.premium_subscriptions
  ADD COLUMN IF NOT EXISTS plan_code text,
  ADD COLUMN IF NOT EXISTS billing_interval text;

ALTER TABLE public.premium_payments
  DROP CONSTRAINT IF EXISTS premium_payments_provider_check;
ALTER TABLE public.premium_payments
  ADD CONSTRAINT premium_payments_provider_check
  CHECK (provider = ANY (ARRAY['mercadopago'::text, 'paypal'::text]));

ALTER TABLE public.premium_subscriptions
  DROP CONSTRAINT IF EXISTS premium_subscriptions_provider_check;
ALTER TABLE public.premium_subscriptions
  ADD CONSTRAINT premium_subscriptions_provider_check
  CHECK (provider = ANY (ARRAY['mercadopago'::text, 'paypal'::text]));
