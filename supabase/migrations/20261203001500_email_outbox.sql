-- Registro de correos transaccionales (recibos y avisos de vencimiento).
-- dedupe_key único: evita mandar dos veces el mismo correo. Solo lo toca la función email-dispatch (service_role).
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('receipt','expiry_7d','expiry_1d')),
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists email_outbox_user_idx on public.email_outbox (user_id);
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;
