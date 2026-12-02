-- Fase 2 · Endurecimiento de seguridad.
--
-- Verificado contra producción (consultas de solo lectura): los permisos de profiles, las funciones
-- que otorgan Premium y las políticas de las tablas de pago ya estaban correctos, así que esta
-- migración se limita a lo que sí cambia algo:
--   1. Borrar la cuenta falla para quien creó QR o enlaces (el trigger del libro rechazaba
--      que la anonimización pusiera resource_id / request_id en NULL).
--   2. Borrar la cuenta deja una cuenta a medias si la suscripción usó un cupón (FK sin ON DELETE).
--
-- Idempotente. No incluye (necesita cambios coordinados en las edge functions): índices únicos de
-- suscripciones y cupones, reserva atómica de cupones, reversión de reembolsos/contracargos.

-- ---------------------------------------------------------------------------
-- 1. Libro de créditos: permitir anonimizar resource_id y request_id al borrar la cuenta.
--    Sigue siendo inmutable para todo lo demás: solo service_role, solo al desvincular el
--    usuario, y el resto de la fila debe quedar idéntico.
-- ROLLBACK: volver a la definición de 20261125140344_account_deletion_anonymization.sql.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_credit_transaction_mutation()
returns trigger
language plpgsql
set search_path = ''
as $ledger$
begin
  if tg_op = 'UPDATE' then
    if auth.role() = 'service_role'
       and old.user_id is not null
       and new.user_id is null
       and new.deletion_ref is not null
       and new.resource_id is null
       and new.request_id is null
       and new.metadata = '{}'::jsonb
       and (to_jsonb(new) - array['user_id','description','metadata','deletion_ref','resource_id','request_id'])
           = (to_jsonb(old) - array['user_id','description','metadata','deletion_ref','resource_id','request_id']) then
      return new;
    end if;
  end if;
  raise exception 'CREDIT_LEDGER_IS_IMMUTABLE: insert a compensating transaction instead';
end;
$ledger$;

-- ---------------------------------------------------------------------------
-- 2. Cupón de una suscripción: al borrarse el cupón (cascade de la cuenta), la suscripción
--    anonimizada conserva su registro y solo pierde el vínculo.
-- ROLLBACK: recrear la FK sin "on delete set null".
-- ---------------------------------------------------------------------------
do $$
declare
  v_attnum smallint;
  v_name text;
begin
  select a.attnum into v_attnum
  from pg_attribute a
  where a.attrelid = 'public.premium_subscriptions'::regclass and a.attname = 'promotion_coupon_id';

  select c.conname into v_name
  from pg_constraint c
  where c.conrelid = 'public.premium_subscriptions'::regclass
    and c.contype = 'f'
    and c.confrelid = 'public.user_promotion_coupons'::regclass
    and c.conkey = array[v_attnum];

  if v_name is not null then
    execute format('alter table public.premium_subscriptions drop constraint %I', v_name);
  end if;

  alter table public.premium_subscriptions
    add constraint premium_subscriptions_promotion_coupon_id_fkey
    foreign key (promotion_coupon_id) references public.user_promotion_coupons(id) on delete set null;
end;
$$;
