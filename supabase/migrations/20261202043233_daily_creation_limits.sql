-- Tope anti-abuso de creaciones por día (cuenta también lo creado y después borrado).
-- Gratis 10 QR / 30 enlaces · fastqr Pro 50 / 200 · fastqr Premium 200 / 1000 (en 24 horas).
create or replace function public.daily_creation_limit(p_tier text, p_type text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_tier = 'unlimited' then null
    when p_type = 'dynamic_qr' then case p_tier when 'pro' then 200 when 'premium' then 50 else 10 end
    else case p_tier when 'pro' then 1000 when 'premium' then 200 else 30 end
  end;
$$;
revoke all on function public.daily_creation_limit(text, text) from public, anon, authenticated;

create index if not exists credit_transactions_user_type_created_idx
  on public.credit_transactions (user_id, credit_type, created_at desc);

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
 if public.daily_creation_limit(v_limits->>'tier','dynamic_qr') is not null and (
      select count(*) from public.credit_transactions
       where user_id=p_user_id and credit_type='dynamic_qr' and resource_id is not null
         and created_at > now() - interval '24 hours'
    ) >= public.daily_creation_limit(v_limits->>'tier','dynamic_qr') then
  raise exception 'DAILY_LIMIT_REACHED_DYNAMIC_QR' using errcode='P0001';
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
 if public.daily_creation_limit(v_limits->>'tier','short_link') is not null and (
      select count(*) from public.credit_transactions
       where user_id=p_user_id and credit_type='short_link' and resource_id is not null
         and created_at > now() - interval '24 hours'
    ) >= public.daily_creation_limit(v_limits->>'tier','short_link') then
  raise exception 'DAILY_LIMIT_REACHED_SHORT_LINK' using errcode='P0001';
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

