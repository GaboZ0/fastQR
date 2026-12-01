-- Re-aplicación idempotente de 20261201204816 (registrada dos veces en la base).
create index if not exists credit_lots_deletion_ref_idx on public.credit_lots (deletion_ref) where deletion_ref is not null;
create index if not exists credit_orders_deletion_ref_idx on public.credit_orders (deletion_ref) where deletion_ref is not null;
create index if not exists credit_refund_requests_deletion_ref_idx on public.credit_refund_requests (deletion_ref) where deletion_ref is not null;
create index if not exists credit_transactions_deletion_ref_idx on public.credit_transactions (deletion_ref) where deletion_ref is not null;
create index if not exists donation_orders_deletion_ref_idx on public.donation_orders (deletion_ref) where deletion_ref is not null;
create index if not exists premium_payments_deletion_ref_idx on public.premium_payments (deletion_ref) where deletion_ref is not null;
create index if not exists premium_subscriptions_deletion_ref_idx on public.premium_subscriptions (deletion_ref) where deletion_ref is not null;
create index if not exists user_promotion_coupons_campaign_id_idx on public.user_promotion_coupons (campaign_id);
