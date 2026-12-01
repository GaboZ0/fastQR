-- FastQR: charge per creation (15 per short link, 60 per dynamic QR).
-- Preserve the immutable transaction ledger and record how a single charge is
-- allocated across multiple daily/purchased lots.
create table if not exists public.credit_transaction_allocations (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.credit_transactions(id) on delete restrict,
  lot_id uuid not null references public.credit_lots(id) on delete restrict,
  credits_consumed integer not null check (credits_consumed > 0),
  created_at timestamptz not null default now()
);
create index if not exists credit_transaction_allocations_transaction_idx
  on public.credit_transaction_allocations(transaction_id);
create index if not exists credit_transaction_allocations_lot_idx
  on public.credit_transaction_allocations(lot_id);

alter table public.credit_transaction_allocations enable row level security;
revoke all on public.credit_transaction_allocations from public, anon, authenticated;
grant select, insert on public.credit_transaction_allocations to service_role;

create or replace function public.consume_unified_credit(
  p_user_id uuid,
  p_credit_type text,
  p_resource_id uuid,
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost integer;
  v_remaining integer;
  v_take integer;
  v_lot record;
  v_first_lot uuid;
  v_first_bucket text;
  v_allocations jsonb := '[]'::jsonb;
  v_transaction_id uuid;
begin
  if p_user_id is null or p_request_id is null
     or p_credit_type not in ('dynamic_qr','short_link') then
    raise exception 'INVALID_REQUEST' using errcode='22023';
  end if;

  v_cost := case when p_credit_type='short_link' then 15 else 60 end;
  v_remaining := v_cost;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':unified_credits',0));

  for v_lot in
    select id, credit_bucket, credits_remaining
    from public.credit_lots
    where user_id=p_user_id
      and credit_bucket in ('daily','purchased')
      and status='active'
      and credits_remaining>0
    order by case credit_bucket when 'daily' then 0 else 1 end,
             credited_at asc, id asc
    for update
  loop
    exit when v_remaining=0;
    v_take := least(v_lot.credits_remaining,v_remaining);

    update public.credit_lots
    set credits_remaining=credits_remaining-v_take,
        status=case when credits_remaining-v_take=0 then 'depleted' else 'active' end
    where id=v_lot.id;

    if v_first_lot is null then
      v_first_lot := v_lot.id;
      v_first_bucket := v_lot.credit_bucket;
    end if;

    v_allocations := v_allocations || jsonb_build_array(
      jsonb_build_object('lot_id',v_lot.id,'credit_bucket',v_lot.credit_bucket,'credits',v_take)
    );
    v_remaining := v_remaining-v_take;
  end loop;

  if v_remaining>0 then
    raise exception 'INSUFFICIENT_UNIFIED_CREDITS'
      using errcode='P0001',
            detail=format('required=%s; missing=%s',v_cost,v_remaining);
  end if;

  insert into public.credit_transactions(
    user_id,lot_id,credit_type,transaction_type,credits_delta,
    resource_id,request_id,description,metadata,credit_bucket
  )
  values(
    p_user_id,v_first_lot,p_credit_type,'consumption',-v_cost,
    p_resource_id,p_request_id,
    case when p_credit_type='dynamic_qr'
      then 'Creación de QR dinámico'
      else 'Creación de enlace corto' end,
    jsonb_build_object(
      'wallet_bucket',v_first_bucket,
      'credits_charged',v_cost,
      'allocations',v_allocations
    ),
    v_first_bucket
  )
  returning id into v_transaction_id;

  insert into public.credit_transaction_allocations(transaction_id,lot_id,credits_consumed)
  select v_transaction_id,
         (allocation->>'lot_id')::uuid,
         (allocation->>'credits')::integer
  from jsonb_array_elements(v_allocations) as allocation;

  return v_first_lot;
end;
$$;

revoke all on function public.consume_unified_credit(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.consume_unified_credit(uuid,text,uuid,uuid) to service_role;
