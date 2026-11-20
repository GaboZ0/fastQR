-- FastQR: permite al CEO descontar días Premium de una cuenta.
-- Ejecutar una sola vez en Supabase SQL Editor, en el proyecto iilapyilhqqlckwswrii.
-- La operación es atómica y solo puede invocarse desde el backend service_role.

create or replace function public.remove_premium_days(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_days integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_role text;
  v_target_role text;
  v_plan text;
  v_previous_until timestamptz;
  v_new_until timestamptz;
  v_new_plan text;
begin
  if p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'La cantidad de días debe estar entre 1 y 3650.';
  end if;

  select role into v_actor_role
  from public.profiles
  where id = p_actor_user_id;

  if v_actor_role is distinct from 'ceo' then
    raise exception 'Solo el CEO puede quitar días Premium.';
  end if;

  select role, plan, premium_until
    into v_target_role, v_plan, v_previous_until
  from public.profiles
  where id = p_target_user_id
  for update;

  if not found then
    raise exception 'No se encontró la cuenta seleccionada.';
  end if;
  if v_target_role = 'ceo' then
    raise exception 'La cuenta CEO está protegida.';
  end if;
  if v_plan <> 'premium' or v_previous_until is null or v_previous_until <= now() then
    raise exception 'La cuenta no tiene Premium vigente para descontar.';
  end if;

  v_new_until := greatest(now(), v_previous_until - make_interval(days => p_days));
  v_new_plan := case when v_new_until > now() then 'premium' else 'standard' end;

  update public.profiles
     set premium_until = v_new_until,
         plan = v_new_plan
   where id = p_target_user_id;

  return jsonb_build_object(
    'previous_premium_until', v_previous_until,
    'premium_until', v_new_until,
    'plan', v_new_plan,
    'days_removed', p_days
  );
end;
$$;

revoke all on function public.remove_premium_days(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.remove_premium_days(uuid, uuid, integer) to service_role;
