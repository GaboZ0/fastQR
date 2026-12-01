-- Privacy-conscious, server-side analytics for dynamic QR scans.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.dynamic_qr_scan_events (
  id bigint generated always as identity primary key,
  dynamic_qr_id uuid not null references public.dynamic_qrs(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  device_category text not null default 'unknown' check (device_category in ('mobile','tablet','desktop','bot','unknown')),
  browser text not null default 'Unknown',
  operating_system text not null default 'Unknown',
  country_code text,
  referrer_domain text,
  is_bot boolean not null default false,
  request_method text not null default 'GET' check (request_method in ('GET','HEAD'))
);
create index if not exists dynamic_qr_scan_events_qr_date_idx
  on private.dynamic_qr_scan_events(dynamic_qr_id, scanned_at desc);
create index if not exists dynamic_qr_scan_events_qr_bot_date_idx
  on private.dynamic_qr_scan_events(dynamic_qr_id, is_bot, scanned_at desc);
alter table private.dynamic_qr_scan_events enable row level security;
revoke all on private.dynamic_qr_scan_events from public, anon, authenticated;
grant select, insert, delete on private.dynamic_qr_scan_events to service_role;
grant usage, select on sequence private.dynamic_qr_scan_events_id_seq to service_role;

create or replace function public.resolve_dynamic_qr(
  p_slug text,
  p_device text default 'unknown',
  p_browser text default 'Unknown',
  p_os text default 'Unknown',
  p_country text default null,
  p_referrer text default null,
  p_is_bot boolean default false,
  p_method text default 'GET'
)
returns table(destination_url text)
language plpgsql
security definer
set search_path = ''
as $$
declare v_qr public.dynamic_qrs%rowtype;
begin
  if p_slug is null or p_slug !~ '^[A-Za-z0-9_-]{5,16}$' then return; end if;
  update public.dynamic_qrs q
     set click_count = q.click_count + 1
   where q.slug = p_slug and q.is_active = true
   returning q.* into v_qr;
  if not found then return; end if;

  insert into private.dynamic_qr_scan_events(
    dynamic_qr_id, device_category, browser, operating_system,
    country_code, referrer_domain, is_bot, request_method
  ) values (
    v_qr.id,
    case when p_device in ('mobile','tablet','desktop','bot','unknown') then p_device else 'unknown' end,
    left(coalesce(nullif(p_browser,''),'Unknown'),80),
    left(coalesce(nullif(p_os,''),'Unknown'),80),
    case when p_country ~ '^[A-Z]{2}$' then p_country else null end,
    left(nullif(p_referrer,''),253),
    coalesce(p_is_bot,false),
    case when p_method='HEAD' then 'HEAD' else 'GET' end
  );
  return query select v_qr.destination_url;
end;
$$;
revoke all on function public.resolve_dynamic_qr(text,text,text,text,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.resolve_dynamic_qr(text,text,text,text,text,text,boolean,text) to service_role;

create or replace function public.get_dynamic_qr_analytics(
  p_qr_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED' using errcode='42501'; end if;
  if p_qr_id is null or p_from is null or p_to is null or p_to <= p_from
     or p_to - p_from > interval '366 days' then
    raise exception 'INVALID_ANALYTICS_RANGE' using errcode='22023';
  end if;
  if not exists(select 1 from public.dynamic_qrs q where q.id=p_qr_id and q.user_id=auth.uid()) then
    raise exception 'QR_NOT_FOUND' using errcode='P0002';
  end if;

  with filtered as (
    select * from private.dynamic_qr_scan_events e
     where e.dynamic_qr_id=p_qr_id and e.scanned_at >= p_from and e.scanned_at < p_to
  ), daily as (
    select date_trunc(case when p_to-p_from <= interval '2 days' then 'hour' else 'day' end, scanned_at) bucket,
           count(*) filter(where not is_bot) human,
           count(*) filter(where is_bot) bots
      from filtered group by 1 order by 1
  ), devices as (
    select device_category name, count(*) value from filtered where not is_bot group by 1 order by 2 desc
  ), browsers as (
    select browser name, count(*) value from filtered where not is_bot group by 1 order by 2 desc limit 8
  ), systems as (
    select operating_system name, count(*) value from filtered where not is_bot group by 1 order by 2 desc limit 8
  ), countries as (
    select country_code name, count(*) value from filtered where not is_bot and country_code is not null group by 1 order by 2 desc limit 10
  ), referrers as (
    select referrer_domain name, count(*) value from filtered where not is_bot and referrer_domain is not null group by 1 order by 2 desc limit 10
  ), recent as (
    select scanned_at, device_category, browser, operating_system, country_code, referrer_domain, is_bot, request_method
      from filtered order by scanned_at desc limit 30
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'human', (select count(*) from filtered where not is_bot),
    'bots', (select count(*) from filtered where is_bot),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('at',bucket,'human',human,'bots',bots) order by bucket) from daily),'[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('name',name,'value',value)) from devices),'[]'::jsonb),
    'browsers', coalesce((select jsonb_agg(jsonb_build_object('name',name,'value',value)) from browsers),'[]'::jsonb),
    'systems', coalesce((select jsonb_agg(jsonb_build_object('name',name,'value',value)) from systems),'[]'::jsonb),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('name',name,'value',value)) from countries),'[]'::jsonb),
    'referrers', coalesce((select jsonb_agg(jsonb_build_object('name',name,'value',value)) from referrers),'[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object(
      'at',scanned_at,'device',device_category,'browser',browser,'os',operating_system,
      'country',country_code,'referrer',referrer_domain,'bot',is_bot,'method',request_method
    ) order by scanned_at desc) from recent),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_dynamic_qr_analytics(uuid,timestamptz,timestamptz) from public, anon;
grant execute on function public.get_dynamic_qr_analytics(uuid,timestamptz,timestamptz) to authenticated, service_role;
