// Respuestas de la API cerrada. No usa json() de credits.ts (agrega CORS): es de servidor a servidor.
// Los mensajes son fijos y los errores originales nunca se copian: pueden contener la URL del cliente.
import { QrRenderError, type ResultadoQr } from "./qr-render.ts";
import { reportError } from "../sentry.ts";

export type CodigoApi =
  | "CONTENIDO_INVALIDO"
  | "CONTENIDO_DEMASIADO_LARGO"
  | "COLOR_SIN_CONTRASTE"
  | "PARAMETRO_INVALIDO"
  | "CUERPO_INVALIDO"
  | "LOTE_DEMASIADO_GRANDE"
  | "ID_DUPLICADO"
  | "NO_AUTORIZADO"
  | "CLIENTE_SUSPENDIDO"
  | "FORMATO_NO_PERMITIDO"
  | "LOTE_NO_PERMITIDO"
  | "LOTE_EXCEDE_LIMITE"
  | "RUTA_NO_ENCONTRADA"
  | "METODO_NO_PERMITIDO"
  | "CUERPO_DEMASIADO_GRANDE"
  | "TIPO_CONTENIDO_INVALIDO"
  | "LIMITE_MINUTO_EXCEDIDO"
  | "LIMITE_DIA_EXCEDIDO"
  | "LIMITE_MES_EXCEDIDO"
  | "ERROR_INTERNO"
  | "SERVICIO_NO_DISPONIBLE";

export interface ErrorApi {
  codigo: CodigoApi;
  mensaje?: string;
  campo?: string;
  indice?: number;
}

const CATALOGO: Record<CodigoApi, { status: number; mensaje: string }> = {
  CONTENIDO_INVALIDO: { status: 400, mensaje: "El contenido no es una URL http o https válida." },
  CONTENIDO_DEMASIADO_LARGO: { status: 400, mensaje: "El contenido no entra en un QR con la corrección pedida." },
  COLOR_SIN_CONTRASTE: { status: 400, mensaje: "Los colores no tienen contraste suficiente." },
  PARAMETRO_INVALIDO: { status: 400, mensaje: "Un parámetro del pedido no es válido." },
  CUERPO_INVALIDO: { status: 400, mensaje: "El cuerpo del pedido no es válido." },
  LOTE_DEMASIADO_GRANDE: { status: 400, mensaje: "El lote supera la cantidad máxima de ítems." },
  ID_DUPLICADO: { status: 400, mensaje: "Hay ids repetidos en el lote." },
  NO_AUTORIZADO: { status: 401, mensaje: "Falta la clave de API o no es válida." },
  CLIENTE_SUSPENDIDO: { status: 403, mensaje: "El acceso a la API está suspendido." },
  FORMATO_NO_PERMITIDO: { status: 403, mensaje: "El formato pedido no está habilitado para esta clave." },
  LOTE_NO_PERMITIDO: { status: 403, mensaje: "Los lotes no están habilitados para esta clave." },
  LOTE_EXCEDE_LIMITE: { status: 422, mensaje: "El pedido pide más unidades que el límite de la clave; reducí el tamaño del lote." },
  RUTA_NO_ENCONTRADA: { status: 404, mensaje: "La ruta no existe." },
  METODO_NO_PERMITIDO: { status: 405, mensaje: "Método no permitido para esta ruta." },
  CUERPO_DEMASIADO_GRANDE: { status: 413, mensaje: "El cuerpo del pedido supera el tamaño máximo." },
  TIPO_CONTENIDO_INVALIDO: { status: 415, mensaje: "El Content-Type debe ser application/json." },
  LIMITE_MINUTO_EXCEDIDO: { status: 429, mensaje: "Se superó el límite de pedidos por minuto; reintentá más tarde." },
  LIMITE_DIA_EXCEDIDO: { status: 429, mensaje: "Se superó el límite de pedidos por día; reintentá más tarde." },
  LIMITE_MES_EXCEDIDO: { status: 429, mensaje: "Se superó el límite de pedidos por mes; reintentá más tarde." },
  ERROR_INTERNO: { status: 500, mensaje: "Error interno del servidor." },
  SERVICIO_NO_DISPONIBLE: { status: 503, mensaje: "El servicio no está disponible por el momento; reintentá más tarde." },
};

/** Catálogo público de errores (lo usa la documentación OpenAPI). */
export function catalogoErrores(): Array<{ codigo: CodigoApi; status: number; mensaje: string }> {
  return (Object.keys(CATALOGO) as CodigoApi[]).map((codigo) => ({ codigo, ...CATALOGO[codigo] }));
}

export const nuevoIdPedido = (): string => crypto.randomUUID();

function cabeceras(requestId: string, extra: Record<string, string> = {}): Headers {
  return new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Request-Id": requestId,
    ...extra,
  });
}

export function respuestaJson(datos: unknown, status: number, requestId: string, extra: Record<string, string> = {}): Response {
  return respuestaJsonSerializado(JSON.stringify(datos), status, requestId, extra);
}

/** Igual que respuestaJson pero con el JSON ya serializado (documentos fijos que se calculan una sola vez). */
export function respuestaJsonSerializado(json: string, status: number, requestId: string, extra: Record<string, string> = {}): Response {
  return new Response(json, {
    status,
    headers: cabeceras(requestId, { "Content-Type": "application/json; charset=utf-8", ...extra }),
  });
}

export interface OpcionesError {
  retryAfter?: number;
  allow?: string;
}

export function respuestaError(error: ErrorApi, requestId: string, opciones: OpcionesError = {}): Response {
  const entrada = CATALOGO[error.codigo];
  const extra: Record<string, string> = {};
  // El 503 solo lleva Retry-After cuando quien responde lo pide (p. ej. presupuesto de CPU agotado).
  if (entrada.status === 429 || (entrada.status === 503 && opciones.retryAfter !== undefined)) extra["Retry-After"] = String(Math.max(1, Math.ceil(opciones.retryAfter ?? 1)));
  if (opciones.allow) extra.Allow = opciones.allow;
  if (error.codigo === "NO_AUTORIZADO") extra["WWW-Authenticate"] = "Bearer";
  const cuerpo: Record<string, unknown> = { codigo: error.codigo, mensaje: error.mensaje ?? entrada.mensaje };
  if (error.campo !== undefined) cuerpo.campo = error.campo;
  if (error.indice !== undefined) cuerpo.indice = error.indice;
  return respuestaJson(cuerpo, entrada.status, requestId, extra);
}

export function respuestaImagen(resultado: ResultadoQr, requestId: string): Response {
  const extra: Record<string, string> = {
    "Content-Type": resultado.contentType,
    "Content-Disposition": `inline; filename="qr.${resultado.extension}"`,
  };
  // Un SVG abierto directo en el navegador no debe poder ejecutar nada ni cargar recursos.
  if (resultado.extension === "svg") extra["Content-Security-Policy"] = "default-src 'none'; sandbox";
  return new Response(resultado.bytes as unknown as BodyInit, { status: 200, headers: cabeceras(requestId, extra) });
}

/** Convierte cualquier excepción en un error de la API sin copiar su mensaje. */
export function errorDesdeExcepcion(e: unknown): ErrorApi {
  if (e instanceof QrRenderError && e.codigo === "CONTENIDO_DEMASIADO_LARGO") {
    return {
      codigo: e.codigo,
      mensaje: "El contenido no entra en un QR con la corrección pedida; probá con una corrección menor.",
      campo: "contenido",
    };
  }
  if (e instanceof QrRenderError) return { codigo: e.codigo };
  return { codigo: "ERROR_INTERNO" };
}

/** Reporta solo el código estable y la etapa; nunca el error original. */
export function reportarErrorApi(codigo: CodigoApi, etapa: string): void {
  reportError(new Error(codigo), { function: "api-v1", etapa });
}
