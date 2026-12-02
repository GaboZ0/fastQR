-- Cupones promocionales de un solo uso: al aprobarse la primera compra con descuento,
-- el cupón queda marcado como usado y deja de aplicarse.
alter table public.user_promotion_coupons add column if not exists redeemed_at timestamptz;

create or replace function public.redeem_promotion_coupon(p_coupon_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_coupon_id is null then return; end if;
  update public.user_promotion_coupons
     set redeemed_at = now(),
         expires_at = greatest(activated_at + interval '1 second', least(expires_at, now()))
   where id = p_coupon_id and redeemed_at is null;
end;
$$;

create or replace function public.redeem_coupon_on_paid_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_coupon uuid;
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    begin
      v_coupon := nullif(new.metadata->>'promotion_coupon_id', '')::uuid;
    exception when others then v_coupon := null;
    end;
    perform public.redeem_promotion_coupon(v_coupon);
  end if;
  return new;
end;
$$;

create or replace function public.redeem_coupon_on_active_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.promotion_coupon_id is not null
     and new.status in ('authorized', 'active')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.redeem_promotion_coupon(new.promotion_coupon_id);
  end if;
  return new;
end;
$$;

revoke all on function public.redeem_promotion_coupon(uuid) from public, anon, authenticated;
revoke all on function public.redeem_coupon_on_paid_order() from public, anon, authenticated;
revoke all on function public.redeem_coupon_on_active_subscription() from public, anon, authenticated;

drop trigger if exists redeem_coupon_credit_orders on public.credit_orders;
create trigger redeem_coupon_credit_orders after insert or update of status on public.credit_orders
  for each row execute function public.redeem_coupon_on_paid_order();

drop trigger if exists redeem_coupon_premium_payments on public.premium_payments;
create trigger redeem_coupon_premium_payments after insert or update of status on public.premium_payments
  for each row execute function public.redeem_coupon_on_paid_order();

drop trigger if exists redeem_coupon_premium_subscriptions on public.premium_subscriptions;
create trigger redeem_coupon_premium_subscriptions after insert or update of status on public.premium_subscriptions
  for each row execute function public.redeem_coupon_on_active_subscription();

-- Coupons already used in an approved purchase are marked as redeemed.
update public.user_promotion_coupons c
   set redeemed_at = now(),
       expires_at = greatest(c.activated_at + interval '1 second', least(c.expires_at, now()))
 where c.redeemed_at is null
   and (exists (select 1 from public.credit_orders o where o.status = 'approved' and o.metadata->>'promotion_coupon_id' = c.id::text)
     or exists (select 1 from public.premium_payments p where p.status = 'approved' and p.metadata->>'promotion_coupon_id' = c.id::text)
     or exists (select 1 from public.premium_subscriptions s where s.promotion_coupon_id = c.id and s.status in ('authorized','active')));
