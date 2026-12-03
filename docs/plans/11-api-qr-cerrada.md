# Plan 11 — API cerrada de QR estáticos (primer cliente: un organismo público)

Estado: **aprobado por el dueño, en implementación** (ver «Decisiones cerradas»). Diseño hecho por el agente `architect` sobre los patrones del repo.

## Objetivo
Ofrecer a un cliente aprobado (el primer cliente, un organismo público) una API **gratuita** para generar QR **estáticos** desde su servidor.
Requisitos del cliente: el QR apunta directo a su URL (sin redirección, sin seguimiento, sin caducidad), fastqr **no guarda ni loguea**
las URLs ni las imágenes (Ley 25.326), salida determinística, SVG/PDF vectorial o PNG de 300 dpi, clave por cabecera, respuesta < 2 s.
Requisito del dueño: **la API es cerrada**; nadie obtiene clave sin que un admin de fastqr lo apruebe.

## Arquitectura
- Una Edge Function `api-v1` con ruteo interno: `POST /qr`, `POST /qr/lote`, `GET /estado`, `GET /openapi.json`; 404/405 para el resto.
- `vercel.json`: `/api/v1/:path*` → `https://iilapyilhqqlckwswrii.supabase.co/functions/v1/api-v1/:path*`, antes de la regla comodín.
- `config.toml`: `[functions.api-v1] verify_jwt = false` (autenticación propia con `Authorization: Bearer`). Sin CORS: es de servidor a servidor.
- Lógica pura y testeable en `supabase/functions/_shared/api/` (`validar.ts`, `clave.ts`, `qr-render.ts`, `respuestas.ts`, `cupo.ts`).
- Respuestas con `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Request-Id`. Errores propios (no usar `errorResponse` de credits).
- Vitest no resuelve `npm:`: el núcleo importa `"qrcode"`/`"fflate"` por nombre (un `deno.json` en Deno, `devDependencies` en Vitest). `fakeAdmin` necesita un `rpc` falso.

## Generación de QR
- `qrcode` solo para la matriz (`QRCode.create`, versión y máscara automáticas = determinista).
- SVG, PNG y PDF dibujados en código propio, sin fechas ni IDs: SVG con un solo `<path>`; PNG indexado de 1 bit con `pHYs` 300 ppp y `fflate.zlibSync`;
  PDF 1.4 armado a mano, vectorial, sin `/CreationDate` ni `/ID`.
- Test de huella (SHA-256 de salidas de referencia) y de decodificación (`jsqr` + `upng-js`; SVG/PDF se comparan contra la matriz del PNG).
- Aviso en la documentación: con `margen_modulos: 0` la plantilla de impresión debe dejar la zona silenciosa de 4 módulos.

## Validación (estricta)
`Content-Type: application/json`, cuerpo máx. 64 KB (256 KB lote), claves desconocidas rechazadas. `contenido`: URL http(s) sin credenciales, 1–2048 caracteres,
codificada tal cual. `formato` svg|png|pdf, `correccion` L|M|Q|H, `margen_modulos` 0–16, `tamano_px` 128–2048, colores `#RRGGBB` con contraste ≥ 7:1,
`estatico === true`. Lote: hasta 50 ítems, `id` único `^[A-Za-z0-9_-]{1,64}$`. Sin SSRF: la función nunca pide la URL.

## Datos (migración nueva, RLS sin políticas, solo `service_role`)
- `api_clients` (nombre, contacto, estado, límites por minuto/día/mes, formatos permitidos, lote permitido, plan gratuito|pago).
- `api_keys` (prefijo visible, hash SHA-256, etiqueta, revocada). Formato `fqr_live_<prefijo>_<32 bytes base64url>`; se muestra una sola vez;
  comparación en tiempo constante; rotación con dos claves conviviendo.
- `api_usage_daily` y `api_rate_counters`: solo contadores, **sin URL, imagen ni IP**. RPC atómica `api_consumir_cupo` con `Retry-After`.
- Aprobación: `api_access_requests`, `api_request_events` (historial inmutable) + fila en `admin_audit_logs`. Estados: pendiente → aprobada/rechazada;
  aprobada ↔ suspendida; revocada y rechazada son finales. Una función SQL valida cada transición y revoca claves al suspender/revocar.
- Datos personales de la solicitud (nombre, correo, teléfono, `user_id`): sin políticas para clientes, nunca a Sentry ni a logs, rechazadas anonimizadas a los 12 meses.

## Flujo de aprobación
**MVP (sin panel, suficiente para el primer cliente):** pedido por correo → el dueño registra la solicitud y decide con funciones SQL `security definer`
(`api_admin_registrar_solicitud`, `api_admin_decidir`, `api_admin_suspender`, `api_admin_revocar`, `api_admin_crear_clave`) desde el SQL Editor.
La clave se entrega por un canal seguro acordado, nunca por el correo de aviso.
**Completo (después):** formulario `/desarrolladores/api/solicitar` con login (Edge Function `api-access-request`), función `api-admin` con rol admin,
pestaña «API» en `AdminPage` (aprobar con límites, rechazar, suspender, emitir/rotar clave en un modal «se muestra una sola vez»), correos con Resend
(la clave nunca va por correo) y vista del estado en `AccountPage`.

## Pruebas
TDD con Vitest: validación (casos de borde), clave (revocada, cliente suspendido, prefijo inexistente, clave en query ignorada), cupo y lote, decodificación y huellas,
handler completo con `fakeAdmin` (200/400/401/403/405/429), que la URL no aparezca en logs ni en el sobre de Sentry, máquina de estados. RPC en Supabase **local**
(sin ramas de Supabase, que se cobran). Manual: imprimir a 2 y 3 cm y escanear con iOS, Android y ZXing; latencia p95 con 100 pedidos.

## Riesgos y límites
Edge Functions: ~2 s de CPU y ~256 MB por pedido (a confirmar en la documentación vigente); se acotan PNG a 2048 px y lote a 50 (bajar a 20 si el peor caso se acerca a 1 s).
Volumen esperado (<20 000 invocaciones/mes) lejos del tope gratuito. Sin SLA en el plan gratuito: `/estado` monitoreado desde afuera y recomendar al cliente guardar el QR.
Verificar si los logs de Supabase guardan la cabecera `Authorization`; si es así, documentarlo y rotar claves periódicamente.

## Fases y tiempo
1. Núcleo de generación con TDD — 1–1,5 días. 2. Validación y respuestas sin contenido — 0,5. 3. Migración + RPC + revisión de base de datos — 1,5.
4. Autenticación, cupo y handler, `config.toml` y `vercel.json` — 1,25. 5. Lote, `/estado`, `openapi.json` — 0,5. 6. Documentación pública y condiciones — 1.
7. Revisión de seguridad, despliegue, alta de la clave, pruebas de impresión y carga — 0,5–1. **MVP: ~6,5–7 días.**
8. Versión completa (formulario, `api-admin`, panel, correos): ~5,5 días más (total ~12).

## Decisiones cerradas (3 de diciembre de 2026)
- Ruta: `www.fastqr.com.ar/api/v1` (el dominio sin www redirige con 308 y algunos clientes pierden la cabecera Authorization) (por Vercel). Alcance inicial: **versión mínima sin panel** (aprobación con funciones SQL); la versión completa queda para después.
- Límites por clave, medidos en **pedidos** (cada pedido es un QR o un lote de hasta 50): **9.000 pedidos por día** (hasta 450.000 QR), **60 pedidos por minuto**, y un **tope mensual propio de 300.000 pedidos** para dejar al menos 200.000 invocaciones al resto de fastqr (plan Free de Supabase: 500.000 por mes). Aviso por correo al 80 % del tope diario y mensual. Aumentos a pedido, con 48 h de aviso.
- Lotes: hasta 50 QR por pedido; se recomienda SVG para lotes (el más liviano). Si el lote de PNG de 2048 px en nivel H se acerca a 1 s de CPU, bajar el tope de PNG a 20.
- Mecánica para el cliente (va en la documentación para ellos): agrupar los analíticos de la remesa en pedidos de hasta 50; el lote sale al llenarse, al terminar la remesa o a los 2 minutos como máximo; ante 429, error o 5 s sin respuesta usan su generador interno al instante (sin cola ni demora artificial); guardan la imagen junto al analítico. Cualquier ventana de espera adicional es decisión del cliente, no la impone la API.
- La IP de origen es solo informativa. Sin ZIP en la primera versión. Sin solicitudes sin cuenta (el formulario público llega con la versión completa).

## Decisiones que debe confirmar el dueño (pendientes)
- Tamaño por defecto del PDF (propuesta: 1 mm por módulo).
- Texto y versión de las condiciones de uso: gratuidad, sin SLA, aviso de baja, encargado de tratamiento (Ley 25.326).
- Quién del cliente aprueba el uso y firma las condiciones; canal seguro para entregar la clave; plazo de rotación.
