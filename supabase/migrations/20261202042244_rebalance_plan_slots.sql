-- Rebalanceo de planes. Nombres visibles: 'premium' interno = fastqr Pro, 'pro' interno = fastqr Premium.
-- Gratis 3 QR / 10 enlaces · fastqr Pro 25 / 100 · fastqr Premium 100 / 500.
-- Límites y uso actual de una cuenta.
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
  v_dyn_base := case v_tier when 'pro' then 100 when 'premium' then 25 when 'free' then 3 else null end;
  v_link_base := case v_tier when 'pro' then 500 when 'premium' then 100 when 'free' then 10 else null end;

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

-- Packs de cupos extra: se venden por la misma tabla de órdenes.
alter table public.credit_orders drop constraint if exists credit_orders_product_code_check;
alter table public.credit_orders add constraint credit_orders_product_code_check
  check (product_code = any (array['dynamic_qr_10','short_link_20','unified_1500','unified_2500','unified_3000','slots_qr_5','slots_qr_25','slots_links_25','slots_qr_15','slots_links_50']));
alter table public.credit_orders drop constraint if exists credit_orders_package_consistency;
alter table public.credit_orders add constraint credit_orders_package_consistency check (
  (product_code='dynamic_qr_10' and credit_type='dynamic_qr' and credits_granted=package_quantity*10)
  or (product_code='short_link_20' and credit_type='short_link' and credits_granted=package_quantity*20)
  or (product_code='unified_1500' and credit_type='dynamic_qr' and credits_granted=package_quantity*1500)
  or (product_code='unified_2500' and credit_type='dynamic_qr' and credits_granted=package_quantity*2500)
  or (product_code='unified_3000' and credit_type='dynamic_qr' and credits_granted=package_quantity*3000)
  or (product_code='slots_qr_5' and credit_type='dynamic_qr' and credits_granted=package_quantity*5)
  or (product_code='slots_qr_25' and credit_type='dynamic_qr' and credits_granted=package_quantity*25)
  or (product_code='slots_links_25' and credit_type='short_link' and credits_granted=package_quantity*25)
  or (product_code='slots_qr_15' and credit_type='dynamic_qr' and credits_granted=package_quantity*15)
  or (product_code='slots_links_50' and credit_type='short_link' and credits_granted=package_quantity*50)
);

-- Pagos únicos de Premium y Pro por PayPal (1, 6 o 12 meses).
create or replace function public.paypal_fulfill_premium_payment(p_payment_id uuid, p_provider_payment_id text, p_amount numeric, p_currency text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_payment public.premium_payments%rowtype; v_new_until timestamptz;
begin
  if p_payment_id is null or nullif(trim(p_provider_payment_id),'') is null
     or p_amount is null or p_amount<=0 or p_currency is distinct from 'USD' then return false; end if;
  select * into v_payment from public.premium_payments where id=p_payment_id and provider='paypal' for update;
  if not found or v_payment.payment_type is distinct from 'one_time'
     or v_payment.metadata->>'environment' is null or v_payment.metadata->>'environment' not in ('sandbox','live')
     or v_payment.plan_code is null
     or not ((v_payment.plan_code='premium_6m' and v_payment.duration_months=6)
          or (v_payment.plan_code='premium_12m' and v_payment.duration_months=12)
          or (v_payment.plan_code='pro_1m' and v_payment.duration_months=1)
          or (v_payment.plan_code='pro_6m' and v_payment.duration_months=6)
          or (v_payment.plan_code='pro_12m' and v_payment.duration_months=12))
     or v_payment.currency is distinct from 'USD'
     or v_payment.amount is distinct from p_amount
     or v_payment.reference_amount_usd is distinct from p_amount then return false; end if;
  if v_payment.status='approved' then return v_payment.provider_payment_id=p_provider_payment_id; end if;
  if v_payment.status<>'pending' or exists(select 1 from public.premium_payments
    where provider='paypal' and provider_payment_id=p_provider_payment_id and id<>p_payment_id) then return false; end if;
  select greatest(coalesce(premium_until,now()),now()) into v_new_until
  from public.profiles where id=v_payment.user_id for update;
  if not found then return false; end if;
  update public.profiles set plan='premium',premium_until=v_new_until+make_interval(months=>v_payment.duration_months)
  where id=v_payment.user_id;
  update public.premium_payments set status='approved',provider_payment_id=p_provider_payment_id,
    approved_at=now(),updated_at=now() where id=p_payment_id;
  return true;
end; $function$;

