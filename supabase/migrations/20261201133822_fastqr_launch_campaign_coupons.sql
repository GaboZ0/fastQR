create table if not exists public.promotion_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_percent integer not null check (discount_percent between 1 and 90),
  duration_days integer not null check (duration_days between 1 and 90),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.user_promotion_coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references public.promotion_campaigns(id) on delete restrict,
  activated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(user_id, campaign_id),
  check (expires_at > activated_at)
);
create index if not exists user_promotion_coupons_active_idx
 on public.user_promotion_coupons(user_id, expires_at desc);
alter table public.promotion_campaigns enable row level security;
alter table public.user_promotion_coupons enable row level security;
revoke all on public.promotion_campaigns from anon, authenticated;
revoke all on public.user_promotion_coupons from anon, authenticated;
insert into public.promotion_campaigns(code, discount_percent, duration_days, active)
values ('LANZAMIENTO50', 50, 15, true)
on conflict (code) do update set discount_percent=excluded.discount_percent,
 duration_days=excluded.duration_days, active=true;
