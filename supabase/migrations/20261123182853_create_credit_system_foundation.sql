-- FastQR commercial credits foundation. Applied to the primary Supabase project.
create table public.credit_orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 product_code text not null check(product_code in('dynamic_qr_10','short_link_20')),
 credit_type text not null check(credit_type in('dynamic_qr','short_link')),
 package_quantity integer not null default 1 check(package_quantity>0),
 credits_granted integer not null check(credits_granted>0),
 unit_price_usd numeric(12,2) not null check(unit_price_usd>0),
 amount_usd numeric(12,2) not null check(amount_usd>0),
 currency text not null default 'ARS' check(currency='ARS'),
 amount_ars numeric(14,2) not null check(amount_ars>0),
 exchange_rate_ars numeric(14,6) not null check(exchange_rate_ars>0),
 exchange_rate_source text not null,
 exchange_rate_at timestamptz not null,
 provider text not null default 'mercadopago' check(provider='mercadopago'),
 status text not null default 'pending' check(status in('pending','approved','rejected','cancelled','refunded','charged_back')),
 provider_environment text not null default 'test' check(provider_environment in('test','production')),
 provider_preference_id text,provider_payment_id text,idempotency_key uuid unique,approved_at timestamptz,
 metadata jsonb not null default '{}'::jsonb,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint credit_orders_package_consistency check(
 (product_code='dynamic_qr_10' and credit_type='dynamic_qr' and credits_granted=package_quantity*10)
 or (product_code='short_link_20' and credit_type='short_link' and credits_granted=package_quantity*20))
);
create unique index credit_orders_provider_payment_unique on public.credit_orders(provider,provider_payment_id) where provider_payment_id is not null;
create index credit_orders_user_created_idx on public.credit_orders(user_id,created_at desc);
create index credit_orders_pending_idx on public.credit_orders(status,created_at) where status='pending';
create table public.credit_lots(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete restrict,
 order_id uuid not null unique references public.credit_orders(id) on delete restrict,
 credit_type text not null check(credit_type in('dynamic_qr','short_link')),
 credits_granted integer not null check(credits_granted>0),
 credits_remaining integer not null check(credits_remaining>=0 and credits_remaining<=credits_granted),
 credited_at timestamptz not null default now(),expires_at timestamptz not null,
 status text not null default 'active' check(status in('active','depleted','expired')),
 created_at timestamptz not null default now(),constraint credit_lots_expiry_after_credit check(expires_at>credited_at)
);
create index credit_lots_user_type_expiry_idx on public.credit_lots(user_id,credit_type,expires_at) where credits_remaining>0 and status='active';
create table public.credit_transactions(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete restrict,
 lot_id uuid references public.credit_lots(id) on delete restrict,order_id uuid references public.credit_orders(id) on delete restrict,
 credit_type text not null check(credit_type in('dynamic_qr','short_link')),
 transaction_type text not null check(transaction_type in('purchase','consumption','expiration','refund','admin_adjustment','chargeback')),
 credits_delta integer not null check(credits_delta<>0),resource_id uuid,description text,metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index credit_transactions_user_created_idx on public.credit_transactions(user_id,created_at desc);
create index credit_transactions_lot_idx on public.credit_transactions(lot_id,created_at) where lot_id is not null;
create index credit_transactions_order_idx on public.credit_transactions(order_id) where order_id is not null;
create table public.dynamic_qrs(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete restrict,
 slug text not null unique check(slug~'^[A-Za-z0-9_-]{5,16}$'),
 destination_url text not null check(length(destination_url) between 8 and 2048 and destination_url~*'^https?://'),
 title text,is_active boolean not null default true,click_count bigint not null default 0 check(click_count>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index dynamic_qrs_user_created_idx on public.dynamic_qrs(user_id,created_at desc);
alter table public.credit_orders enable row level security;
alter table public.credit_lots enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.dynamic_qrs enable row level security;
revoke all on public.credit_orders,public.credit_lots,public.credit_transactions,public.dynamic_qrs from anon,authenticated;
grant select on public.credit_orders,public.credit_lots,public.credit_transactions,public.dynamic_qrs to authenticated;
grant all on public.credit_orders,public.credit_lots,public.credit_transactions,public.dynamic_qrs to service_role;
create policy "Users can view their own credit orders" on public.credit_orders for select to authenticated using((select auth.uid())=user_id);
create policy "Users can view their own credit lots" on public.credit_lots for select to authenticated using((select auth.uid())=user_id);
create policy "Users can view their own credit transactions" on public.credit_transactions for select to authenticated using((select auth.uid())=user_id);
create policy "Users can view their own dynamic QR resources" on public.dynamic_qrs for select to authenticated using((select auth.uid())=user_id);