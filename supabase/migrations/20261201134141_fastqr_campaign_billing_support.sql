alter table public.premium_subscriptions
  add column if not exists promotion_coupon_id uuid references public.user_promotion_coupons(id),
  add column if not exists promo_first_payment_pending boolean not null default false,
  add column if not exists standard_amount_ars numeric;
alter table public.paypal_catalog
  add column if not exists monthly_promo_plan_id text;
create index if not exists premium_subscriptions_promo_coupon_idx
  on public.premium_subscriptions(promotion_coupon_id)
  where promotion_coupon_id is not null;
