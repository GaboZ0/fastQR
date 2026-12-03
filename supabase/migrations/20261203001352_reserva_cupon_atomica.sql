-- Reserva atómica de cupones promocionales.
-- Evita que dos pedidos simultáneos usen el mismo cupón: la reserva se hace con un solo
-- UPDATE ... FROM (SELECT ... FOR UPDATE SKIP LOCKED), sin leer primero y escribir después.
alter table public.user_promotion_coupons
  add column if not exists reserved_at timestamptz,
  add column if not exists reserved_until timestamptz,
  add column if not exists reserved_by_ref text;

alter table public.user_promotion_coupons drop constraint if exists user_promotion_coupons_reserva_coherente;
alter table public.user_promotion_coupons add constraint user_promotion_coupons_reserva_coherente
  check ((reserved_by_ref is null) = (reserved_until is null));

create index if not exists user_promotion_coupons_user_libres_idx
  on public.user_promotion_coupons (user_id) where redeemed_at is null;

create or replace function public.reserve_promotion_coupon(
  p_user uuid, p_ref text, p_ttl interval default interval '45 minutes'
) returns table (coupon_id uuid, discount_percent numeric, reserved_until timestamptz)
language sql
security definer
set search_path = ''
as $$
  with candidate as (
    select c.id
      from public.user_promotion_coupons c
      join public.promotion_campaigns k on k.id = c.campaign_id
     where c.user_id = p_user
       and c.redeemed_at is null
       and c.expires_at > now()
       and k.active
       and (k.starts_at is null or k.starts_at <= now())
       and (k.ends_at is null or k.ends_at > now())
       and (c.reserved_until is null or c.reserved_until <= now() or c.reserved_by_ref = p_ref)
       and not exists (
         select 1 from public.user_promotion_coupons o
          where o.user_id = p_user and o.redeemed_at is null and o.reserved_until > now()
            and o.reserved_by_ref is distinct from p_ref)
     order by (c.reserved_by_ref = p_ref) desc nulls last, c.activated_at desc
     limit 1
     for update of c skip locked
  ), reserved as (
    update public.user_promotion_coupons c
       set reserved_at = case when c.reserved_by_ref = p_ref then c.reserved_at else now() end,
           reserved_until = now() + p_ttl,
           reserved_by_ref = p_ref
      from candidate
     where c.id = candidate.id
    returning c.id, c.campaign_id, c.reserved_until
  )
  select r.id, k.discount_percent::numeric, r.reserved_until
    from reserved r join public.promotion_campaigns k on k.id = r.campaign_id;
$$;

create or replace function public.release_promotion_coupon(p_ref text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.user_promotion_coupons
     set reserved_at = null, reserved_until = null, reserved_by_ref = null
   where reserved_by_ref = p_ref and redeemed_at is null;
$$;

-- Al canjearse, el cupón deja de estar reservado.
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
         reserved_at = null, reserved_until = null, reserved_by_ref = null,
         expires_at = greatest(activated_at + interval '1 second', least(expires_at, now()))
   where id = p_coupon_id and redeemed_at is null;
end;
$$;

revoke all on function public.reserve_promotion_coupon(uuid, text, interval) from public, anon, authenticated;
revoke all on function public.release_promotion_coupon(text) from public, anon, authenticated;
revoke all on function public.redeem_promotion_coupon(uuid) from public, anon, authenticated;
grant execute on function public.reserve_promotion_coupon(uuid, text, interval) to service_role;
grant execute on function public.release_promotion_coupon(text) to service_role;
