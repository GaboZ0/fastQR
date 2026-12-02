-- Consultas de SOLO LECTURA para ejecutar en producción (SQL Editor de Supabase) ANTES de aplicar
-- la migración 20261202152857_hardening_seguridad_fase2.sql. No modifican nada.
-- Pegá y ejecutá un bloque por vez y guardá los resultados.
--
-- Fuera de SQL: confirmá también, desde la terminal, que NO existan secretos de prueba en producción:
--   npx supabase secrets list --project-ref iilapyilhqqlckwswrii
-- (buscar MP_TEST_ENVIRONMENT, MP_TEST_ACCESS_TOKEN, MP_TEST_WEBHOOK_SECRET: no deberían estar).

-- ===== 1. profiles: permisos, políticas y triggers (¿puede un usuario cambiarse el rol o el plan?) =====
select grantee, privilege_type, column_name
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles'
  and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE');

select grantee, privilege_type
from information_schema.table_privileges
where table_schema = 'public' and table_name = 'profiles' and grantee in ('anon', 'authenticated');

select policyname, cmd, roles, qual, with_check from pg_policies where tablename = 'profiles';

select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal;

-- ===== 2. Funciones SECURITY DEFINER ejecutables por anon / authenticated =====
-- Solo deberían dar auth_x = true: get_my_plan_usage, get_dynamic_qr_analytics, is_user_active.
select p.oid::regprocedure as fn,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_x,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_x
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
order by auth_x desc, anon_x desc, fn::text;

-- ===== 3. Tablas de pago y auditoría: RLS, políticas y permisos del cliente =====
select c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by c.relname;

select tablename, policyname, cmd, roles
from pg_policies
where tablename in ('premium_payments', 'premium_subscriptions', 'admin_audit_logs', 'premium_day_grants', 'qr_history');

select table_name, grantee, privilege_type
from information_schema.table_privileges
where table_schema = 'public' and grantee in ('anon', 'authenticated')
  and table_name in ('premium_payments', 'premium_subscriptions', 'admin_audit_logs', 'premium_day_grants');

-- ===== 4. Nombre real de la FK del cupón (la migración la busca sola, esto es para confirmar) =====
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.premium_subscriptions'::regclass and contype = 'f';

-- ===== 5. Datos que deciden los índices únicos (NO incluidos en la migración) =====
-- ¿Usuarios con más de una suscripción viva por proveedor y entorno?
select user_id, provider, provider_environment, count(*) as vivas
from public.premium_subscriptions
where status not in ('cancelled', 'expired') and user_id is not null
group by 1, 2, 3 having count(*) > 1;

-- ¿Cupones usados por más de una suscripción?
select promotion_coupon_id, count(*) as suscripciones
from public.premium_subscriptions
where promotion_coupon_id is not null
group by 1 having count(*) > 1;

select status, count(*) from public.premium_subscriptions group by 1 order by 2 desc;

-- ===== 6. Limpieza del sistema viejo de créditos (Paso 3 del plan) =====
select count(*) as lotes, min(created_at) as primero, max(created_at) as ultimo from public.credit_lots;
select credit_bucket, status, count(*) from public.credit_lots group by 1, 2 order by 3 desc;
select product_code, status, count(*) from public.credit_orders group by 1, 2 order by 3 desc;
select status, count(*) from public.credit_refund_requests group by 1;

-- Jobs programados: fastqr-grant-daily-credits debería NO estar; fastqr-expire-credit-lots probablemente sí.
select jobname, schedule, active from cron.job order by jobname;

-- Definición real del trigger de alta de usuarios (¿todavía llama a grant_daily_credits_for_user?).
select pg_get_functiondef('public.handle_new_user'::regproc);
