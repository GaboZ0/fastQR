-- Credit ledger, idempotent resource creation, public dynamic redirects and donation records.
create table public.donation_orders(
 id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete set null,
 donor_email text,donor_message text,amount_ars numeric(14,2) not null check(amount_ars>0),
 currency text not null default 'ARS' check(currency='ARS'),provider text not null default 'mercadopago' check(provider='mercadopago'),
 provider_environment text not null default 'test' check(provider_environment in('test','production')),
 status text not null default 'pending' check(status in('pending','approved','rejected','cancelled','refunded','charged_back')),
 provider_preference_id text,provider_payment_id text,approved_at timestamptz,created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),metadata jsonb not null default '{}'::jsonb
);
create unique index donation_orders_provider_payment_unique on public.donation_orders(provider,provider_payment_id) where provider_payment_id is not null;
create index donation_orders_created_idx on public.donation_orders(created_at desc);
alter table public.donation_orders enable row level security;
revoke all on public.donation_orders from anon,authenticated;
grant all on public.donation_orders to service_role;
alter table public.credit_transactions add column if not exists request_id uuid;
create unique index if not exists credit_transactions_request_id_unique on public.credit_transactions(request_id) where request_id is not null;

create or replace function public.create_short_link_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_lot public.credit_lots%rowtype;v_id uuid;v_slug text;v_existing public.credit_transactions%rowtype;v_click_count bigint;v_created_at timestamptz;v_attempt integer:=0;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':short_link',0));
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'short_link' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505';end if;
  select id,slug,destination_url,title,click_count,created_at into v_id,v_slug,p_destination_url,p_title,v_click_count,v_created_at from public.short_links where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'click_count',v_click_count,'created_at',v_created_at,'replayed',true);end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 select * into v_lot from public.credit_lots where user_id=p_user_id and credit_type='short_link' and status='active' and credits_remaining>0 and expires_at>now() order by expires_at,credited_at,id limit 1 for update;
 if not found then raise exception 'INSUFFICIENT_SHORT_LINK_CREDITS' using errcode='P0001';end if;
 loop
  v_attempt:=v_attempt+1;v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.short_links(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,coalesce(nullif(trim(p_title),''),'Enlace FastQR')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise;end if;end;
 end loop;
 update public.credit_lots set credits_remaining=credits_remaining-1,status=case when credits_remaining-1=0 then 'depleted' else 'active' end where id=v_lot.id;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description) values(p_user_id,v_lot.id,'short_link','consumption',-1,v_id,p_request_id,'Creación de enlace corto');
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',coalesce(nullif(trim(p_title),''),'Enlace FastQR'),'click_count',0,'created_at',now(),'replayed',false);
end; $$;

create or replace function public.create_dynamic_qr_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_lot public.credit_lots%rowtype;v_id uuid;v_slug text;v_existing public.credit_transactions%rowtype;v_attempt integer:=0;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':dynamic_qr',0));
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'dynamic_qr' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505';end if;
  select id,slug,destination_url,title into v_id,v_slug,p_destination_url,p_title from public.dynamic_qrs where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'replayed',true);end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 select * into v_lot from public.credit_lots where user_id=p_user_id and credit_type='dynamic_qr' and status='active' and credits_remaining>0 and expires_at>now() order by expires_at,credited_at,id limit 1 for update;
 if not found then raise exception 'INSUFFICIENT_DYNAMIC_QR_CREDITS' using errcode='P0001';end if;
 loop
  v_attempt:=v_attempt+1;v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.dynamic_qrs(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,nullif(trim(p_title),'')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise;end if;end;
 end loop;
 update public.credit_lots set credits_remaining=credits_remaining-1,status=case when credits_remaining-1=0 then 'depleted' else 'active' end where id=v_lot.id;
 insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description) values(p_user_id,v_lot.id,'dynamic_qr','consumption',-1,v_id,p_request_id,'Creación de QR dinámico');
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',nullif(trim(p_title),''),'replayed',false);
end; $$;

create or replace function public.update_credit_resource_destination(p_user_id uuid,p_resource_type text,p_resource_id uuid,p_destination_url text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_rows integer;
begin
 if p_user_id is null or p_resource_id is null or p_resource_type not in('short_link','dynamic_qr') then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023';end if;
 if p_resource_type='short_link' then update public.short_links set destination_url=p_destination_url where id=p_resource_id and user_id=p_user_id;
 else update public.dynamic_qrs set destination_url=p_destination_url,updated_at=now() where id=p_resource_id and user_id=p_user_id;end if;
 get diagnostics v_rows=row_count;return v_rows=1;
end; $$;

create or replace function public.resolve_dynamic_qr(p_slug text)
returns table(destination_url text) language plpgsql security definer set search_path='' as $$
begin
 if p_slug is null or p_slug !~ '^[A-Za-z0-9_-]{5,16}$' then return;end if;
 return query update public.dynamic_qrs q set click_count=q.click_count+1 where q.slug=p_slug and q.is_active=true returning q.destination_url;
end; $$;

create or replace function public.expire_credit_lots()
returns integer language plpgsql security definer set search_path='' as $$
declare v_lot record;v_count integer:=0;
begin
 for v_lot in select id,user_id,credit_type,credits_remaining from public.credit_lots where status='active' and credits_remaining>0 and expires_at<=now() order by expires_at for update skip locked loop
  update public.credit_lots set credits_remaining=0,status='expired' where id=v_lot.id;
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,description) values(v_lot.user_id,v_lot.id,v_lot.credit_type,'expiration',-v_lot.credits_remaining,'Vencimiento anual de créditos');
  v_count:=v_count+1;
 end loop;return v_count;
end; $$;

create or replace function public.approve_credit_order_and_grant(p_order_id uuid,p_provider_payment_id text,p_approved_at timestamptz,p_provider_metadata jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.credit_orders%rowtype;v_lot_id uuid;
begin
 if p_order_id is null or nullif(trim(p_provider_payment_id),'') is null or p_approved_at is null then raise exception 'INVALID_APPROVAL' using errcode='22023';end if;
 select * into v_order from public.credit_orders where id=p_order_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002';end if;
 if v_order.status='approved' then select id into v_lot_id from public.credit_lots where order_id=v_order.id;if v_lot_id is not null then return jsonb_build_object('credited',false,'already_credited',true,'lot_id',v_lot_id);end if;raise exception 'APPROVED_ORDER_WITHOUT_CREDIT_LOT' using errcode='P0001';end if;
 if v_order.status<>'pending' then raise exception 'ORDER_NOT_PENDING' using errcode='P0001';end if;
 if v_order.provider<>'mercadopago' or v_order.currency<>'ARS' then raise exception 'UNSUPPORTED_PAYMENT_PROVIDER_OR_CURRENCY' using errcode='22023';end if;
 update public.credit_orders set status='approved',provider_payment_id=p_provider_payment_id,approved_at=p_approved_at,metadata=metadata||coalesce(p_provider_metadata,'{}'::jsonb),updated_at=now() where id=p_order_id;
 insert into public.credit_lots(user_id,order_id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status) values(v_order.user_id,v_order.id,v_order.credit_type,v_order.credits_granted,v_order.credits_granted,p_approved_at,p_approved_at+interval '1 year','active') returning id into v_lot_id;
 insert into public.credit_transactions(user_id,lot_id,order_id,credit_type,transaction_type,credits_delta,description,metadata) values(v_order.user_id,v_lot_id,v_order.id,v_order.credit_type,'purchase',v_order.credits_granted,'Acreditación por compra de paquete',jsonb_build_object('provider_payment_id',p_provider_payment_id));
 return jsonb_build_object('credited',true,'already_credited',false,'lot_id',v_lot_id,'credits_granted',v_order.credits_granted,'expires_at',p_approved_at+interval '1 year');
end; $$;

revoke all on function public.create_short_link_with_credit(uuid,text,text,uuid) from public,anon,authenticated;
revoke all on function public.create_dynamic_qr_with_credit(uuid,text,text,uuid) from public,anon,authenticated;
revoke all on function public.update_credit_resource_destination(uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.expire_credit_lots() from public,anon,authenticated;
revoke all on function public.resolve_dynamic_qr(text) from public,authenticated;
revoke all on function public.approve_credit_order_and_grant(uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.create_short_link_with_credit(uuid,text,text,uuid) to service_role;
grant execute on function public.create_dynamic_qr_with_credit(uuid,text,text,uuid) to service_role;
grant execute on function public.update_credit_resource_destination(uuid,text,uuid,text) to service_role;
grant execute on function public.expire_credit_lots() to service_role;
grant execute on function public.resolve_dynamic_qr(text) to anon,authenticated;
grant execute on function public.approve_credit_order_and_grant(uuid,text,timestamptz,jsonb) to service_role;
grant delete on public.dynamic_qrs to authenticated;
create policy "Users can delete their own dynamic QRs" on public.dynamic_qrs for delete to authenticated using((select auth.uid())=user_id);
do $$ begin if not exists(select 1 from cron.job where jobname='fastqr-expire-credit-lots') then perform cron.schedule('fastqr-expire-credit-lots','15 * * * *','select public.expire_credit_lots();');end if;end; $$;