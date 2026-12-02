-- Planes por cupos: Gratis (4 QR dinámicos / 10 enlaces), Premium (15 / 50) y Pro (250 / 300).
-- Los cupos cuentan los recursos activos: al borrar uno, el cupo se libera.
-- Se pueden comprar cupos extra permanentes (packs) que se suman al plan.

alter table public.profiles
  add column if not exists pro_until timestamptz,
  add column if not exists extra_dynamic_slots integer not null default 0,
  add column if not exists extra_link_slots integer not null default 0;
do $$ begin
  alter table public.profiles add constraint profiles_extra_slots_nonnegative
    check (extra_dynamic_slots >= 0 and extra_link_slots >= 0);
exception when duplicate_object then null; end $$;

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
  v_dyn_base := case v_tier when 'pro' then 250 when 'premium' then 15 when 'free' then 4 else null end;
  v_link_base := case v_tier when 'pro' then 300 when 'premium' then 50 when 'free' then 10 else null end;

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

-- Versión para el usuario conectado (se llama desde la web con supabase.rpc).
create or replace function public.get_my_plan_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'UNAUTHORIZED' using errcode = '42501'; end if;
  return public.plan_limits(auth.uid());
end;
$$;
revoke all on function public.get_my_plan_usage() from public, anon;
grant execute on function public.get_my_plan_usage() to authenticated;

-- Crear QR dinámico usando un cupo del plan (sin créditos).
create or replace function public.create_dynamic_qr_with_credit(p_user_id uuid, p_destination_url text, p_title text, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype; v_attempt integer:=0; v_limits jsonb;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'dynamic_qr' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug into v_id,v_slug from public.dynamic_qrs where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 v_limits:=public.plan_limits(p_user_id);
 if (v_limits->>'dynamicLimit') is not null and (v_limits->>'dynamicUsed')::int >= (v_limits->>'dynamicLimit')::int then
  raise exception 'PLAN_LIMIT_REACHED_DYNAMIC_QR' using errcode='P0001';
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.dynamic_qrs(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,nullif(trim(p_title),'')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if; end;
 end loop;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata,credit_bucket)
  values(p_user_id,null,'dynamic_qr','unlimited_usage',-1,v_id,p_request_id,'Creación dentro del cupo del plan',jsonb_build_object('slot_based',true,'tier',v_limits->>'tier'),'purchased');
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',nullif(trim(p_title),''),'replayed',false,'unlimited',(v_limits->>'unlimited')::boolean);
end; $function$;

-- Crear enlace corto usando un cupo del plan (sin créditos).
create or replace function public.create_short_link_with_credit(p_user_id uuid, p_destination_url text, p_title text, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype; v_click_count bigint; v_created_at timestamptz; v_attempt integer:=0; v_title text; v_limits jsonb;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 v_title:=coalesce(nullif(trim(p_title),''),'Enlace fastqr');
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'short_link' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug,destination_url,title,click_count,created_at into v_id,v_slug,p_destination_url,v_title,v_click_count,v_created_at from public.short_links where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',v_title,'click_count',v_click_count,'created_at',v_created_at,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 v_limits:=public.plan_limits(p_user_id);
 if (v_limits->>'linkLimit') is not null and (v_limits->>'linkUsed')::int >= (v_limits->>'linkLimit')::int then
  raise exception 'PLAN_LIMIT_REACHED_SHORT_LINK' using errcode='P0001';
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.short_links(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,v_title) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if; end;
 end loop;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata,credit_bucket)
  values(p_user_id,null,'short_link','unlimited_usage',-1,v_id,p_request_id,'Creación dentro del cupo del plan',jsonb_build_object('slot_based',true,'tier',v_limits->>'tier'),'purchased');
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',v_title,'click_count',0,'created_at',now(),'replayed',false,'unlimited',(v_limits->>'unlimited')::boolean);
end; $function$;

-- Packs de cupos extra: se venden por la misma tabla de órdenes.
alter table public.credit_orders drop constraint if exists credit_orders_product_code_check;
alter table public.credit_orders add constraint credit_orders_product_code_check
  check (product_code = any (array['dynamic_qr_10','short_link_20','unified_1500','unified_2500','unified_3000','slots_qr_5','slots_qr_25','slots_links_25']));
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
);

-- Suma los cupos de un pack aprobado a la cuenta.
create or replace function public.grant_slot_pack(p_order public.credit_orders)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_order.credit_type = 'short_link' then
    update public.profiles set extra_link_slots = extra_link_slots + p_order.credits_granted where id = p_order.user_id;
  else
    update public.profiles set extra_dynamic_slots = extra_dynamic_slots + p_order.credits_granted where id = p_order.user_id;
  end if;
end;
$$;
revoke all on function public.grant_slot_pack(public.credit_orders) from public, anon, authenticated;

create or replace function public.approve_credit_order_and_grant(p_order_id uuid, p_provider_payment_id text, p_approved_at timestamp with time zone, p_provider_metadata jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_order public.credit_orders%rowtype; v_lot_id uuid;
begin
 if p_order_id is null or nullif(trim(p_provider_payment_id),'') is null or p_approved_at is null then raise exception 'INVALID_APPROVAL' using errcode='22023'; end if;
 select * into v_order from public.credit_orders where id=p_order_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 if v_order.status='approved' then
  if v_order.product_code like 'slots\_%' then return jsonb_build_object('credited',false,'already_credited',true,'slots',v_order.credits_granted); end if;
  select id into v_lot_id from public.credit_lots where order_id=v_order.id;
  if v_lot_id is not null then return jsonb_build_object('credited',false,'already_credited',true,'lot_id',v_lot_id); end if;
  raise exception 'APPROVED_ORDER_WITHOUT_CREDIT_LOT' using errcode='P0001';
 end if;
 if v_order.status<>'pending' or v_order.provider<>'mercadopago' or v_order.currency<>'ARS' then raise exception 'ORDER_NOT_PAYABLE' using errcode='P0001'; end if;
 update public.credit_orders set status='approved',provider_payment_id=p_provider_payment_id,approved_at=p_approved_at,metadata=metadata||coalesce(p_provider_metadata,'{}'::jsonb),updated_at=now() where id=p_order_id;
 if v_order.product_code like 'slots\_%' then
  perform public.grant_slot_pack(v_order);
  return jsonb_build_object('credited',true,'already_credited',false,'slots',v_order.credits_granted,'slot_type',v_order.credit_type);
 end if;
 insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket)
 values(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,p_approved_at,null,'active','purchased') returning id into v_lot_id;
 insert into public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
 values(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,'Acreditación por compra de paquete',jsonb_build_object('provider_payment_id',p_provider_payment_id),'purchased');
 return jsonb_build_object('credited',true,'already_credited',false,'lot_id',v_lot_id,'credits_granted',v_order.credits_granted,'expires_at',null);
end; $function$;

create or replace function public.paypal_fulfill_credit_order(p_order_id uuid, p_provider_payment_id text, p_amount numeric, p_currency text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_order public.credit_orders%rowtype; v_lot_id uuid;
begin
  if p_order_id is null or nullif(trim(p_provider_payment_id),'') is null
     or p_amount is null or p_amount<=0 or p_currency is distinct from 'USD' then return false; end if;
  select * into v_order from public.credit_orders where id=p_order_id and provider='paypal' for update;
  if not found or not (
       (v_order.provider_environment='test' and v_order.metadata->>'environment'='sandbox')
       or (v_order.provider_environment='production' and v_order.metadata->>'environment'='live')
     ) or v_order.currency is distinct from 'ARS'
     or v_order.metadata->>'payment_currency' is distinct from 'USD' then return false; end if;
  if v_order.status='approved' then return v_order.provider_payment_id=p_provider_payment_id; end if;
  if v_order.status<>'pending' or v_order.amount_usd is distinct from p_amount
     or exists(select 1 from public.credit_orders where provider='paypal'
       and provider_payment_id=p_provider_payment_id and id<>p_order_id) then return false; end if;
  update public.credit_orders set status='approved',provider_payment_id=p_provider_payment_id,
    approved_at=now(),updated_at=now() where id=p_order_id;
  if v_order.product_code like 'slots\_%' then
    perform public.grant_slot_pack(v_order);
    return true;
  end if;
  insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket)
  values(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,now(),null,'active','purchased')
  returning id into v_lot_id;
  insert into public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
  values(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,
    'Compra de créditos unificados',
    jsonb_build_object('provider','paypal','provider_payment_id',p_provider_payment_id),'purchased');
  return true;
end; $function$;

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

-- Pagos únicos por Mercado Pago: respeta la duración comprada (antes siempre sumaba 30 días).
create or replace function public.activate_premium_from_payment(p_payment_record_id uuid, p_provider_payment_id text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_payment record;
  v_premium_until timestamptz;
  v_interval interval;
begin
  if p_payment_record_id is null or p_provider_payment_id is null or length(trim(p_provider_payment_id)) = 0 then
    return false;
  end if;
  select * into v_payment from public.premium_payments where id = p_payment_record_id for update;
  if not found then return false; end if;
  if v_payment.provider <> 'mercadopago' or v_payment.payment_type <> 'one_time' then return false; end if;
  if v_payment.status = 'approved' then return v_payment.provider_payment_id = p_provider_payment_id; end if;
  if v_payment.status <> 'pending' then return false; end if;
  if exists (select 1 from public.premium_payments
             where provider = 'mercadopago' and provider_payment_id = p_provider_payment_id and id <> p_payment_record_id) then
    return false;
  end if;
  v_interval := case when v_payment.duration_months in (1, 6, 12) then make_interval(months => v_payment.duration_months)
                     else interval '30 days' end;
  update public.profiles
     set plan = 'premium',
         premium_until = greatest(coalesce(premium_until, now()), now()) + v_interval
   where id = v_payment.user_id
  returning premium_until into v_premium_until;
  if not found then raise exception 'No existe el perfil del usuario del pago.'; end if;
  update public.premium_payments
     set status = 'approved', provider_payment_id = p_provider_payment_id, approved_at = now(), updated_at = now()
   where id = p_payment_record_id;
  return true;
end;
$function$;

-- Al aprobarse un pago Pro, se extiende pro_until por la misma duración.
create or replace function public.extend_pro_on_paid_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and new.plan_code like 'pro\_%' then
    update public.profiles
       set pro_until = greatest(coalesce(pro_until, now()), now()) + make_interval(months => coalesce(new.duration_months, 1))
     where id = new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.extend_pro_on_paid_plan() from public, anon, authenticated;
drop trigger if exists extend_pro_premium_payments on public.premium_payments;
create trigger extend_pro_premium_payments after insert or update of status on public.premium_payments
  for each row execute function public.extend_pro_on_paid_plan();

-- Los créditos comprados se convierten en cupos extra de QR dinámico respetando lo pagado
-- (1.500 créditos costaban USD 1,99, lo mismo que el pack de +5 QR: 300 créditos = 1 cupo).
with balances as (
  select user_id, sum(credits_remaining) as remaining
    from public.credit_lots
   where credit_bucket = 'purchased' and status = 'active' and credits_remaining > 0
   group by user_id
)
update public.profiles p
   set extra_dynamic_slots = p.extra_dynamic_slots + greatest(1, round(b.remaining / 300.0)::int)
  from balances b
 where p.id = b.user_id;
update public.credit_lots set credits_remaining = 0, status = 'depleted'
 where credit_bucket = 'purchased' and status = 'active' and credits_remaining > 0;

-- La recarga diaria de créditos ya no se usa.
do $$ begin
  perform cron.unschedule('fastqr-grant-daily-credits');
exception when others then null; end $$;
