-- Fase 2 · Paso 3: limpieza del sistema viejo de créditos diarios (REVISAR ANTES DE APLICAR).
--
-- Verificado en producción (solo lectura):
--   * handle_new_user() es la ÚNICA función que todavía llama a grant_daily_credits_for_user().
--   * Ninguna otra función, trigger ni edge function usa grant_daily_credits(),
--     grant_daily_credits_for_user() ni consume_unified_credit() (create_dynamic_qr_with_credit y
--     create_short_link_with_credit ya validan por cupos del plan, no por créditos).
--   * El cron fastqr-grant-daily-credits ya no existe.
--
-- Qué hace: (1) el alta de usuarios deja de otorgar créditos diarios; (2) borra las tres funciones
-- muertas. El orden importa: primero se redefine handle_new_user, recién después se borra.
--
-- Qué NO hace, a propósito:
--   * No toca tablas: credit_lots (128 lotes), credit_orders, credit_refund_requests y
--     credit_transactions quedan intactas (historial de compras, reembolsos y libro inmutable).
--   * No borra expire_credit_lots() ni el cron fastqr-expire-credit-lots: hay 118 lotes en estado
--     "active" y borrar el job los dejaría activos para siempre; mantenerlo no tiene costo.
--     Se puede retirar después de decidir qué hacer con credit_lots.
--
-- ROLLBACK: volver a las definiciones de 20261124174947_initial_daily_credit_on_signup.sql
--           (handle_new_user) y 20261124171334_unified_credit_wallet.sql (las tres funciones).

-- 1. Alta de usuarios sin créditos diarios (el resto queda idéntico).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name'
  );

  return new;
end;
$function$;

-- 2. Funciones del sistema viejo de créditos (sin dependientes tras el paso 1).
drop function if exists public.grant_daily_credits_for_user(uuid, date);
drop function if exists public.grant_daily_credits(date);
drop function if exists public.consume_unified_credit(uuid, text, uuid, uuid);
