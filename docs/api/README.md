# API de QR estáticos de fastqr

API para generar códigos QR **estáticos** desde tu servidor. Cada QR apunta directo a la URL que pedís: sin redirección, sin seguimiento y sin caducidad. fastqr **no guarda ni registra** las URL ni las imágenes; solo cuenta pedidos.

La API es **cerrada**: no hay registro público. Para usarla hace falta que el equipo de fastqr apruebe el acceso.

- Documento OpenAPI 3.1 (fuente de verdad de los esquemas): `GET https://www.fastqr.com.ar/api/v1/openapi.json`
- Mecánica recomendada para SIPROCEF: [siprocef-integracion.md](siprocef-integracion.md)
- Condiciones de uso (borrador): [condiciones-de-uso.md](condiciones-de-uso.md)

## Cómo pedir acceso

Escribí por correo a **[A COMPLETAR: correo de contacto de fastqr]** con: organización, persona de contacto, uso previsto, volumen estimado por día y por mes, servidor desde el que se va a llamar, formatos que necesitás (svg, png, pdf) y si necesitás lotes. Si se aprueba, la clave se entrega por un canal seguro acordado (nunca por el correo de aviso).

## URL base y autenticación

```
https://www.fastqr.com.ar/api/v1
```

Usá siempre el dominio con `www`: `fastqr.com.ar` sin `www` redirige (308) y muchos clientes HTTP descartan la cabecera `Authorization` al cambiar de dominio.

Todos los pedidos a `/qr` y `/qr/lote` llevan la clave en la cabecera:

```
Authorization: Bearer fqr_live_<prefijo>_<secreto>
```

- La clave se muestra una sola vez al emitirla. Guardala como secreto del servidor (variable de entorno o gestor de secretos).
- **No pases la clave por query string** (`?clave=...`) ni en otra cabecera: se ignora y el pedido da 401.
- Es una API de servidor a servidor: no tiene CORS, no la llames desde un navegador ni pongas la clave en código del cliente.
- No loguees la clave ni la cabecera `Authorization`.

## POST /qr

Devuelve la imagen del QR en el formato pedido. Requiere `Content-Type: application/json`; cuerpo de hasta **64 KB**; los parámetros desconocidos se rechazan.

| Campo | Tipo | Obligatorio | Por defecto | Detalle |
|---|---|---|---|---|
| `contenido` | texto | sí | | URL `http` o `https` de 1 a 2048 caracteres, sin espacios ni caracteres de control, sin credenciales (`usuario:clave@`). Se codifica tal cual. |
| `formato` | `svg`, `png`, `pdf` | sí | | |
| `estatico` | `true` | sí | | Tiene que ser `true`: la API solo genera QR estáticos. |
| `correccion` | `L`, `M`, `Q`, `H` | no | `M` | Nivel de corrección de errores. |
| `margen_modulos` | entero 0 a 16 | no | `0` | Margen (zona silenciosa) en módulos. |
| `tamano_px` | entero 128 a 2048 | no | `512` | Lado del PNG en píxeles. Si el QR no entra con 1 px por módulo como mínimo, el PNG sale más grande que lo pedido (la escala por módulo es un entero). SVG y PDF son vectoriales. |
| `color` | `#RRGGBB` | no | `#000000` | Color de los módulos. |
| `fondo` | `#RRGGBB` | no | `#FFFFFF` | Color de fondo. |

Reglas de color: `color` tiene que ser más oscuro que `fondo` y el contraste (WCAG) tiene que ser de al menos **7:1**; si no, `COLOR_SIN_CONTRASTE`.

### Formatos

- **svg** (`image/svg+xml`): vectorial, un solo `<path>`. Es el más liviano; recomendado para lotes.
- **png** (`image/png`): 1 bit, a 300 ppp, del lado `tamano_px`.
- **pdf** (`application/pdf`): vectorial, con 1 mm por módulo.

La salida es **determinística**: el mismo pedido produce los mismos bytes (sin fechas ni identificadores).

### Advertencia: zona silenciosa

El valor por defecto de `margen_modulos` es **0**. Con margen 0 la imagen no incluye zona silenciosa, y la plantilla donde la imprimas o la insertes **debe dejar al menos 4 módulos libres** alrededor del QR. Si no, muchos lectores no lo escanean. Si no controlás la plantilla, pedí `margen_modulos: 4`.

### Ejemplo con curl

```bash
curl -sS https://www.fastqr.com.ar/api/v1/qr \
  -H "Authorization: Bearer $FASTQR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contenido":"https://ejemplo.gob.ar/analitico/123","formato":"svg","estatico":true}' \
  -o qr.svg
```

### Node (18 o superior)

```js
const res = await fetch("https://www.fastqr.com.ar/api/v1/qr", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.FASTQR_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ contenido: "https://ejemplo.gob.ar/analitico/123", formato: "svg", estatico: true }),
  signal: AbortSignal.timeout(5000),
});
if (!res.ok) {
  const error = await res.json(); // { codigo, mensaje, campo?, indice? }
  throw new Error(`${res.status} ${error.codigo}`);
}
const imagen = Buffer.from(await res.arrayBuffer());
```

### Python

```python
import os, requests

r = requests.post(
    "https://www.fastqr.com.ar/api/v1/qr",
    headers={"Authorization": f"Bearer {os.environ['FASTQR_API_KEY']}"},
    json={"contenido": "https://ejemplo.gob.ar/analitico/123", "formato": "svg", "estatico": True},
    timeout=5,
)
r.raise_for_status()  # en error, r.json() trae {"codigo": ..., "mensaje": ...}
imagen = r.content
```

### PHP

```php
$ch = curl_init("https://www.fastqr.com.ar/api/v1/qr");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("FASTQR_API_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "contenido" => "https://ejemplo.gob.ar/analitico/123",
        "formato" => "svg",
        "estatico" => true,
    ]),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 5,
]);
$imagen = curl_exec($ch);
$estado = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
if ($estado !== 200) { /* $imagen trae el JSON de error */ }
```

## POST /qr/lote

Hasta **50** QR en un solo pedido (**20** si algún ítem es `png`, que es el formato más costoso de generar); **cuenta como un único pedido** para los límites. Cuerpo de hasta **256 KB**. Requiere que tu clave tenga los lotes habilitados (si no, `LOTE_NO_PERMITIDO`).

Cuerpo: `{ "items": [ ... ] }`, donde cada ítem lleva los mismos campos que `/qr` más un `id` obligatorio y único dentro del lote (`^[A-Za-z0-9_-]{1,64}$`). Cada ítem puede tener su propio `formato`.

Respuesta 200 (`application/json`), en el mismo orden del pedido:

```json
{ "items": [ { "id": "a1", "formato": "svg", "mime": "image/svg+xml", "base64": "PHN2Zy..." } ] }
```

**Presupuesto de CPU.** Si generar el lote lleva más de **1500 ms** de CPU, la API corta y responde **503** `SERVICIO_NO_DISPONIBLE` con `Retry-After: 5`, sin devolver resultados parciales. El pedido **ya está cobrado** (cuenta contra tus límites): reenviá el lote en partes más chicas o en SVG.

Si un ítem es inválido o falla, **falla todo el lote** y el error incluye `indice` (posición del ítem, desde 0). No se devuelve nada parcial.

### curl

```bash
curl -sS https://www.fastqr.com.ar/api/v1/qr/lote \
  -H "Authorization: Bearer $FASTQR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"items":[
        {"id":"a1","contenido":"https://ejemplo.gob.ar/analitico/1","formato":"svg","estatico":true},
        {"id":"a2","contenido":"https://ejemplo.gob.ar/analitico/2","formato":"svg","estatico":true}
      ]}'
```

### Node

```js
const fs = require("fs");
const res = await fetch("https://www.fastqr.com.ar/api/v1/qr/lote", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.FASTQR_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    items: [
      { id: "a1", contenido: "https://ejemplo.gob.ar/analitico/1", formato: "svg", estatico: true },
      { id: "a2", contenido: "https://ejemplo.gob.ar/analitico/2", formato: "svg", estatico: true },
    ],
  }),
  signal: AbortSignal.timeout(5000),
});
if (!res.ok) throw new Error(`${res.status} ${(await res.json()).codigo}`);
const { items } = await res.json();
for (const it of items) fs.writeFileSync(`${it.id}.${it.formato}`, Buffer.from(it.base64, "base64"));
```

### Python

```python
import base64, os, requests

r = requests.post(
    "https://www.fastqr.com.ar/api/v1/qr/lote",
    headers={"Authorization": f"Bearer {os.environ['FASTQR_API_KEY']}"},
    json={"items": [
        {"id": "a1", "contenido": "https://ejemplo.gob.ar/analitico/1", "formato": "svg", "estatico": True},
        {"id": "a2", "contenido": "https://ejemplo.gob.ar/analitico/2", "formato": "svg", "estatico": True},
    ]},
    timeout=5,
)
r.raise_for_status()
for it in r.json()["items"]:
    with open(f"{it['id']}.{it['formato']}", "wb") as f:
        f.write(base64.b64decode(it["base64"]))
```

### PHP

```php
$ch = curl_init("https://www.fastqr.com.ar/api/v1/qr/lote");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ["Authorization: Bearer " . getenv("FASTQR_API_KEY"), "Content-Type: application/json"],
    CURLOPT_POSTFIELDS => json_encode(["items" => [
        ["id" => "a1", "contenido" => "https://ejemplo.gob.ar/analitico/1", "formato" => "svg", "estatico" => true],
        ["id" => "a2", "contenido" => "https://ejemplo.gob.ar/analitico/2", "formato" => "svg", "estatico" => true],
    ]]),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 5,
]);
$cuerpo = curl_exec($ch);
if (curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200) {
    foreach (json_decode($cuerpo, true)["items"] as $it) {
        file_put_contents($it["id"] . "." . $it["formato"], base64_decode($it["base64"]));
    }
}
curl_close($ch);
```

## Otras rutas

- `GET /estado`: sin autenticación y sin consumir cupo. Responde `200 {"estado":"ok"}` si el servicio y su base responden, o `503 SERVICIO_NO_DISPONIBLE`. El resultado se cachea 15 segundos en el servidor, así que no refleja cambios más rápidos que eso. Pensado para monitoreo externo.
- `GET /openapi.json`: el documento OpenAPI 3.1, sin autenticación. Es **cacheable**: responde `Cache-Control: public, max-age=3600` (las demás respuestas son `no-store`).

## Límites

Se miden por clave, en **pedidos** (un QR o un lote de hasta 50 cuentan como uno), con ventanas en UTC:

| Ventana | Límite por defecto |
|---|---|
| Por minuto | 60 pedidos |
| Por día | 9.000 pedidos (hasta 450.000 QR en lotes de 50) |
| Por mes | 300.000 pedidos |

Los límites de cada clave pueden ser distintos si así se acordó. Al superar uno, la API responde **429** con la cabecera `Retry-After` (segundos a esperar, entero, mínimo 1) y el código `LIMITE_MINUTO_EXCEDIDO`, `LIMITE_DIA_EXCEDIDO` o `LIMITE_MES_EXCEDIDO`. Un pedido rechazado por límite no consume cupo. En cambio, **un pedido autenticado que supera la validación barata (tipos, rangos, colores, formato y lote permitidos) consume cupo aunque después falle**, por ejemplo con `CONTENIDO_DEMASIADO_LARGO` (400) o con el 503 por presupuesto de CPU; los rechazos de validación previos (contenido inválido, formato no permitido, JSON mal formado, 413, 415) no lo consumen. Los pedidos sin clave válida (401) no se anotan. Un pedido que pide más unidades que el límite de la clave responde **422** `LOTE_EXCEDE_LIMITE`, sin `Retry-After` (reintentar no sirve: hay que achicarlo). Se avisa por correo al llegar al 80 % del tope diario y mensual. Los aumentos se piden por correo con 48 horas de aviso.

## Errores

Siempre JSON: `{ "codigo": "...", "mensaje": "...", "campo": "...", "indice": 0 }` (`campo` e `indice` solo cuando corresponde). Los mensajes son fijos y nunca repiten el contenido recibido. Cada respuesta trae `X-Request-Id` (citalo en las consultas de soporte), `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`.

| HTTP | Código | Significado |
|---|---|---|
| 400 | `CONTENIDO_INVALIDO` | El contenido no es una URL http o https válida (ver reglas arriba). |
| 400 | `CONTENIDO_DEMASIADO_LARGO` | No entra en un QR con la corrección pedida; probá con una menor. Se detecta al generar, **después** de consumir el cupo. |
| 400 | `COLOR_SIN_CONTRASTE` | `color` no es más oscuro que `fondo` o el contraste es menor a 7:1. |
| 400 | `PARAMETRO_INVALIDO` | Parámetro desconocido o fuera de rango (incluye `id` inválido y `estatico` distinto de `true`). |
| 400 | `CUERPO_INVALIDO` | El cuerpo no es un JSON válido en UTF-8 o no tiene la forma esperada. |
| 400 | `LOTE_DEMASIADO_GRANDE` | Más de 50 ítems, o más de 20 si el lote incluye algún PNG. |
| 400 | `ID_DUPLICADO` | Hay ids repetidos en el lote. |
| 401 | `NO_AUTORIZADO` | Falta la clave, es inválida, está revocada o no vino por `Authorization: Bearer`. |
| 403 | `CLIENTE_SUSPENDIDO` | El acceso está suspendido. |
| 403 | `FORMATO_NO_PERMITIDO` | El formato no está habilitado para tu clave. |
| 403 | `LOTE_NO_PERMITIDO` | Los lotes no están habilitados para tu clave. |
| 404 | `RUTA_NO_ENCONTRADA` | La ruta no existe. |
| 405 | `METODO_NO_PERMITIDO` | Método no permitido (la cabecera `Allow` lista los válidos). |
| 413 | `CUERPO_DEMASIADO_GRANDE` | Más de 64 KB (256 KB en lotes). |
| 415 | `TIPO_CONTENIDO_INVALIDO` | El `Content-Type` debe ser `application/json`. |
| 422 | `LOTE_EXCEDE_LIMITE` | El pedido pide más unidades que el límite de la clave. Sin `Retry-After`. |
| 429 | `LIMITE_MINUTO_EXCEDIDO` | Superaste el límite por minuto. Con `Retry-After`. |
| 429 | `LIMITE_DIA_EXCEDIDO` | Superaste el límite por día. Con `Retry-After`. |
| 429 | `LIMITE_MES_EXCEDIDO` | Superaste el límite por mes. Con `Retry-After`. |
| 500 | `ERROR_INTERNO` | Error interno. |
| 503 | `SERVICIO_NO_DISPONIBLE` | El servicio no está disponible por el momento; reintentá más tarde. |

Recomendación: tratá cualquier 429, 5xx o falta de respuesta como una falla transitoria y tené un plan alternativo. El servicio gratuito no tiene SLA (ver las condiciones de uso).
| 503 | `SERVICIO_NO_DISPONIBLE` | El servicio o su base no responden, o el lote superó el presupuesto de CPU (en ese caso con `Retry-After: 5`). |
