alter table public.donation_orders
  drop constraint if exists donation_orders_provider_check;
alter table public.donation_orders
  add constraint donation_orders_provider_check
  check (provider = any (array['mercadopago'::text, 'paypal'::text]));

create index if not exists donation_orders_provider_payment_idx
  on public.donation_orders(provider, provider_environment, provider_payment_id)
  where provider_payment_id is not null;

create index if not exists donation_orders_pending_created_idx
  on public.donation_orders(created_at)
  where status = 'pending';
