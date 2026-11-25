-- Preserve financial/audit records while removing the account identity.
create table if not exists public.account_deletion_tombstones (
  id uuid primary key default gen_random_uuid(),
  deleted_at timestamptz not null default now()
);

alter table public.account_deletion_tombstones enable row level security;
revoke all on table public.account_deletion_tombstones from anon, authenticated;

do $$
declare r record;
begin
  for r in
    select c.conname, n.nspname, t.relname
    from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    where c.contype='f' and c.confrelid='auth.users'::regclass
      and n.nspname='public'
      and t.relname in ('credit_orders','credit_lots','credit_transactions',
        'credit_refund_requests','dynamic_qrs','premium_day_grants',
        'premium_payments','premium_subscriptions')
  loop
    execute format('alter table %I.%I drop constraint %I',r.nspname,r.relname,r.conname);
  end loop;
end $$;

alter table public.credit_orders alter column user_id drop not null;
alter table public.credit_lots alter column user_id drop not null;
alter table public.credit_transactions alter column user_id drop not null;
alter table public.credit_refund_requests alter column user_id drop not null;
alter table public.premium_payments alter column user_id drop not null;
alter table public.premium_day_grants alter column actor_user_id drop not null;
alter table public.premium_subscriptions alter column user_id drop not null;

alter table public.credit_orders add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.credit_lots add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.credit_transactions add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.credit_refund_requests add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.premium_payments add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.premium_subscriptions add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;
alter table public.donation_orders add column if not exists deletion_ref uuid references public.account_deletion_tombstones(id) on delete set null;

-- Permit only the server-side anonymization update on the otherwise immutable ledger.
-- All accounting values and transaction relationships remain unchanged.
create or replace function public.prevent_credit_transaction_mutation()
returns trigger
language plpgsql
set search_path = ''
as $ledger$
begin
  if auth.role() = 'service_role'
     and old.user_id is not null
     and new.user_id is null
     and new.deletion_ref is not null
     and (to_jsonb(new) - array['user_id','description','metadata','deletion_ref'])
         = (to_jsonb(old) - array['user_id','description','metadata','deletion_ref']) then
    return new;
  end if;
  raise exception 'CREDIT_LEDGER_IS_IMMUTABLE: insert a compensating transaction instead';
end;
$ledger$;

create or replace function public.delete_account_and_anonymize(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_deletion_ref uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception 'service role required';
  end if;
  if p_user_id is null then raise exception 'user id required'; end if;

  insert into public.account_deletion_tombstones default values returning id into v_deletion_ref;

  update public.credit_orders set user_id=null, deletion_ref=v_deletion_ref, provider_preference_id=null, provider_payment_id=null, metadata='{}'::jsonb where user_id=p_user_id;
  update public.credit_lots set user_id=null, deletion_ref=v_deletion_ref where user_id=p_user_id;
  update public.credit_transactions set user_id=null, deletion_ref=v_deletion_ref,
    description='Movimiento de créditos de cuenta eliminada', metadata='{}'::jsonb, resource_id=null, request_id=null where user_id=p_user_id;
  update public.credit_refund_requests set user_id=null, deletion_ref=v_deletion_ref,
    reason='Solicitud de reintegro de cuenta eliminada', admin_note=null where user_id=p_user_id;
  update public.premium_payments set user_id=null, deletion_ref=v_deletion_ref,
    provider_payment_id=null, provider_preference_id=null, provider_authorized_payment_id=null, metadata='{}'::jsonb where user_id=p_user_id;
  update public.premium_subscriptions set user_id=null, deletion_ref=v_deletion_ref,
    provider_subscription_id=null, last_authorized_payment_id=null where user_id=p_user_id;
  update public.donation_orders set user_id=null, deletion_ref=v_deletion_ref,
    donor_email=null, donor_message=null, provider_preference_id=null, provider_payment_id=null, metadata='{}'::jsonb where user_id=p_user_id;

  update public.admin_audit_logs set actor_user_id=null, details='{}'::jsonb where actor_user_id=p_user_id;
  update public.admin_audit_logs set target_user_id=null, details='{}'::jsonb where target_user_id=p_user_id;
  update public.premium_day_grants set actor_user_id=null where actor_user_id=p_user_id;
  delete from public.premium_day_grants where target_user_id=p_user_id;
  update public.credit_refund_requests set reviewed_by=null where reviewed_by=p_user_id;

  delete from public.dynamic_qrs where user_id=p_user_id;
  delete from public.short_links where user_id=p_user_id;
  delete from public.qr_history where user_id=p_user_id;

  return v_deletion_ref;
end;
$$;

revoke all on function public.delete_account_and_anonymize(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_and_anonymize(uuid) to service_role;
