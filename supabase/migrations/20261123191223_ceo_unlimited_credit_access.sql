-- CEO-only unlimited access to dynamic QR and short-link creation.
-- Authorization is checked server-side against profiles.role; client claims are never trusted.
alter table public.credit_transactions
  drop constraint if exists credit_transactions_transaction_type_check;
alter table public.credit_transactions
  add constraint credit_transactions_transaction_type_check
  check (transaction_type = any (array['purchase','consumption','expiration','refund','admin_adjustment','chargeback','unlimited_usage']::text[]));

create or replace function public.create_dynamic_qr_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
 v_lot public.credit_lots%rowtype; v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype;
 v_attempt integer:=0; v_is_ceo boolean:=false;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':dynamic_qr',0));
 select (role='ceo') into v_is_ceo from public.profiles where id=p_user_id;
 v_is_ceo:=coalesce(v_is_ceo,false);
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'dynamic_qr' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug,destination_url,title into v_id,v_slug,p_destination_url,p_title from public.dynamic_qrs where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 if not v_is_ceo then
  select * into v_lot from public.credit_lots where user_id=p_user_id and credit_type='dynamic_qr' and status='active' and credits_remaining>0 and expires_at>now()
  order by expires_at asc,credited_at asc,id asc limit 1 for update;
  if not found then raise exception 'INSUFFICIENT_DYNAMIC_QR_CREDITS' using errcode='P0001'; end if;
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.dynamic_qrs(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,nullif(trim(p_title),'')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if;
  end;
 end loop;
 if v_is_ceo then
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata)
  values(p_user_id,null,'dynamic_qr','unlimited_usage',-1,v_id,p_request_id,'Uso ilimitado CEO — sin descuento de créditos',jsonb_build_object('unlimited_access',true,'exempt_from_credit_deduction',true));
 else
  update public.credit_lots set credits_remaining=credits_remaining-1,status=case when credits_remaining-1=0 then 'depleted' else 'active' end where id=v_lot.id;
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description)
  values(p_user_id,v_lot.id,'dynamic_qr','consumption',-1,v_id,p_request_id,'Creación de QR dinámico');
 end if;
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',nullif(trim(p_title),''),'replayed',false,'unlimited',v_is_ceo);
end;
$function$;

create or replace function public.create_short_link_with_credit(p_user_id uuid,p_destination_url text,p_title text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
 v_lot public.credit_lots%rowtype; v_id uuid; v_slug text; v_existing public.credit_transactions%rowtype;
 v_click_count bigint; v_created_at timestamptz; v_attempt integer:=0; v_is_ceo boolean:=false;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 if p_destination_url is null or length(p_destination_url)<8 or length(p_destination_url)>2048 or p_destination_url !~* '^https?://' then raise exception 'INVALID_DESTINATION_URL' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':short_link',0));
 select (role='ceo') into v_is_ceo from public.profiles where id=p_user_id;
 v_is_ceo:=coalesce(v_is_ceo,false);
 select * into v_existing from public.credit_transactions where request_id=p_request_id;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.credit_type<>'short_link' then raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode='23505'; end if;
  select id,slug,destination_url,title,click_count,created_at into v_id,v_slug,p_destination_url,p_title,v_click_count,v_created_at from public.short_links where id=v_existing.resource_id;
  if found then return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',p_title,'click_count',v_click_count,'created_at',v_created_at,'replayed',true); end if;
  raise exception 'REQUEST_ALREADY_PROCESSED_RESOURCE_REMOVED' using errcode='23505';
 end if;
 if not v_is_ceo then
  select * into v_lot from public.credit_lots where user_id=p_user_id and credit_type='short_link' and status='active' and credits_remaining>0 and expires_at>now()
  order by expires_at asc,credited_at asc,id asc limit 1 for update;
  if not found then raise exception 'INSUFFICIENT_SHORT_LINK_CREDITS' using errcode='P0001'; end if;
 end if;
 loop
  v_attempt:=v_attempt+1; v_slug:=substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.short_links(user_id,slug,destination_url,title) values(p_user_id,v_slug,p_destination_url,coalesce(nullif(trim(p_title),''),'Enlace FastQR')) returning id into v_id;
   exit;
  exception when unique_violation then if v_attempt>=5 then raise; end if;
  end;
 end loop;
 if v_is_ceo then
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description,metadata)
  values(p_user_id,null,'short_link','unlimited_usage',-1,v_id,p_request_id,'Uso ilimitado CEO — sin descuento de créditos',jsonb_build_object('unlimited_access',true,'exempt_from_credit_deduction',true));
 else
  update public.credit_lots set credits_remaining=credits_remaining-1,status=case when credits_remaining-1=0 then 'depleted' else 'active' end where id=v_lot.id;
  insert into public.credit_transactions(user_id,lot_id,credit_type,transaction_type,credits_delta,resource_id,request_id,description)
  values(p_user_id,v_lot.id,'short_link','consumption',-1,v_id,p_request_id,'Creación de enlace corto');
 end if;
 return jsonb_build_object('id',v_id,'slug',v_slug,'destination_url',p_destination_url,'title',coalesce(nullif(trim(p_title),''),'Enlace FastQR'),'click_count',0,'created_at',now(),'replayed',false,'unlimited',v_is_ceo);
end;
$function$;
