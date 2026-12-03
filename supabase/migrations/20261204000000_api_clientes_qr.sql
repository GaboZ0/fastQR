-- API cerrada de QR estáticos (plan 11, primer cliente: SIPROCEF).
-- Clientes, claves, cupos, uso y flujo de aprobación. Todo es de uso exclusivo del servidor:
--  * Las tablas tienen RLS activado y NINGUNA política: anon y authenticated no tocan nada.
--  * Solo la Edge Function api-v1 (service_role) llama a api_consumir_cupo, api_registrar_uso y api_estado.
--  * Las funciones api_admin_* las corre el dueño a mano desde el SQL Editor (rol postgres); nadie más puede ejecutarlas.
--  * Ninguna tabla guarda contenido de los QR (URL o imagen) ni direcciones IP: solo contadores y datos de la solicitud.
-- La migración es idempotente: se puede volver a correr sin duplicar nada.
-- ANTES DE APLICAR en producción (admin_audit_logs se creó a mano y no está en el repo), verificar que no tiene
-- un check sobre action ni columnas obligatorias que rompan las inserciones de api_admin_*:
--   select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.admin_audit_logs'::regclass;
--   select column_name, is_nullable from information_schema.columns where table_name = 'admin_audit_logs';
-- Acciones que se escriben: api_solicitud_<estado>, api_clave_creada, api_clave_revocada.

-- gen_random_bytes vive en pgcrypto (esquema extensions en Supabase).
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------------------------

-- Cliente aprobado de la API. Los límites se miden en PEDIDOS (un pedido es un QR o un lote de hasta 50).
create table if not exists public.api_clients (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 200),
  contacto text check (contacto is null or char_length(contacto) <= 320),
  estado text not null default 'activo' check (estado in ('activo', 'suspendido')),
  limite_minuto integer not null default 60 check (limite_minuto > 0),
  limite_dia integer not null default 9000 check (limite_dia > 0),
  limite_mes integer not null default 300000 check (limite_mes > 0),
  formatos_permitidos text[] not null default array['svg', 'png', 'pdf']::text[]
    check (cardinality(formatos_permitidos) > 0 and formatos_permitidos <@ array['svg', 'png', 'pdf']::text[]),
  lote_permitido boolean not null default false,
  plan text not null default 'gratuito' check (plan in ('gratuito', 'pago')),
  creado_en timestamptz not null default now()
);

-- Clave de acceso. Solo se guarda el prefijo (visible) y el hash SHA-256 de la clave completa; la clave en claro
-- se muestra una sola vez al crearla. Formato: fqr_live_<prefijo de 8 caracteres>_<32 bytes en base64url>.
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.api_clients(id),
  prefijo text not null unique check (prefijo ~ '^[a-z0-9]{8}$'),
  hash bytea not null check (octet_length(hash) = 32),
  etiqueta text check (etiqueta is null or char_length(etiqueta) <= 100),
  creada_en timestamptz not null default now(),
  revocada_en timestamptz,
  ultimo_uso_dia date
);
create index if not exists api_keys_client_idx on public.api_keys (client_id);

-- Uso diario agregado. key_id es nulo para los pedidos rechazados con 401 (clave desconocida).
-- Solo contadores: nunca URL, imagen ni IP.
create table if not exists public.api_usage_daily (
  id bigint generated always as identity primary key,
  key_id uuid references public.api_keys(id),
  dia date not null,
  formato text not null default 'ninguno' check (formato in ('svg', 'png', 'pdf', 'ninguno')),
  resultado text not null check (resultado ~ '^[a-z0-9_]{1,32}$'),
  pedidos integer not null default 0 check (pedidos >= 0),
  unidades integer not null default 0 check (unidades >= 0)
);
-- Un solo renglón por (clave, día, formato, resultado); el índice trata key_id nulo como un valor más.
create unique index if not exists api_usage_daily_uidx on public.api_usage_daily
  (coalesce(key_id, '00000000-0000-0000-0000-000000000000'::uuid), dia, formato, resultado);
create index if not exists api_usage_daily_dia_idx on public.api_usage_daily (dia);
create index if not exists api_usage_daily_key_dia_idx on public.api_usage_daily (key_id, dia);

-- Contadores de las ventanas de cupo. ventana es el inicio (UTC) del minuto, del día o del mes.
create table if not exists public.api_rate_counters (
  key_id uuid not null references public.api_keys(id) on delete cascade,
  ventana timestamptz not null,
  alcance text not null check (alcance in ('min', 'dia', 'mes')),
  usado integer not null default 0 check (usado >= 0),
  constraint api_rate_counters_pkey primary key (key_id, alcance, ventana)
);
create index if not exists api_rate_counters_ventana_idx on public.api_rate_counters (ventana);

-- Solicitud de acceso. Contiene datos personales del solicitante: sin políticas, nunca a logs ni a Sentry.
create table if not exists public.api_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  organizacion text not null check (char_length(btrim(organizacion)) between 1 and 200),
  cuit text check (cuit is null or char_length(cuit) <= 20),
  contacto_nombre text not null check (char_length(btrim(contacto_nombre)) between 1 and 200),
  contacto_email text not null check (char_length(contacto_email) between 3 and 320),
  contacto_telefono text check (contacto_telefono is null or char_length(contacto_telefono) <= 50),
  uso_previsto text check (uso_previsto is null or char_length(uso_previsto) <= 2000),
  volumen_dia integer check (volumen_dia is null or volumen_dia >= 0),
  volumen_mes integer check (volumen_mes is null or volumen_mes >= 0),
  servidor_origen text check (servidor_origen is null or char_length(servidor_origen) <= 300),
  formatos_pedidos text[] not null default array['svg', 'png', 'pdf']::text[]
    check (cardinality(formatos_pedidos) > 0 and formatos_pedidos <@ array['svg', 'png', 'pdf']::text[]),
  necesita_lote boolean not null default false,
  acepto_condiciones_version text,
  acepto_en timestamptz,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aprobada', 'rechazada', 'suspendida', 'revocada')),
  motivo_decision text check (motivo_decision is null or char_length(motivo_decision) <= 2000),
  decidido_por text,
  decidido_en timestamptz,
  client_id uuid references public.api_clients(id),
  creada_en timestamptz not null default now()
);
create index if not exists api_access_requests_estado_idx on public.api_access_requests (estado);
create index if not exists api_access_requests_user_idx on public.api_access_requests (user_id) where user_id is not null;
-- Una solicitud da lugar a lo sumo a un cliente, y un cliente nace de una sola solicitud.
create unique index if not exists api_access_requests_client_uidx on public.api_access_requests (client_id)
  where client_id is not null;

-- Historial de cambios de estado: inmutable (sin UPDATE ni DELETE, ni siquiera para el dueño: ver trigger más abajo).
create table if not exists public.api_request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.api_access_requests(id),
  de text,
  a text not null,
  actor text not null,
  motivo text,
  en timestamptz not null default now()
);
create index if not exists api_request_events_request_idx on public.api_request_events (request_id, en);

-- ---------------------------------------------------------------------------------------------
-- Permisos y RLS: sin políticas, solo service_role
-- ---------------------------------------------------------------------------------------------
alter table public.api_clients enable row level security;
alter table public.api_keys enable row level security;
alter table public.api_usage_daily enable row level security;
alter table public.api_rate_counters enable row level security;
alter table public.api_access_requests enable row level security;
alter table public.api_request_events enable row level security;

revoke all on public.api_clients, public.api_keys, public.api_usage_daily, public.api_rate_counters,
  public.api_access_requests, public.api_request_events from anon, authenticated;
-- Mínimo privilegio: la Edge Function solo lee claves y clientes; los contadores y el uso se escriben
-- únicamente a través de las funciones security definer de más abajo.
revoke all on public.api_clients, public.api_keys, public.api_usage_daily, public.api_rate_counters,
  public.api_access_requests from service_role;
grant select on public.api_clients, public.api_keys to service_role;
-- El historial solo se agrega y se lee, tampoco desde service_role.
revoke all on public.api_request_events from service_role;
grant select, insert on public.api_request_events to service_role;

-- ---------------------------------------------------------------------------------------------
-- Historial inmutable
-- ---------------------------------------------------------------------------------------------
create or replace function public.api_eventos_inmutables() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'API_EVENTOS_INMUTABLES: el historial de solicitudes no se modifica ni se borra'
    using errcode = 'P0001';
end $$;
revoke execute on function public.api_eventos_inmutables() from public, anon, authenticated, service_role;

drop trigger if exists api_request_events_inmutable on public.api_request_events;
create trigger api_request_events_inmutable before update or delete on public.api_request_events
  for each row execute function public.api_eventos_inmutables();
drop trigger if exists api_request_events_sin_truncate on public.api_request_events;
create trigger api_request_events_sin_truncate before truncate on public.api_request_events
  for each statement execute function public.api_eventos_inmutables();

-- ---------------------------------------------------------------------------------------------
-- Máquina de estados de la solicitud
--   pendiente -> aprobada | rechazada ; aprobada <-> suspendida ; aprobada | suspendida -> revocada
--   rechazada y revocada son finales. Se valida en un trigger para que ni un UPDATE manual la saltee.
-- ---------------------------------------------------------------------------------------------
create or replace function public.api_validar_transicion_solicitud() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'pendiente' then
      raise exception 'TRANSICION_INVALIDA: una solicitud nueva debe nacer pendiente' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.estado is distinct from old.estado
     and not ((old.estado, new.estado) in (
       ('pendiente', 'aprobada'), ('pendiente', 'rechazada'),
       ('aprobada', 'suspendida'), ('suspendida', 'aprobada'),
       ('aprobada', 'revocada'), ('suspendida', 'revocada'))) then
    raise exception 'TRANSICION_INVALIDA: % -> %', old.estado, new.estado using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.api_validar_transicion_solicitud() from public, anon, authenticated, service_role;

drop trigger if exists api_access_requests_transicion on public.api_access_requests;
create trigger api_access_requests_transicion before insert or update on public.api_access_requests
  for each row execute function public.api_validar_transicion_solicitud();

-- Aplica una transición: valida (vía trigger), registra el evento y la auditoría, y suspende el cliente o
-- revoca sus claves, todo en la misma transacción. Función interna: la usan las api_admin_*.
create or replace function public.api_transicionar_solicitud(p_request_id uuid, p_a text, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_req public.api_access_requests%rowtype;
  v_actor text := session_user;
begin
  select * into v_req from public.api_access_requests where id = p_request_id for update;
  if not found then
    raise exception 'SOLICITUD_NO_ENCONTRADA' using errcode = 'P0002';
  end if;
  -- Todo cambio de estado, salvo la primera aprobación, necesita un motivo escrito.
  if v_req.estado = p_a then
    raise exception 'TRANSICION_INVALIDA: % -> %', v_req.estado, p_a using errcode = 'P0001';
  end if;
  if not (v_req.estado = 'pendiente' and p_a = 'aprobada') and char_length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'MOTIVO_REQUERIDO' using errcode = 'P0001';
  end if;

  update public.api_access_requests
     set estado = p_a, motivo_decision = nullif(btrim(p_motivo), ''), decidido_por = v_actor, decidido_en = now()
   where id = p_request_id;  -- el trigger rechaza las transiciones inválidas

  insert into public.api_request_events (request_id, de, a, actor, motivo)
  values (p_request_id, v_req.estado, p_a, v_actor, nullif(btrim(p_motivo), ''));

  -- Auditoría común del proyecto. Sin datos personales en details.
  insert into public.admin_audit_logs (actor_user_id, target_user_id, action, details)
  values (null, null, 'api_solicitud_' || p_a, jsonb_build_object(
    'request_id', p_request_id, 'client_id', v_req.client_id, 'de', v_req.estado, 'a', p_a,
    'motivo', nullif(btrim(p_motivo), ''), 'actor', v_actor));

  if v_req.client_id is not null then
    if p_a = 'suspendida' then
      update public.api_clients set estado = 'suspendido' where id = v_req.client_id;
    elsif p_a = 'aprobada' then  -- reactivación
      update public.api_clients set estado = 'activo' where id = v_req.client_id;
    elsif p_a = 'revocada' then
      update public.api_clients set estado = 'suspendido' where id = v_req.client_id;
      update public.api_keys set revocada_en = now() where client_id = v_req.client_id and revocada_en is null;
    end if;
  end if;
end $$;
revoke execute on function public.api_transicionar_solicitud(uuid, text, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Funciones para la Edge Function api-v1 (solo service_role)
-- ---------------------------------------------------------------------------------------------

-- Latido para /estado: confirma que la base responde.
create or replace function public.api_estado() returns integer
language sql stable security definer set search_path = '' as $$ select 1 $$;

-- OJO: el campo alcance de la salida mezcla alcances ('min','dia','mes') y motivos ('clave','lote_excede').
-- Consume cupo de forma atómica en las tres ventanas (minuto, día y mes, en UTC) con los límites del cliente.
-- Si alguna ventana se pasa NO consume nada y devuelve permitido = false con el tiempo de espera más largo
-- entre las ventanas excedidas. Un candado por clave serializa los pedidos concurrentes de la misma clave.
create or replace function public.api_consumir_cupo(p_key_id uuid, p_pedidos integer default 1)
returns table (permitido boolean, retry_after integer, alcance text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_lim_min integer; v_lim_dia integer; v_lim_mes integer;
  v_ahora timestamp := clock_timestamp() at time zone 'UTC';
  v_ini_min timestamp := date_trunc('minute', v_ahora);
  v_ini_dia timestamp := date_trunc('day', v_ahora);
  v_ini_mes timestamp := date_trunc('month', v_ahora);
  v_u_min integer; v_u_dia integer; v_u_mes integer;
  v_espera integer; v_mejor_espera integer := 0; v_mejor_alcance text;
begin
  if p_key_id is null or p_pedidos is null or p_pedidos < 1 or p_pedidos > 1000 then
    raise exception 'PARAMETROS_INVALIDOS' using errcode = 'P0001';
  end if;

  select c.limite_minuto, c.limite_dia, c.limite_mes into v_lim_min, v_lim_dia, v_lim_mes
    from public.api_keys k join public.api_clients c on c.id = k.client_id
   where k.id = p_key_id and k.revocada_en is null and c.estado = 'activo';
  if not found then
    return query select false, 0, 'clave'::text;  -- clave inexistente, revocada o cliente suspendido
    return;
  end if;

  -- Un pedido más grande que el límite nunca podría pasar: no tiene sentido reintentar (la función responde 422).
  if p_pedidos > v_lim_min or p_pedidos > v_lim_dia or p_pedidos > v_lim_mes then
    return query select false, 0, 'lote_excede'::text;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('api_cupo:' || p_key_id::text, 0));

  select coalesce(max(c.usado) filter (where c.alcance = 'min'), 0),
         coalesce(max(c.usado) filter (where c.alcance = 'dia'), 0),
         coalesce(max(c.usado) filter (where c.alcance = 'mes'), 0)
    into v_u_min, v_u_dia, v_u_mes
    from public.api_rate_counters c
   where c.key_id = p_key_id
     and ((c.alcance = 'min' and c.ventana = v_ini_min at time zone 'UTC')
       or (c.alcance = 'dia' and c.ventana = v_ini_dia at time zone 'UTC')
       or (c.alcance = 'mes' and c.ventana = v_ini_mes at time zone 'UTC'));

  if v_u_min + p_pedidos > v_lim_min then
    v_espera := greatest(1, ceil(extract(epoch from (v_ini_min + interval '1 minute' - v_ahora)))::integer);
    if v_espera > v_mejor_espera then v_mejor_espera := v_espera; v_mejor_alcance := 'min'; end if;
  end if;
  if v_u_dia + p_pedidos > v_lim_dia then
    v_espera := greatest(1, ceil(extract(epoch from (v_ini_dia + interval '1 day' - v_ahora)))::integer);
    if v_espera > v_mejor_espera then v_mejor_espera := v_espera; v_mejor_alcance := 'dia'; end if;
  end if;
  if v_u_mes + p_pedidos > v_lim_mes then
    v_espera := greatest(1, ceil(extract(epoch from (v_ini_mes + interval '1 month' - v_ahora)))::integer);
    if v_espera > v_mejor_espera then v_mejor_espera := v_espera; v_mejor_alcance := 'mes'; end if;
  end if;

  if v_mejor_alcance is not null then
    return query select false, v_mejor_espera, v_mejor_alcance;
    return;
  end if;

  insert into public.api_rate_counters as rc (key_id, ventana, alcance, usado)
  values (p_key_id, v_ini_min at time zone 'UTC', 'min', p_pedidos),
         (p_key_id, v_ini_dia at time zone 'UTC', 'dia', p_pedidos),
         (p_key_id, v_ini_mes at time zone 'UTC', 'mes', p_pedidos)
  on conflict on constraint api_rate_counters_pkey do update set usado = rc.usado + excluded.usado;

  update public.api_keys set ultimo_uso_dia = v_ahora::date
   where id = p_key_id and ultimo_uso_dia is distinct from v_ahora::date;

  -- Limpieza oportunista (≈1 % de los pedidos): ventanas que ya no pueden volver a usarse.
  if random() < 0.01 then
    delete from public.api_rate_counters c
     where (c.alcance = 'min' and c.ventana < v_ini_min at time zone 'UTC' - interval '2 hours')
        or (c.alcance = 'dia' and c.ventana < v_ini_dia at time zone 'UTC' - interval '3 days')
        or (c.alcance = 'mes' and c.ventana < v_ini_mes at time zone 'UTC' - interval '65 days');
  end if;

  return query select true, 0, null::text;
end $$;

-- Suma un pedido al uso diario. Solo contadores: no recibe ni guarda URL, imagen ni IP.
-- p_key_id nulo = pedido sin clave válida (401). Un formato desconocido se anota como 'ninguno'.
create or replace function public.api_registrar_uso(p_key_id uuid, p_formato text, p_resultado text, p_unidades integer default 1)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_formato text := case when p_formato in ('svg', 'png', 'pdf') then p_formato else 'ninguno' end;
  -- Cardinalidad cerrada: lo que no tenga forma de código corto se anota como 'otro'.
  v_resultado text := case when p_resultado ~ '^[a-z0-9_]{1,32}$' then p_resultado else 'otro' end;
  v_unidades integer := greatest(coalesce(p_unidades, 0), 0);
begin
  insert into public.api_usage_daily as u (key_id, dia, formato, resultado, pedidos, unidades)
  values (p_key_id, (clock_timestamp() at time zone 'UTC')::date, v_formato, v_resultado, 1, v_unidades)
  on conflict (coalesce(key_id, '00000000-0000-0000-0000-000000000000'::uuid), dia, formato, resultado)
  do update set pedidos = u.pedidos + 1, unidades = u.unidades + excluded.unidades;
end $$;

revoke execute on function public.api_estado() from public, anon, authenticated;
revoke execute on function public.api_consumir_cupo(uuid, integer) from public, anon, authenticated;
revoke execute on function public.api_registrar_uso(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.api_estado() to service_role;
grant execute on function public.api_consumir_cupo(uuid, integer) to service_role;
grant execute on function public.api_registrar_uso(uuid, text, text, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Funciones de administración (las corre el dueño desde el SQL Editor; nadie más puede ejecutarlas)
-- ---------------------------------------------------------------------------------------------

-- Registra la solicitud (pendiente) y su primer evento. Devuelve el id de la solicitud.
create or replace function public.api_admin_registrar_solicitud(
  p_organizacion text, p_contacto_nombre text, p_contacto_email text,
  p_cuit text default null, p_contacto_telefono text default null, p_uso_previsto text default null,
  p_volumen_dia integer default null, p_volumen_mes integer default null, p_servidor_origen text default null,
  p_formatos_pedidos text[] default array['svg', 'png', 'pdf']::text[], p_necesita_lote boolean default false,
  p_acepto_condiciones_version text default null, p_acepto_en timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.api_access_requests (organizacion, cuit, contacto_nombre, contacto_email, contacto_telefono,
    uso_previsto, volumen_dia, volumen_mes, servidor_origen, formatos_pedidos, necesita_lote,
    acepto_condiciones_version, acepto_en)
  values (p_organizacion, p_cuit, p_contacto_nombre, p_contacto_email, p_contacto_telefono,
    p_uso_previsto, p_volumen_dia, p_volumen_mes, p_servidor_origen, p_formatos_pedidos, p_necesita_lote,
    p_acepto_condiciones_version, p_acepto_en)
  returning id into v_id;

  insert into public.api_request_events (request_id, de, a, actor, motivo)
  values (v_id, null, 'pendiente', session_user, 'Solicitud registrada');
  insert into public.admin_audit_logs (actor_user_id, target_user_id, action, details)
  values (null, null, 'api_solicitud_registrada',
    jsonb_build_object('request_id', v_id, 'actor', session_user));
  return v_id;
end $$;

-- Decide una solicitud pendiente: 'aprobada' (crea el cliente con los límites; NO emite clave) o 'rechazada'.
-- p_limites admite: limite_minuto, limite_dia, limite_mes, formatos_permitidos (array), lote_permitido, plan.
-- Lo que falte toma los valores por defecto (60 / 9000 / 300000 pedidos) o lo pedido en la solicitud.
-- Devuelve el id del cliente (nulo si se rechaza).
create or replace function public.api_admin_decidir(
  p_request_id uuid, p_estado text, p_motivo text default null, p_limites jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_req public.api_access_requests%rowtype;
  v_lim jsonb := coalesce(p_limites, '{}'::jsonb);
  v_client_id uuid;
  v_formatos text[];
begin
  if p_estado not in ('aprobada', 'rechazada') then
    raise exception 'ESTADO_INVALIDO: solo se decide aprobada o rechazada' using errcode = 'P0001';
  end if;
  select * into v_req from public.api_access_requests where id = p_request_id for update;
  if not found then
    raise exception 'SOLICITUD_NO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if v_req.estado <> 'pendiente' then
    raise exception 'TRANSICION_INVALIDA: % -> %', v_req.estado, p_estado using errcode = 'P0001';
  end if;

  if p_estado = 'aprobada' then
    if v_lim ? 'formatos_permitidos' then
      select array_agg(f) into v_formatos from jsonb_array_elements_text(v_lim -> 'formatos_permitidos') f;
    end if;
    insert into public.api_clients (nombre, contacto, limite_minuto, limite_dia, limite_mes,
      formatos_permitidos, lote_permitido, plan)
    values (v_req.organizacion, v_req.contacto_email,
      coalesce((v_lim ->> 'limite_minuto')::integer, 60),
      coalesce((v_lim ->> 'limite_dia')::integer, 9000),
      coalesce((v_lim ->> 'limite_mes')::integer, 300000),
      coalesce(v_formatos, v_req.formatos_pedidos),
      coalesce((v_lim ->> 'lote_permitido')::boolean, v_req.necesita_lote),
      coalesce(v_lim ->> 'plan', 'gratuito'))
    returning id into v_client_id;
    update public.api_access_requests set client_id = v_client_id where id = p_request_id;
  end if;

  perform public.api_transicionar_solicitud(p_request_id, p_estado, p_motivo);
  return v_client_id;
end $$;

-- Emite una clave nueva (también sirve para rotar: pueden convivir varias). Solo si la solicitud está
-- aprobada y el cliente activo. Devuelve la clave completa UNA sola vez; en la base queda solo el hash.
-- El hash es el SHA-256 de la clave completa (texto UTF-8 «fqr_live_<prefijo>_<secreto>»).
create or replace function public.api_admin_crear_clave(p_client_id uuid, p_etiqueta text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_activo boolean;
  v_aprobada boolean;
  v_prefijo text;
  v_secreto text;
  v_clave text;
  v_key_id uuid;
  v_intentos integer := 0;
begin
  select (c.estado = 'activo') into v_activo from public.api_clients c where c.id = p_client_id for update;
  if v_activo is null then
    raise exception 'CLIENTE_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  select exists (select 1 from public.api_access_requests r
                  where r.client_id = p_client_id and r.estado = 'aprobada') into v_aprobada;
  if not v_activo or not v_aprobada then
    raise exception 'CLIENTE_NO_APTO: la solicitud debe estar aprobada y el cliente activo' using errcode = 'P0001';
  end if;

  loop
    v_prefijo := substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8);
    exit when not exists (select 1 from public.api_keys where prefijo = v_prefijo);
    v_intentos := v_intentos + 1;
    if v_intentos > 10 then
      raise exception 'PREFIJO_NO_DISPONIBLE' using errcode = 'P0001';
    end if;
  end loop;
  -- 32 bytes aleatorios en base64url sin relleno (43 caracteres).
  v_secreto := replace(replace(replace(replace(encode(extensions.gen_random_bytes(32), 'base64'),
    '+', '-'), '/', '_'), '=', ''), E'\n', '');
  v_clave := 'fqr_live_' || v_prefijo || '_' || v_secreto;

  insert into public.api_keys (client_id, prefijo, hash, etiqueta)
  values (p_client_id, v_prefijo, sha256(convert_to(v_clave, 'UTF8')), nullif(btrim(p_etiqueta), ''))
  returning id into v_key_id;

  insert into public.admin_audit_logs (actor_user_id, target_user_id, action, details)
  values (null, null, 'api_clave_creada', jsonb_build_object(
    'client_id', p_client_id, 'key_id', v_key_id, 'prefijo', v_prefijo, 'actor', session_user));
  return v_clave;
end $$;

-- Revoca una clave por su prefijo (los pedidos con esa clave pasan a dar 401 de inmediato).
create or replace function public.api_admin_revocar_clave(p_prefijo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_key public.api_keys%rowtype;
begin
  select * into v_key from public.api_keys where prefijo = p_prefijo for update;
  if not found then
    raise exception 'CLAVE_NO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if v_key.revocada_en is not null then
    raise exception 'CLAVE_YA_REVOCADA' using errcode = 'P0001';
  end if;
  update public.api_keys set revocada_en = now() where id = v_key.id;
  insert into public.admin_audit_logs (actor_user_id, target_user_id, action, details)
  values (null, null, 'api_clave_revocada', jsonb_build_object(
    'client_id', v_key.client_id, 'key_id', v_key.id, 'prefijo', p_prefijo, 'actor', session_user));
end $$;

-- Cambio de estado por cliente: arma la transición sobre la solicitud que dio origen al cliente.
create or replace function public.api_admin_cambiar_estado_cliente(p_client_id uuid, p_a text, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_request_id uuid;
begin
  select id into v_request_id from public.api_access_requests where client_id = p_client_id;
  if v_request_id is null then
    raise exception 'CLIENTE_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  perform public.api_transicionar_solicitud(v_request_id, p_a, p_motivo);
end $$;

-- Suspende al cliente (aprobada -> suspendida): sus claves siguen existiendo pero dejan de funcionar.
create or replace function public.api_admin_suspender(p_client_id uuid, p_motivo text)
returns void language sql security definer set search_path = '' as $$
  select public.api_admin_cambiar_estado_cliente(p_client_id, 'suspendida', p_motivo);
$$;

-- Reactiva a un cliente suspendido (suspendida -> aprobada).
create or replace function public.api_admin_reactivar(p_client_id uuid, p_motivo text)
returns void language sql security definer set search_path = '' as $$
  select public.api_admin_cambiar_estado_cliente(p_client_id, 'aprobada', p_motivo);
$$;

-- Revoca el acceso para siempre (aprobada | suspendida -> revocada): suspende al cliente y revoca todas sus claves.
create or replace function public.api_admin_revocar(p_client_id uuid, p_motivo text)
returns void language sql security definer set search_path = '' as $$
  select public.api_admin_cambiar_estado_cliente(p_client_id, 'revocada', p_motivo);
$$;

-- Uso diario de un cliente entre dos fechas (por defecto, los últimos 30 días), por clave, formato y resultado.
create or replace function public.api_admin_uso(p_client_id uuid, p_desde date default null, p_hasta date default null)
returns table (dia date, prefijo text, formato text, resultado text, pedidos integer, unidades integer)
language sql stable security definer set search_path = '' as $$
  select u.dia, k.prefijo, u.formato, u.resultado, u.pedidos, u.unidades
    from public.api_usage_daily u
    join public.api_keys k on k.id = u.key_id
   where k.client_id = p_client_id
     and u.dia between coalesce(p_desde, ((clock_timestamp() at time zone 'UTC')::date - 30))
                   and coalesce(p_hasta, (clock_timestamp() at time zone 'UTC')::date)
   order by u.dia desc, k.prefijo, u.formato, u.resultado;
$$;

-- Nadie, ni siquiera service_role, ejecuta las funciones de administración: solo el dueño (postgres) en el SQL Editor.
revoke execute on function public.api_admin_registrar_solicitud(text, text, text, text, text, text, integer, integer, text, text[], boolean, text, timestamptz)
  from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_decidir(uuid, text, text, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_crear_clave(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_revocar_clave(text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_cambiar_estado_cliente(uuid, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_suspender(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_reactivar(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_revocar(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.api_admin_uso(uuid, date, date) from public, anon, authenticated, service_role;
