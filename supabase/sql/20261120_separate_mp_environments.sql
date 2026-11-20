-- FastQR: separar suscripciones de Mercado Pago por entorno (prueba / producción).
-- Los registros existentes fueron creados durante la etapa de pruebas con credenciales TEST.
-- Se conservan íntegramente: no se borran, cancelan ni se cambia su estado.
-- Las nuevas suscripciones heredan "production" por defecto; la Edge Function determina
-- el entorno por el prefijo oficial del access token (TEST- / APP_USR-).

begin;

alter table public.premium_subscriptions
  add column if not exists provider_environment text;

update public.premium_subscriptions
   set provider_environment = 'test'
 where provider_environment is null;

alter table public.premium_subscriptions
  alter column provider_environment set default 'production';

alter table public.premium_subscriptions
  alter column provider_environment set not null;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'premium_subscriptions_provider_environment_check'
       and conrelid = 'public.premium_subscriptions'::regclass
  ) then
    alter table public.premium_subscriptions
      add constraint premium_subscriptions_provider_environment_check
      check (provider_environment in ('test', 'production'));
  end if;
end;
$$;

create index if not exists idx_premium_subscriptions_user_environment_created
  on public.premium_subscriptions (user_id, provider_environment, created_at desc);

create index if not exists idx_premium_subscriptions_environment_active
  on public.premium_subscriptions (provider_environment, status, updated_at)
  where status in ('pending', 'authorized', 'active', 'past_due', 'paused');

comment on column public.premium_subscriptions.provider_environment is
  'Entorno de Mercado Pago al que pertenece la preapproval: test o production.';

commit;
