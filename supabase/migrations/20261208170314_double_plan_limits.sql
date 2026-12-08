-- Duplicar los cupos publicados para los tres planes, manteniendo los precios.
-- Tier interno "premium" = fastqr Pro; tier interno "pro" = fastqr Premium.
create or replace function public.plan_limits(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile record;
  v_tier text;
  v_dyn_base integer;
  v_link_base integer;
  v_dyn_used integer;
  v_link_used integer;
begin
  select role, premium_until, pro_until, extra_dynamic_slots, extra_link_slots
    into v_profile from public.profiles where id = p_user_id;
  if not found then raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002'; end if;

  v_tier := case
    when v_profile.role = 'ceo' then 'unlimited'
    when v_profile.pro_until > now() then 'pro'
    when v_profile.premium_until > now() then 'premium'
    else 'free' end;
  v_dyn_base := case v_tier when 'pro' then 200 when 'premium' then 50 when 'free' then 6 else null end;
  v_link_base := case v_tier when 'pro' then 1000 when 'premium' then 200 when 'free' then 20 else null end;

  select count(*) into v_dyn_used from public.dynamic_qrs where user_id = p_user_id;
  select count(*) into v_link_used from public.short_links where user_id = p_user_id;

  return jsonb_build_object(
    'tier', v_tier,
    'unlimited', v_tier = 'unlimited',
    'premiumUntil', v_profile.premium_until,
    'proUntil', v_profile.pro_until,
    'dynamicBase', v_dyn_base,
    'linkBase', v_link_base,
    'extraDynamic', v_profile.extra_dynamic_slots,
    'extraLinks', v_profile.extra_link_slots,
    'dynamicLimit', case when v_dyn_base is null then null else v_dyn_base + v_profile.extra_dynamic_slots end,
    'linkLimit', case when v_link_base is null then null else v_link_base + v_profile.extra_link_slots end,
    'dynamicUsed', v_dyn_used,
    'linkUsed', v_link_used
  );
end;
$$;

revoke all on function public.plan_limits(uuid) from public, anon, authenticated;