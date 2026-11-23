-- CEO-only unlimited access to dynamic QR and short-link creation.
-- The database checks profiles.role itself; client-supplied role data is never trusted.
alter table public.credit_transactions
  drop constraint if exists credit_transactions_transaction_type_check;
alter table public.credit_transactions
  add constraint credit_transactions_transaction_type_check
  check (transaction_type = any (array['purchase','consumption','expiration','refund','admin_adjustment','chargeback','unlimited_usage']::text[]));

-- Function definitions are deployed in this migration; see Supabase production schema.
