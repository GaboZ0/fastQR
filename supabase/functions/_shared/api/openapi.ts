// Documento OpenAPI 3.1 de la API, generado en código para que los límites y los códigos de error
// salgan de las mismas constantes que usa la validación (no se puede desfasar). Texto en español.
import { catalogoErrores, type CodigoApi } from "./respuestas.ts";
import { MAX_BYTES_CUERPO, MAX_BYTES_CUERPO_LOTE, MAX_CARACTERES_CONTENIDO, MAX_ITEMS_LOTE, MAX_ITEMS_LOTE_PNG, PRESUPUESTO_CPU_LOTE_MS } from "./validar.ts";

export const VERSION_API = "1.0.0";

type Json = Record<string, unknown>;

const kb = (bytes: number) => `${bytes / 1024} KB`;

function respuestaError(status: number, codigos: CodigoApi[], extra: Json = {}): Json {
  const catalogo = catalogoErrores();
  const detalle = codigos.map((c) => {
    const e = catalogo.find((x) => x.codigo === c)!;
    if (e.status !== status) throw new Error(`El código ${c} no corresponde al estado ${status}`);
    return `\`${c}\`: ${e.mensaje}`;
  });
  return {
    description: detalle.join("\n"),
    ...extra,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
    "x-codigos": codigos,
  };
}

const RETRY_AFTER = { "Retry-After": { description: "Segundos que hay que esperar antes de reintentar.", schema: { type: "integer", minimum: 1 } } };
const COMUNES: Json = {
  "Cache-Control": { description: "`no-store` (salvo `/openapi.json`, que es cacheable).", schema: { type: "string" } },
  "X-Request-Id": { description: "Identificador del pedido, para consultas de soporte.", schema: { type: "string", format: "uuid" } },
};

const R404_REF: Json = { $ref: "#/components/responses/R404" };

function errores400(codigos: CodigoApi[]): Json { return respuestaError(400, codigos); }

const CODIGOS_400_QR: CodigoApi[] = ["CUERPO_INVALIDO", "PARAMETRO_INVALIDO", "CONTENIDO_INVALIDO", "CONTENIDO_DEMASIADO_LARGO", "COLOR_SIN_CONTRASTE"];

function erroresComunes(lote: boolean): Json {
  return {
    "401": respuestaError(401, ["NO_AUTORIZADO"], { headers: { "WWW-Authenticate": { schema: { type: "string" } } } }),
    "403": respuestaError(403, lote
      ? ["CLIENTE_SUSPENDIDO", "FORMATO_NO_PERMITIDO", "LOTE_NO_PERMITIDO"]
      : ["CLIENTE_SUSPENDIDO", "FORMATO_NO_PERMITIDO"]),
    "404": R404_REF,
    "405": { $ref: "#/components/responses/R405" },
    "413": respuestaError(413, ["CUERPO_DEMASIADO_GRANDE"]),
    "415": respuestaError(415, ["TIPO_CONTENIDO_INVALIDO"]),
    "422": respuestaError(422, ["LOTE_EXCEDE_LIMITE"]),
    "429": respuestaError(429, ["LIMITE_MINUTO_EXCEDIDO", "LIMITE_DIA_EXCEDIDO", "LIMITE_MES_EXCEDIDO"], { headers: RETRY_AFTER }),
    "500": respuestaError(500, ["ERROR_INTERNO"]),
    // Solo el lote tiene presupuesto de CPU: ahí el 503 puede traer Retry-After.
    "503": respuestaError(503, ["SERVICIO_NO_DISPONIBLE"], lote ? { headers: RETRY_AFTER } : {}),
  };
}

const descripcionGeneral = `API cerrada para generar códigos QR **estáticos** desde un servidor. Cada QR apunta directo a la URL pedida: sin redirección, sin seguimiento y sin caducidad. fastqr no guarda ni registra las URL ni las imágenes; solo cuenta pedidos.

**Autenticación.** Cabecera \`Authorization: Bearer fqr_live_<prefijo>_<secreto>\`. La clave se entrega una sola vez por un canal seguro y no se acepta en la URL ni en otras cabeceras. Es una API de servidor a servidor: no tiene CORS, no la llames desde un navegador.

**Límites por defecto de cada clave** (se miden en pedidos; un lote cuenta como un pedido): 60 pedidos por minuto, 9.000 por día y 300.000 por mes (UTC). Al superarlos la API responde 429 con \`Retry-After\`.

**Salida determinística.** La misma entrada produce los mismos bytes. SVG y PDF son vectoriales; el PNG es de 1 bit a 300 ppp. Con \`margen_modulos: 0\` la plantilla de impresión debe dejar la zona silenciosa de 4 módulos.

**Errores.** Siempre JSON \`{codigo, mensaje, campo?, indice?}\` con mensajes fijos que nunca repiten el contenido recibido.`;

export function generarOpenApi(): Json {
  const propiedadesQr: Json = {
    contenido: { type: "string", minLength: 1, maxLength: MAX_CARACTERES_CONTENIDO, description: "URL http o https, sin espacios, caracteres de control ni credenciales. Se codifica tal cual." },
    formato: { type: "string", enum: ["svg", "png", "pdf"] },
    correccion: { type: "string", enum: ["L", "M", "Q", "H"], default: "M", description: "Nivel de corrección de errores." },
    margen_modulos: { type: "integer", minimum: 0, maximum: 16, default: 0 },
    tamano_px: { type: "integer", minimum: 128, maximum: 2048, default: 512, description: "Lado del PNG en píxeles. Si el QR no entra con 1 px por módulo como mínimo, el lado del PNG es mayor que el pedido (la escala por módulo es siempre un entero). El SVG y el PDF son vectoriales." },
    color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", default: "#000000" },
    fondo: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", default: "#FFFFFF", description: "Debe tener un contraste WCAG de al menos 7:1 con `color`, y ser más claro." },
    estatico: { const: true, description: "Obligatorio y verdadero: la API solo genera QR estáticos." },
  };
  return {
    openapi: "3.1.0",
    info: { title: "API de QR estáticos de fastqr", version: VERSION_API, description: descripcionGeneral },
    servers: [{ url: "https://www.fastqr.com.ar/api/v1" }],
    security: [{ claveApi: [] }],
    paths: {
      "/qr": {
        post: {
          summary: "Genera un QR estático",
          description: `Devuelve la imagen en el formato pedido. Content-Type \`application/json\` obligatorio; cuerpo de hasta ${kb(MAX_BYTES_CUERPO)}; las claves desconocidas se rechazan.`,
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/PedidoQr" } } } },
          responses: {
            "200": {
              description: "La imagen del QR.",
              headers: COMUNES,
              content: {
                "image/svg+xml": { schema: { type: "string" } },
                "image/png": { schema: { type: "string", format: "binary" } },
                "application/pdf": { schema: { type: "string", format: "binary" } },
              },
            },
            "400": errores400(CODIGOS_400_QR),
            ...erroresComunes(false),
          },
        },
      },
      "/qr/lote": {
        post: {
          summary: `Genera hasta ${MAX_ITEMS_LOTE} QR en un solo pedido`,
          description: `Un lote consume un solo pedido de cupo. Hasta ${MAX_ITEMS_LOTE} ítems con \`id\` único; cuerpo de hasta ${kb(MAX_BYTES_CUERPO_LOTE)}. Si un ítem es inválido o falla, falla todo el lote y el error incluye el \`indice\` del ítem. Requiere que la clave tenga los lotes habilitados. Los lotes con algún PNG admiten hasta ${MAX_ITEMS_LOTE_PNG} ítems (\`LOTE_DEMASIADO_GRANDE\`). Si generar el lote supera ${PRESUPUESTO_CPU_LOTE_MS} ms de CPU, la API responde 503 \`SERVICIO_NO_DISPONIBLE\` con \`Retry-After: 5\` y sin resultados parciales; el pedido cuenta contra el cupo, así que reintentá con menos ítems. Se recomienda SVG por su menor peso.`,
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/PedidoLote" } } } },
          responses: {
            "200": {
              description: "Las imágenes en base64, en el mismo orden del pedido.",
              headers: COMUNES,
              content: { "application/json": { schema: { $ref: "#/components/schemas/RespuestaLote" } } },
            },
            "400": errores400([...CODIGOS_400_QR, "LOTE_DEMASIADO_GRANDE", "ID_DUPLICADO"]),
            ...erroresComunes(true),
          },
        },
      },
      "/estado": {
        get: {
          summary: "Estado del servicio",
          description: "Sin autenticación ni consumo de cupo. Pensado para monitoreo externo.",
          security: [],
          responses: {
            "200": { description: "El servicio responde. El resultado se cachea 15 segundos.", headers: COMUNES, content: { "application/json": { schema: { type: "object", properties: { estado: { const: "ok" } }, required: ["estado"] } } } },
            "404": R404_REF,
            "405": { $ref: "#/components/responses/R405" },
            "503": respuestaError(503, ["SERVICIO_NO_DISPONIBLE"]),
          },
        },
      },
      "/openapi.json": {
        get: {
          summary: "Este documento",
          security: [],
          responses: {
            "200": {
              description: "Documento OpenAPI 3.1. Cacheable una hora.",
              headers: {
                ...COMUNES,
                "Cache-Control": { description: "`public, max-age=3600`.", schema: { type: "string" } },
              },
              content: { "application/json": { schema: { type: "object" } } },
            },
            "404": R404_REF,
            "405": { $ref: "#/components/responses/R405" },
          },
        },
      },
    },
    components: {
      securitySchemes: { claveApi: { type: "http", scheme: "bearer", description: "Clave `fqr_live_<prefijo>_<secreto>`." } },
      responses: {
        R404: respuestaError(404, ["RUTA_NO_ENCONTRADA"]),
        R405: respuestaError(405, ["METODO_NO_PERMITIDO"], { headers: { Allow: { schema: { type: "string" } } } }),
      },
      schemas: {
        PedidoQr: { type: "object", additionalProperties: false, required: ["contenido", "formato", "estatico"], properties: propiedadesQr },
        ItemLote: {
          type: "object", additionalProperties: false, required: ["id", "contenido", "formato", "estatico"],
          properties: { id: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$", description: "Identificador único dentro del lote." }, ...propiedadesQr },
        },
        PedidoLote: {
          type: "object", additionalProperties: false, required: ["items"],
          properties: { items: { type: "array", minItems: 1, maxItems: MAX_ITEMS_LOTE, items: { $ref: "#/components/schemas/ItemLote" } } },
        },
        RespuestaLote: {
          type: "object", required: ["items"],
          properties: {
            items: {
              type: "array",
              items: {
                type: "object", required: ["id", "formato", "mime", "base64"],
                properties: {
                  id: { type: "string" },
                  formato: { type: "string", enum: ["svg", "png", "pdf"] },
                  mime: { type: "string", enum: ["image/svg+xml", "image/png", "application/pdf"] },
                  base64: { type: "string", contentEncoding: "base64" },
                },
              },
            },
          },
        },
        Error: {
          type: "object", required: ["codigo", "mensaje"],
          properties: {
            codigo: { type: "string", enum: catalogoErrores().map((c) => c.codigo) },
            mensaje: { type: "string" },
            campo: { type: "string", description: "Campo del pedido que originó el error." },
            indice: { type: "integer", minimum: 0, description: "Posición del ítem del lote que originó el error." },
          },
        },
      },
    },
  };
}
