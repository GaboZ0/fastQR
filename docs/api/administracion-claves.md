# Administración de clientes y claves de la API

La API de QR estáticos es **cerrada**: nadie obtiene una clave sin que el dueño de fastqr la apruebe. En la versión mínima (plan 11) todo se hace con funciones SQL desde el **SQL Editor de Supabase**, que corre como el rol `postgres`. Las funciones `api_admin_*` no son ejecutables por `anon`, `authenticated` ni `service_role`: solo se pueden usar desde ahí.

Reglas que no se negocian:

- La clave completa se muestra **una sola vez**, al crearla. En la base solo queda su hash SHA-256 y el prefijo.
- La clave se entrega por un **canal seguro acordado con el cliente**, nunca por el correo de aviso ni por un canal donde quede guardada en claro.
- Las tablas no guardan URL, imagen ni IP: solo contadores y los datos de la solicitud (que son datos personales: no los copies a chats, logs ni Sentry).
- Todo cambio de estado queda en `api_request_events` (historial inmutable) y en `admin_audit_logs`.

## Estados de la solicitud

```
pendiente -> aprobada | rechazada
aprobada  <-> suspendida
aprobada | suspendida -> revocada
rechazada y revocada son finales
```

Suspender hace que el cliente deje de poder usar la API (las claves siguen existiendo). Revocar suspende al cliente y **revoca todas sus claves** en la misma transacción; no tiene vuelta atrás. Todo cambio, salvo la primera aprobación, exige un motivo escrito.

## 1. Registrar la solicitud (ejemplo: SIPROCEF)

Cuando llega el pedido por correo, registralo. Devuelve el `id` de la solicitud:

```sql
select public.api_admin_registrar_solicitud(
  p_organizacion => 'SIPROCEF',
  p_contacto_nombre => 'Nombre y apellido de la persona de contacto',
  p_contacto_email => 'contacto@organismo.gob.ar',
  p_cuit => '30-00000000-0',
  p_contacto_telefono => '+54 11 0000-0000',
  p_uso_previsto => 'QR estáticos con la URL de cada analítico de la remesa',
  p_volumen_dia => 9000,
  p_volumen_mes => 200000,
  p_servidor_origen => 'api.siprocef.ejemplo.gob.ar',
  p_formatos_pedidos => array['svg','png','pdf'],
  p_necesita_lote => true,
  p_acepto_condiciones_version => '2026-12-v1',   -- versión de las condiciones aceptadas
  p_acepto_en => '2026-12-04 10:00-03'
);
```

Anotá el `id` devuelto (es el `request_id`). Para listar las pendientes:

```sql
select id, organizacion, estado, creada_en from public.api_access_requests where estado = 'pendiente' order by creada_en;
```

## 2. Decidir: aprobar o rechazar

Aprobar con los **límites por defecto** (60 pedidos por minuto, 9.000 por día, 300.000 por mes; un pedido es un QR o un lote de hasta 50). Crea el cliente pero **no emite ninguna clave**; devuelve el `client_id`:

```sql
select public.api_admin_decidir('<request_id>', 'aprobada', 'Aprobado por el dueño tras confirmar las condiciones con el organismo');
```

Con límites propios (lo que no se indica toma el valor por defecto o lo pedido en la solicitud). Claves admitidas: `limite_minuto`, `limite_dia`, `limite_mes`, `formatos_permitidos`, `lote_permitido`, `plan` (`gratuito` o `pago`):

```sql
select public.api_admin_decidir('<request_id>', 'aprobada', 'Aprobado con tope menor',
  '{"limite_dia": 3000, "lote_permitido": true, "formatos_permitidos": ["svg","pdf"]}'::jsonb);
```

Rechazar (el motivo es obligatorio):

```sql
select public.api_admin_decidir('<request_id>', 'rechazada', 'No corresponde al uso permitido');
```

Para recuperar el `client_id` más tarde:

```sql
select client_id, estado from public.api_access_requests where id = '<request_id>';
```

## 3. Crear la clave

Solo funciona si la solicitud está `aprobada` y el cliente `activo`. Devuelve la clave completa **una única vez**: copiala en el momento al canal seguro y cerrá la pestaña de resultados.

```sql
select public.api_admin_crear_clave('<client_id>', 'producción');
-- fqr_live_<prefijo de 8 caracteres>_<32 bytes en base64url>
```

El hash guardado es el SHA-256 del texto completo de la clave (UTF-8). El prefijo identifica la clave en el resto de las funciones y en el uso diario. Si se pierde, no se puede recuperar: se revoca y se crea otra.

## 4. Entregar la clave

1. Acordá de antemano el canal seguro con el organismo (por ejemplo, gestor de secretos compartido o entrega en mano con confirmación).
2. Mandá la clave por ese canal. En el correo de aviso, si hay uno, solo se informa que la clave fue emitida y el **prefijo**, nunca la clave.
3. Pedí confirmación de recepción y que la guarden como secreto del servidor (variable de entorno o gestor de secretos), nunca en el código ni en el navegador.

## 4 bis. Antes de entregar la clave

Checklist previo a la primera entrega (el dueño lo hace a mano; nada de esto lo crea el código):

1. **Rate limit en Vercel.** Crear en Vercel Firewall (Project > Firewall > Custom Rules) una regla de rate limit para `/api/v1/*`, por ejemplo **30 pedidos por minuto por IP, sin importar la clave**, con acción *Deny* (429). La API limita por clave, pero un 401 o un 404 no pasa por ese cupo: sin esta regla alguien sin clave puede generar invocaciones de la función sin tope.
2. **Logs sin la clave.** Hacer un pedido de prueba con una clave de prueba y buscar en los logs de la función y de la API de Supabase (Dashboard > Logs) que **no aparezca la cabecera `Authorization`** ni la clave. Si aparece, no entregar la clave hasta resolverlo.
3. **Ruta con path traversal.** Probar `curl -i "https://www.fastqr.com.ar/api/v1/%2e%2e%2f"` (y variantes como `/api/v1/..%2f`) y confirmar que Vercel responde un error o 404 sin exponer otra función ni el SPA con datos; no debe llegar a una ruta distinta de `/api/v1/*`.
4. **Invocaciones.** `GET /api/v1/estado` y `GET /api/v1/openapi.json` **no consumen cupo pero sí cuentan como invocaciones** de la Edge Function y de Vercel (`/openapi.json` es cacheable una hora; `/estado` cachea 15 s la consulta a la base). Tenerlo en cuenta en la regla de rate limit y en el monitoreo del consumo.

## 5. Rotar una clave (dos claves conviviendo)

1. Creá la clave nueva: `select public.api_admin_crear_clave('<client_id>', 'producción 2027');`
2. Entregala por el canal seguro y esperá a que el cliente confirme que ya usa la nueva. Mientras tanto ambas funcionan.
3. Revocá la vieja por su prefijo (los pedidos con esa clave dan 401 de inmediato):

```sql
select public.api_admin_revocar_clave('<prefijo_de_la_clave_vieja>');
```

Para ver las claves de un cliente y confirmar que la vieja ya no se usa (`ultimo_uso_dia` es el último día en que se aceptó un pedido):

```sql
select prefijo, etiqueta, creada_en, revocada_en, ultimo_uso_dia from public.api_keys where client_id = '<client_id>' order by creada_en;
```

## 6. Suspender, reactivar y revocar

```sql
-- Suspensión temporal (por ejemplo, ante un abuso o un pedido del organismo). Las claves siguen existiendo.
select public.api_admin_suspender('<client_id>', 'Pico de pedidos anómalo, se investiga');

-- Levantar la suspensión
select public.api_admin_reactivar('<client_id>', 'Causa resuelta');

-- Baja definitiva: suspende al cliente y revoca todas sus claves. No se puede deshacer.
select public.api_admin_revocar('<client_id>', 'El organismo dejó de usar la API');
```

Si hay que cortar solo una clave comprometida, usá `api_admin_revocar_clave` (sección 5).

Una transición inválida (por ejemplo, reactivar un cliente revocado) falla con `TRANSICION_INVALIDA`.

## 7. Ver el uso

Uso diario de los últimos 30 días por clave, formato y resultado (`pedidos` cuenta pedidos, `unidades` cuenta QR generados):

```sql
select * from public.api_admin_uso('<client_id>');
select * from public.api_admin_uso('<client_id>', '2026-12-01', '2026-12-31');
```

Los pedidos sin clave válida (401: falta la clave, formato incorrecto, clave inexistente, revocada o con hash incorrecto) **no se anotan**: no escriben nada en la base, para que no sirvan de vector de abuso. Se ven solo en el WAF/firewall de Vercel. Sí se anotan los de una clave válida, incluido el 403 de un cliente suspendido.

Historial de decisiones de una solicitud:

```sql
select en, de, a, actor, motivo from public.api_request_events where request_id = '<request_id>' order by en;
```

## Probar la migración en Supabase local

No uses ramas de Supabase (se cobran por hora) ni apliques nada al proyecto de producción para probar. Se prueba en una base local descartable:

```bash
npx supabase start        # requiere Docker; levanta Postgres local con todas las migraciones
npx supabase db reset     # vuelve a aplicar todas las migraciones desde cero (solo la base LOCAL)
```

Después abrí el Studio local (la URL sale en la salida de `supabase start`) o conectate con `psql` a la URL de base local que imprime el comando, y recorré el procedimiento de arriba con datos inventados:

1. Registrar solicitud, decidir (`aprobada`), crear clave y comprobar que la clave empieza con `fqr_live_` y que `api_keys.hash` tiene 32 bytes.
2. Consumir cupo con `select * from public.api_consumir_cupo('<key_id>');` hasta pasarse del límite por minuto: debe devolver `permitido = false`, `retry_after > 0` y `alcance = 'min'`, sin sumar al contador cuando se pasa.
3. Suspender y verificar que `api_consumir_cupo` devuelve `permitido = false, alcance = 'clave'`; revocar y verificar que no quedan claves vigentes.
4. Verificar que `update` y `delete` sobre `api_request_events` fallan con `API_EVENTOS_INMUTABLES`.
5. Verificar que un cliente `anon` o `authenticated` no puede leer las tablas ni ejecutar las funciones.
6. Concurrencia: lanzar ~20 conexiones simultáneas a `api_consumir_cupo` con un límite por minuto de 10 y comprobar que exactamente 10 devuelven `permitido = true` (por ejemplo con `pgbench -n -c 20 -t 1 -f cupo.sql`, donde `cupo.sql` contiene el `select`).

Ejemplo para una clave de prueba con límite chico:

```sql
select public.api_admin_decidir('<request_id>', 'aprobada', null, '{"limite_minuto": 10}'::jsonb);
```

Nota: la migración usa la tabla existente `public.admin_audit_logs`, que en una base local recién creada viene de la línea base de las migraciones anteriores.
