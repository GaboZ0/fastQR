-- Fase 2 · Endurecimiento de seguridad (REVISAR ANTES DE APLICAR; no está aplicada en producción).
--
-- Corrige hallazgos de la revisión de seguridad que se pueden confirmar leyendo el repo:
--   1. Borrar la cuenta falla para quien creó QR o enlaces (el trigger del libro rechazaba
--      que la anonimización pusiera resource_id / request_id en NULL).
--   2. Borrar la cuenta deja una cuenta a medias si la suscripción usó un cupón (FK sin ON DELETE).
--   3. Las funciones que otorgan Premium deben poder ejecutarse SOLO con service_role.
--   4. Un usuario autenticado no debe poder modificar su propio rol, plan, vencimientos ni cupos.
--   5. El usuario no debe ver reviewed_by (UUID del administrador) de sus solicitudes de reembolso.
--
-- Todo es idempotente. Para revertir, ver los comentarios "ROLLBACK" de cada sección.
-- No incluye (necesita cambios coordinados en las edge functions): índices únicos de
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

-- ---------------------------------------------------------------------------
-- 3. Funciones que otorgan o quitan Premium: solo service_role (las llaman las edge functions
--    con el cliente de servicio). Se aplica a todas las sobrecargas existentes.
-- ROLLBACK: grant execute on function <firma> to authenticated;  (no recomendado)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'activate_premium_from_payment',
        'activate_premium_from_subscription_payment',
        'grant_premium_days',
        'remove_premium_days'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.fn);
    execute format('grant execute on function %s to service_role', r.fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. profiles: el cliente solo actualiza full_name (src/App.jsx). Se restringe la escritura a
--    esa columna y, como segunda barrera, un trigger impide que un usuario autenticado cambie
--    rol, plan, vencimientos, suspensión o cupos aunque alguien reabra los permisos.
--    Las edge functions (service_role) y los procesos internos (sin claims) no se ven afectados.
--    No se protege "email" a propósito: un trigger de Auth que sincronice el correo podría
--    actualizarlo con el rol del usuario.
-- ROLLBACK: grant update on public.profiles to authenticated;
--           drop trigger profiles_guard_protected_columns on public.profiles;
-- ---------------------------------------------------------------------------
revoke insert, delete, truncate on public.profiles from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

create or replace function public.guard_profile_protected_columns()
returns trigger
language plpgsql
set search_path = ''
as $guard$
begin
  if auth.role() in ('authenticated', 'anon') and (
       new.role is distinct from old.role
    or new.plan is distinct from old.plan
    or new.premium_until is distinct from old.premium_until
    or new.pro_until is distinct from old.pro_until
    or new.is_suspended is distinct from old.is_suspended
    or new.extra_dynamic_slots is distinct from old.extra_dynamic_slots
    or new.extra_link_slots is distinct from old.extra_link_slots
  ) then
    raise exception 'PROTECTED_PROFILE_COLUMNS' using errcode = '42501';
  end if;
  return new;
end;
$guard$;

revoke all on function public.guard_profile_protected_columns() from public, anon, authenticated;

drop trigger if exists profiles_guard_protected_columns on public.profiles;
create trigger profiles_guard_protected_columns
  before update on public.profiles
  for each row execute function public.guard_profile_protected_columns();

-- ---------------------------------------------------------------------------
-- 5. Solicitudes de reembolso: el usuario sigue viendo el motivo, el estado y la nota del
--    equipo (la pantalla "Mis compras" la muestra), pero ya no reviewed_by ni deletion_ref.
-- ROLLBACK: grant select on public.credit_refund_requests to authenticated;
-- ---------------------------------------------------------------------------
revoke select on public.credit_refund_requests from authenticated;
grant select (id, order_id, user_id, reason, status, admin_note, created_at, reviewed_at)
  on public.credit_refund_requests to authenticated;
