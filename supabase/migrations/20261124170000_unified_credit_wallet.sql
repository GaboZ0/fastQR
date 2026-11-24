-- FastQR unified credit wallet: daily allowance and purchased credits remain isolated.
alter table public.credit_lots alter column order_id drop not null;
alter table public.credit_lots alter column expires_at drop not null;
alter table public.credit_lots add column if not exists credit_bucket text not null default 'purchased';
alter table public.credit_lots add column if not exists grant_date date;
alter table public.credit_lots drop constraint if exists credit_lots_credit_bucket_check;
alter table public.credit_lots add constraint credit_lots_credit_bucket_check check (credit_bucket in ('daily','purchased'));
alter table public.credit_lots drop constraint if exists credit_lots_expiry_after_credit;
update public.credit_lots set credit_bucket='purchased', expires_at=null, grant_date=null;
alter table public.credit_lots add constraint credit_lots_bucket_expiry_check check (
 (credit_bucket='purchased' and order_id is not null and expires_at is null and grant_date is null)
 or (credit_bucket='daily' and order_id is null and expires_at is null and grant_date is not null)
);
-- All historic lots represent paid purchases; remove their former one-year expiry.
alter table public.credit_orders drop constraint if exists credit_orders_product_code_check;
alter table public.credit_orders add constraint credit_orders_product_code_check check (product_code in ('dynamic_qr_10','short_link_20','unified_1500','unified_2500','unified_3000'));
alter table public.credit_orders drop constraint if exists credit_orders_package_consistency;
alter table public.credit_orders add constraint credit_orders_package_consistency check (
 (product_code='dynamic_qr_10' and credit_type='dynamic_qr' and credits_granted=package_quantity*10)
 or (product_code='short_link_20' and credit_type='short_link' and credits_granted=package_quantity*20)
 or (product_code='unified_1500' and credit_type='dynamic_qr' and credits_granted=package_quantity*1500)
 or (product_code='unified_2500' and credit_type='dynamic_qr' and credits_granted=package_quantity*2500)
 or (product_code='unified_3000' and credit_type='dynamic_qr' and credits_granted=package_quantity*3000));
create unique index if not exists credit_lots_daily_user_date_unique
 on public.credit_lots(user_id,grant_date) where credit_bucket='daily';
create index if not exists credit_lots_wallet_idx
 on public.credit_lots(user_id,credit_bucket,credited_at,id)
 where status='active' and credits_remaining>0;
alter table public.credit_transactions add column if not exists credit_bucket text;
alter table public.credit_transactions add column if not exists credit_source_type text;
update public.credit_transactions t set credit_bucket=coalesce(l.credit_bucket,'purchased')
 from public.credit_lots l where t.lot_id=l.id and t.credit_bucket is null;
update public.credit_transactions set credit_bucket='purchased' where credit_bucket is null;
alter table public.credit_transactions alter column credit_bucket set default 'purchased';
alter table public.credit_transactions drop constraint if exists credit_transactions_credit_bucket_check;
alter table public.credit_transactions drop constraint if exists credit_transactions_transaction_type_check;
alter table public.credit_transactions add constraint credit_transactions_transaction_type_check check (transaction_type in ('purchase','consumption','expiration','refund','admin_adjustment','chargeback','unlimited_usage','daily_grant'));
alter table public.credit_transactions add constraint credit_transactions_credit_bucket_check check (credit_bucket in ('daily','purchased'));

create or replace function public.grant_daily_credits(p_for_date date default (now() at time zone 'UTC')::date)
returns integer language plpgsql security definer set search_path='' as $$
declare u record; v_daily integer; v_cap integer; v_current integer; v_grant integer; v_count integer:=0; v_lot uuid;
begin
 if p_for_date is null or p_for_date > (now() at time zone 'UTC')::date then raise exception 'INVALID_GRANT_DATE'; end if;
 for u in
  select p.id,p.role,p.premium_until
  from public.profiles p
  where coalesce(p.is_suspended,false)=false
  order by p.id
 loop
  perform pg_advisory_xact_lock(hashtextextended(u.id::text || ':unified_credits',0));
  v_daily:=case when u.role='ceo' then 0 when u.premium_until>now() then 500 else 50 end;
  v_cap:=case when u.role='ceo' then 0 when u.premium_until>now() then 5000 else 500 end;
  if v_daily=0 then continue; end if;
  select coalesce(sum(credits_remaining),0)::integer into v_current
   from public.credit_lots
   where user_id=u.id and credit_bucket='daily' and status='active' and credits_remaining>0;
  v_grant:=least(v_daily,greatest(0,v_cap-v_current));
  if v_grant<=0 then continue; end if;
  insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket,grant_date)
   values(u.id,null,'dynamic_qr',v_grant,v_grant,now(),null,'active','daily',p_for_date)
   on conflict (user_id,grant_date) where credit_bucket='daily' do nothing
   returning id into v_lot;
  if v_lot is not null then
   insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
    values(u.id,v_lot,'dynamic_qr','daily_grant',v_grant,'Recarga diaria de créditos',jsonb_build_object('grant_date',p_for_date,'daily_allowance',v_daily,'daily_cap',v_cap),'daily');
   v_count:=v_count+1;
  end if;
  v_lot:=null;
 end loop;
 return v_count;
end; $$;


create or replace function public.grant_daily_credits_for_user(p_user_id uuid,p_for_date date default (now() at time zone 'UTC')::date)
returns integer language plpgsql security definer set search_path='' as $$
declare u public.profiles%rowtype; v_daily integer; v_cap integer; v_current integer; v_grant integer; v_lot uuid;
begin
 if p_user_id is null or p_for_date is null or p_for_date>(now() at time zone 'UTC')::date then raise exception 'INVALID_GRANT_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 select * into u from public.profiles where id=p_user_id;
 if not found or coalesce(u.is_suspended,false) then return 0; end if;
 v_daily:=case when u.role='ceo' then 0 when u.premium_until>now() then 500 else 50 end;
 v_cap:=case when u.role='ceo' then 0 when u.premium_until>now() then 5000 else 500 end;
 if v_daily=0 then return 0; end if;
 select coalesce(sum(credits_remaining),0)::integer into v_current from public.credit_lots
  where user_id=p_user_id and credit_bucket='daily' and status='active' and credits_remaining>0;
 v_grant:=least(v_daily,greatest(0,v_cap-v_current));
 if v_grant<=0 then return 0; end if;
 insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket,grant_date)
  values(p_user_id,null,'dynamic_qr',v_grant,v_grant,now(),null,'active','daily',p_for_date)
  on conflict (user_id,grant_date) where credit_bucket='daily' do nothing returning id into v_lot;
 if v_lot is null then return 0; end if;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
  values(p_user_id,v_lot,'dynamic_qr','daily_grant',v_grant,'Recarga diaria de créditos',jsonb_build_object('grant_date',p_for_date,'daily_allowance',v_daily,'daily_cap',v_cap),'daily');
 return v_grant;
end; $$;
revoke all on function public.grant_daily_credits_for_user(uuid,date) from public,anon,authenticated;
grant execute on function public.grant_daily_credits_for_user(uuid,date) to service_role;

create or replace function public.consume_unified_credit(p_user_id uuid,p_credit_type text,p_resource_id uuid,p_request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_lot public.credit_lots%rowtype;
begin
 if p_user_id is null or p_request_id is null or p_credit_type not in ('dynamic_qr','short_link') then
  raise exception 'INVALID_REQUEST' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 select * into v_lot from public.credit_lots
  where user_id=p_user_id and credit_bucket='daily' and status='active' and credits_remaining>0
  order by credited_at asc,id asc limit 1 for update;
 if not found then
  select * into v_lot from public.credit_lots
   where user_id=p_user_id and credit_bucket='purchased' and status='active' and credits_remaining>0
   order by credited_at asc,id asc limit 1 for update;
 end if;
 if not found then raise exception 'INSUFFICIENT_UNIFIED_CREDITS' using errcode='P0001'; end if;
 update public.credit_lots set credits_remaining=credits_remaining-1,
  status=case when credits_remaining-1=0 then 'depleted' else 'active' end
  where id=v_lot.id;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata,credit_bucket)
  values(p_user_id,v_lot.id,p_credit_type,'consumption',-1,p_resource_id,p_request_id,
   case when p_credit_type='dynamic_qr' then 'Creación de QR dinámico' else 'Creación de enlace corto' end,
   jsonb_build_object('wallet_bucket',v_lot.credit_bucket),v_lot.credit_bucket
  );
 return v_lot.id;
end; $$;

create or replace function public.create_dynamic_qr_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype; v_attempt integer:=0; v_is_ceo boolean:=false; v_lot uuid;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 select (role='ceo') into v_is_ceo from public.profiles where id=p_user_id;
 v_is_ceo:=coalesce(v_is_ceo,false);
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'dynamic_qr' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug into v_id,v_slug from public.dynamic_qrs where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.dynamic_qrs(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,nullif(trim(p_title),'')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if; end;
 end loop;
 if v_is_ceo then
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata,credit_bucket)
   values(p_user_id,null,'dynamic_qr','unlimited_usage',-1,v_id,p_request_id,'Uso ilimitado CEO — sin descuento de créditos',jsonb_build_object('unlimited_access',true,'exempt_from_credit_deduction',true),'purchased');
 else
  v_lot:=public.consume_unified_credit(p_user_id,'dynamic_qr',v_id,p_request_id);
 end if;
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',nullif(trim(p_title),''),'replayed',false,'unlimited',v_is_ceo);
end; $$;

create or replace function public.create_short_link_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype; v_click_count bigint; v_created_at timestamptz; v_attempt integer:=0; v_is_ceo boolean:=false; v_lot uuid; v_title text;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));
 select (role='ceo') into v_is_ceo from public.profiles where id=p_user_id;
 v_is_ceo:=coalesce(v_is_ceo,false); v_title:=coalesce(nullif(trim(p_title),''),'Enlace FastQR');
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'short_link' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug,destination_url,title,click_count,created_at into v_id,v_slug,p_destination_url,v_title,v_click_count,v_created_at from public.short_links where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',v_title,'click_count',v_click_count,'created_at',v_created_at,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.short_links(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,v_title) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if; end;
 end loop;
 if v_is_ceo then
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata,credit_bucket)
   values(p_user_id,null,'short_link','unlimited_usage',-1,v_id,p_request_id,'Uso ilimitado CEO — sin descuento de créditos',jsonb_build_object('unlimited_access',true,'exempt_from_credit_deduction',true),'purchased');
 else
  v_lot:=public.consume_unified_credit(p_user_id,'short_link',v_id,p_request_id);
 end if;
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',v_title,'click_count',0,'created_at',now(),'replayed',false,'unlimited',v_is_ceo);
end; $$;

create or replace function public.expire_credit_lots()
returns integer language plpgsql security definer set search_path='' as $$
declare v_lot record; v_count integer:=0;
begin
 for v_lot in select id,user_id,credit_type,credits_remaining from public.credit_lots
  where credit_bucket='purchased' and status='active' and credits_remaining>0 and expires_at is not null and expires_at<=now()
  order by expires_at for update skip locked
 loop
  update public.credit_lots set credits_remaining=0,status='expired' where id=v_lot.id;
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,description,credit_bucket)
   values(v_lot.user_id,v_lot.id,v_lot.credit_type,'expiration',-v_lot.credits_remaining,'Vencimiento de créditos heredados','purchased');
  v_count:=v_count+1;
 end loop;
 return v_count;
end; $$;


create or replace function public.approve_credit_order_and_grant(p_order_id uuid,p_provider_payment_id text,p_approved_at timestamptz,p_provider_metadata jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.credit_orders%rowtype; v_lot_id uuid;
begin
 if p_order_id is null or nullif(trim(p_provider_payment_id),'') is null or p_approved_at is null then raise exception 'INVALID_APPROVAL' using errcode='22023'; end if;
 select * into v_order from public.credit_orders where id=p_order_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 if v_order.status='approved' then
  select id into v_lot_id from public.credit_lots where order_id=v_order.id;
  if v_lot_id is not null then return jsonb_build_object('credited',false,'already_credited',true,'lot_id',v_lot_id); end if;
  raise exception 'APPROVED_ORDER_WITHOUT_CREDIT_LOT' using errcode='P0001';
 end if;
 if v_order.status<>'pending' or v_order.provider<>'mercadopago' or v_order.currency<>'ARS' then raise exception 'ORDER_NOT_PAYABLE' using errcode='P0001'; end if;
 update public.credit_orders set status='approved',provider_payment_id=p_provider_payment_id,approved_at=p_approved_at,metadata=metadata||coalesce(p_provider_metadata,'{}'::jsonb),updated_at=now() where id=p_order_id;
 insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket)
 values(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,p_approved_at,null,'active','purchased') returning id into v_lot_id;
 insert into public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
 values(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,'Acreditación por compra de paquete',jsonb_build_object('provider_payment_id',p_provider_payment_id),'purchased');
 return jsonb_build_object('credited',true,'already_credited',false,'lot_id',v_lot_id,'credits_granted',v_order.credits_granted,'expires_at',null);
end; $$;

create or replace function public.paypal_fulfill_credit_order(p_order_id uuid,p_provider_payment_id text,p_amount numeric,p_currency text)
returns boolean language plpgsql security definer set search_path='public','pg_temp' as $$
declare v_order public.credit_orders%rowtype; v_lot_id uuid;
begin
 if p_order_id is null or nullif(trim(p_provider_payment_id),'') is null or p_amount is null or p_amount<=0 or p_currency is distinct from 'USD' then return false; end if;
 select * into v_order from public.credit_orders where id=p_order_id and provider='paypal' for update;
 if not found or v_order.provider_environment is distinct from 'test' or v_order.currency is distinct from 'ARS'
  or v_order.metadata->>'environment' is distinct from 'sandbox' or v_order.metadata->>'payment_currency' is distinct from 'USD' then return false; end if;
 if v_order.status='approved' then return v_order.provider_payment_id=p_provider_payment_id; end if;
 if v_order.status<>'pending' or v_order.amount_usd is distinct from p_amount
  or exists(select 1 from public.credit_orders where provider='paypal' and provider_payment_id=p_provider_payment_id and id<>p_order_id) then return false; end if;
 update public.credit_orders set status='approved',provider_payment_id=p_provider_payment_id,approved_at=now(),updated_at=now() where id=p_order_id;
 insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status,credit_bucket)
 values(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,now(),null,'active','purchased') returning id into v_lot_id;
 insert into public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata,credit_bucket)
 values(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,'Compra de créditos unificados',
  jsonb_build_object('provider','paypal','provider_payment_id',p_provider_payment_id),'purchased');
 return true;
end; $$;

-- Paid lots are perpetual from this migration forward; daily refill runs once a day.
revoke all on function public.grant_daily_credits(date) from public,anon,authenticated;
revoke all on function public.consume_unified_credit(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.grant_daily_credits(date) to service_role;
grant execute on function public.consume_unified_credit(uuid,text,uuid,uuid) to service_role;
revoke all on function public.create_dynamic_qr_with_credit(uuid,text,text,uuid) from public,anon,authenticated;
revoke all on function public.create_short_link_with_credit(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.create_dynamic_qr_with_credit(uuid,text,text,uuid) to service_role;
grant execute on function public.create_short_link_with_credit(uuid,text,text,uuid) to service_role;
do $$ begin
 if exists(select 1 from pg_namespace where nspname='cron') then
  if exists(select 1 from cron.job where jobname='fastqr-grant-daily-credits') then perform cron.unschedule('fastqr-grant-daily-credits'); end if;
  perform cron.schedule('fastqr-grant-daily-credits','5 0 * * *','select public.grant_daily_credits();');
 end if;
end $$;
