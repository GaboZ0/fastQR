-- Un usuario no puede tener dos cupones reservados a la vez: la reserva de otra referencia bloquea una nueva.
-- Reemplaza reserve_promotion_coupon (los permisos de la función original se conservan).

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
