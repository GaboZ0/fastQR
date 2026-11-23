-- Manual refund request workflow and append-only credit ledger.
create index if not exists donation_orders_user_id_idx on public.donation_orders(user_id);
create table public.credit_refund_requests(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.credit_orders(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict,
 reason text not null check(length(trim(reason)) between 10 and 1000),
 status text not null default 'pending' check(status in('pending','approved','rejected','cancelled')),
 reviewed_by uuid references auth.users(id) on delete set null,
 admin_note text,created_at timestamptz not null default now(),reviewed_at timestamptz
);
create unique index credit_refund_one_pending_per_order on public.credit_refund_requests(order_id) where status='pending';
create index credit_refund_user_created_idx on public.credit_refund_requests(user_id,created_at desc);
alter table public.credit_refund_requests enable row level security;
revoke all on public.credit_refund_requests from anon,authenticated;
grant all on public.credit_refund_requests to service_role;
create or replace function public.prevent_credit_transaction_mutation()
returns trigger language plpgsql set search_path='' as $$
begin raise exception 'CREDIT_LEDGER_IS_IMMUTABLE: insert a compensating transaction instead'; end; $$;
revoke all on function public.prevent_credit_transaction_mutation() from public,anon,authenticated;
drop trigger if exists credit_transactions_immutable on public.credit_transactions;
create trigger credit_transactions_immutable before update or delete on public.credit_transactions for each row execute function public.prevent_credit_transaction_mutation();
revoke update,delete,truncate on public.credit_transactions from service_role;
grant select,insert on public.credit_transactions to service_role;