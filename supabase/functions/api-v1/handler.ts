// Lógica de la Edge Function api-v1 (API cerrada de QR estáticos). Separada de index.ts para poder probarla
// con dependencias inyectadas. Es de servidor a servidor: sin CORS y sin loguear nunca el contenido del pedido
// ni los errores originales (pueden contener la URL del cliente).
import { autenticar, type AdminLike, type ClienteAutenticado } from "../_shared/api/clave.ts";
import { consumirCupo, registrarUso } from "../_shared/api/cupo.ts";
import { crearMatriz, renderQr, type Matriz, type ParametrosQr, type ResultadoQr } from "../_shared/api/qr-render.ts";
import {
  errorDesdeExcepcion,
  nuevoIdPedido,
  reportarErrorApi,
  respuestaError,
  respuestaImagen,
  respuestaJson,
  respuestaJsonSerializado,
  type CodigoApi,
  type ErrorApi,
} from "../_shared/api/respuestas.ts";
import { generarOpenApi } from "../_shared/api/openapi.ts";
import { MAX_BYTES_CUERPO, MAX_BYTES_CUERPO_LOTE, validarContentType, validarLote, validarQr } from "../_shared/api/validar.ts";

/** Tope de CPU de un lote: si se pasa antes de terminar, 503 con Retry-After y ningún resultado parcial. */
export const PRESUPUESTO_CPU_LOTE_MS = 1500;
const REINTENTO_PRESUPUESTO_S = 5;
const TTL_ESTADO_MS = 15_000;

export interface CacheEstado {
  obtener(consultar: () => Promise<boolean>): Promise<boolean>;
}

/** Guarda el último resultado de /estado `ttlMs` y comparte la consulta en curso: la base no recibe un pedido por visita. */
export function crearCacheEstado(ttlMs = TTL_ESTADO_MS, reloj: () => number = () => Date.now()): CacheEstado {
  let vence = 0;
  let valor = false;
  let enCurso: Promise<boolean> | null = null;
  return {
    async obtener(consultar) {
      if (reloj() < vence) return valor;
      enCurso ??= consultar()
        .then((v) => { valor = v; vence = reloj() + ttlMs; return v; })
        .finally(() => { enCurso = null; });
      return await enCurso;
    },
  };
}

const CACHE_ESTADO = crearCacheEstado();
// El documento no cambia entre despliegues: se arma y serializa una sola vez al cargar el módulo.
const OPENAPI_JSON = JSON.stringify(generarOpenApi());

export interface Dependencias {
  admin: AdminLike;
  render?: (p: ParametrosQr, matriz?: Matriz) => ResultadoQr;
  /** Reloj monótono en ms (para el presupuesto de CPU del lote). */
  ahora?: () => number;
  cacheEstado?: CacheEstado;
  reportar?: (codigo: CodigoApi, etapa: string) => void;
  nuevoId?: () => string;
}

interface Contexto {
  req: Request;
  admin: AdminLike;
  id: string;
  render: (p: ParametrosQr, matriz?: Matriz) => ResultadoQr;
  ahora: () => number;
  cacheEstado: CacheEstado;
  reportar: (codigo: CodigoApi, etapa: string) => void;
  etapa: string;
  keyId: string | null;
  formato: string | null;
}

interface Ruta {
  ruta: string;
  metodo: "GET" | "POST";
  manejador: (c: Contexto) => Promise<Response>;
}

/** Lee el cuerpo con tope real: no confía en Content-Length. null = se pasó del tope. */
async function leerCuerpo(req: Request, max: number): Promise<Uint8Array | null> {
  const declarado = Number(req.headers.get("Content-Length"));
  if (Number.isFinite(declarado) && declarado > max) return null;
  if (!req.body) return new Uint8Array(0);
  const lector = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await lector.cancel().catch(() => {});
      return null;
    }
    partes.push(value);
  }
  const salida = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { salida.set(p, pos); pos += p.byteLength; }
  return salida;
}

/**
 * Responde con el error y anota el pedido (solo contadores), pero únicamente si hay una clave autenticada:
 * un 401 no escribe en la base (si no, cualquiera podría usarlo para llenarla).
 */
async function rechazar(c: Contexto, error: ErrorApi, opciones: { retryAfter?: number; allow?: string } = {}): Promise<Response> {
  const r = respuestaError(error, c.id, opciones);
  if (c.keyId) await registrarUso(c.admin, c.keyId, c.formato, String(r.status), 0);
  return r;
}

type Preparado = { cliente: ClienteAutenticado; json: unknown } | { respuesta: Response };

/** Autenticación, Content-Type, cuerpo con tope y JSON: común a los pedidos con cuerpo. */
async function prepararPedido(c: Contexto, maxBytes: number): Promise<Preparado> {
  c.etapa = "autenticacion";
  const auth = await autenticar(c.admin, c.req);
  if (!auth.ok) {
    c.keyId = auth.keyId ?? null; // solo el cliente suspendido trae keyId: la clave es válida y se anota
    return { respuesta: await rechazar(c, auth.error) };
  }
  c.keyId = auth.cliente.keyId;
  c.etapa = "cuerpo";
  const tipo = validarContentType(c.req.headers.get("Content-Type"));
  if (tipo) return { respuesta: await rechazar(c, tipo) };
  const bytes = await leerCuerpo(c.req, maxBytes);
  if (!bytes) return { respuesta: await rechazar(c, { codigo: "CUERPO_DEMASIADO_GRANDE" }) };
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { respuesta: await rechazar(c, { codigo: "CUERPO_INVALIDO", mensaje: "El cuerpo no es un JSON válido en UTF-8." }) };
  }
  return { cliente: auth.cliente, json };
}

/** Pide el cupo de un pedido. Devuelve una respuesta de error o null si hay cupo. */
async function pedirCupo(c: Contexto): Promise<Response | null> {
  c.etapa = "cupo";
  const cupo = await consumirCupo(c.admin, c.keyId!, 1);
  if (cupo.tipo === "ok") return null;
  if (cupo.tipo === "limite") return await rechazar(c, { codigo: cupo.codigo }, { retryAfter: cupo.retryAfter });
  if (cupo.tipo === "lote_excede") return await rechazar(c, { codigo: "LOTE_EXCEDE_LIMITE" });
  if (cupo.tipo === "clave_invalida") {
    c.keyId = null; // revocada entre la autenticación y el cupo: ya no es una clave válida, no se anota
    return await rechazar(c, { codigo: "NO_AUTORIZADO" });
  }
  return await rechazar(c, { codigo: "SERVICIO_NO_DISPONIBLE" });
}

async function crearQr(c: Contexto): Promise<Response> {
  const prep = await prepararPedido(c, MAX_BYTES_CUERPO);
  if ("respuesta" in prep) return prep.respuesta;
  c.etapa = "validacion";
  const v = validarQr(prep.json);
  if (!v.ok) return await rechazar(c, v.error);
  c.formato = v.valor.formato;
  if (!prep.cliente.formatos.includes(v.valor.formato)) return await rechazar(c, { codigo: "FORMATO_NO_PERMITIDO" });
  const sinCupo = await pedirCupo(c);
  if (sinCupo) return sinCupo;
  c.etapa = "render";
  // La matriz se genera acá, una sola vez y ya con el cupo consumido; si no entra, es un 400 ya cobrado.
  const resultado = c.render(v.valor, crearMatriz(v.valor.contenido, v.valor.correccion));
  await registrarUso(c.admin, c.keyId, c.formato, "ok", 1);
  return respuestaImagen(resultado, c.id);
}

function aBase64(bytes: Uint8Array): string {
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

async function crearLote(c: Contexto): Promise<Response> {
  const prep = await prepararPedido(c, MAX_BYTES_CUERPO_LOTE);
  if ("respuesta" in prep) return prep.respuesta;
  if (!prep.cliente.lotePermitido) return await rechazar(c, { codigo: "LOTE_NO_PERMITIDO" });
  c.etapa = "validacion";
  const v = validarLote(prep.json);
  if (!v.ok) return await rechazar(c, v.error);
  const noPermitido = v.valor.findIndex((i) => !prep.cliente.formatos.includes(i.formato));
  if (noPermitido >= 0) return await rechazar(c, { codigo: "FORMATO_NO_PERMITIDO", indice: noPermitido });
  const sinCupo = await pedirCupo(c);
  if (sinCupo) return sinCupo;
  c.etapa = "render";
  const inicio = c.ahora();
  const items = [];
  for (const [indice, item] of v.valor.entries()) {
    if (c.ahora() - inicio > PRESUPUESTO_CPU_LOTE_MS) {
      // Sin resultados parciales: el cliente reintenta el lote completo (el pedido ya está cobrado).
      return await rechazar(c, { codigo: "SERVICIO_NO_DISPONIBLE" }, { retryAfter: REINTENTO_PRESUPUESTO_S });
    }
    try {
      const { id, ...parametros } = item;
      const r = c.render(parametros, crearMatriz(parametros.contenido, parametros.correccion));
      items.push({ id, formato: r.extension, mime: r.contentType, base64: aBase64(r.bytes) });
    } catch (e) {
      // Falla todo el lote: se informa el índice y nunca el error original.
      const error = errorDesdeExcepcion(e);
      if (error.codigo === "ERROR_INTERNO") c.reportar("ERROR_INTERNO", c.etapa);
      return await rechazar(c, { ...error, indice });
    }
  }
  await registrarUso(c.admin, c.keyId, null, "ok", items.length);
  return respuestaJson({ items }, 200, c.id);
}

function openapi(c: Contexto): Promise<Response> {
  return Promise.resolve(respuestaJsonSerializado(OPENAPI_JSON, 200, c.id, { "Cache-Control": "public, max-age=3600" }));
}

async function estado(c: Contexto): Promise<Response> {
  c.etapa = "estado";
  const ok = await c.cacheEstado.obtener(async () => {
    try {
      const { error } = await c.admin.rpc("api_estado");
      return !error;
    } catch {
      return false; // Cae al 503 de abajo.
    }
  });
  if (ok) return respuestaJson({ estado: "ok" }, 200, c.id);
  return respuestaError({ codigo: "SERVICIO_NO_DISPONIBLE" }, c.id);
}

const RUTAS: Ruta[] = [
  { ruta: "/qr", metodo: "POST", manejador: crearQr },
  { ruta: "/qr/lote", metodo: "POST", manejador: crearLote },
  { ruta: "/estado", metodo: "GET", manejador: estado },
  { ruta: "/openapi.json", metodo: "GET", manejador: openapi },
];

/** Rutas que atiende el handler (la documentación OpenAPI se contrasta contra esta lista). */
export const RUTAS_DECLARADAS: ReadonlyArray<{ ruta: string; metodo: string }> = RUTAS.map(({ ruta, metodo }) => ({ ruta, metodo }));

/** Quita el prefijo de la función (`/functions/v1/api-v1`) y la barra final. */
export function rutaInterna(pathname: string): string {
  const i = pathname.indexOf("/api-v1");
  const resto = i >= 0 ? pathname.slice(i + "/api-v1".length) : pathname;
  const limpia = resto.replace(/\/+$/, "");
  return limpia === "" ? "/" : limpia;
}

export async function manejar(req: Request, deps: Dependencias): Promise<Response> {
  const c: Contexto = {
    req,
    admin: deps.admin,
    id: (deps.nuevoId ?? nuevoIdPedido)(),
    render: deps.render ?? renderQr,
    ahora: deps.ahora ?? (() => performance.now()),
    cacheEstado: deps.cacheEstado ?? CACHE_ESTADO,
    reportar: deps.reportar ?? reportarErrorApi,
    etapa: "ruteo",
    keyId: null,
    formato: null,
  };
  try {
    const ruta = rutaInterna(new URL(req.url).pathname);
    const coincidentes = RUTAS.filter((r) => r.ruta === ruta);
    if (coincidentes.length === 0) return respuestaError({ codigo: "RUTA_NO_ENCONTRADA" }, c.id);
    const destino = coincidentes.find((r) => r.metodo === req.method);
    if (!destino) {
      return respuestaError({ codigo: "METODO_NO_PERMITIDO" }, c.id, { allow: coincidentes.map((r) => r.metodo).join(", ") });
    }
    return await destino.manejador(c);
  } catch (e) {
    // Solo el código estable y la etapa: el error original puede contener la URL del cliente.
    const error = errorDesdeExcepcion(e);
    if (error.codigo === "ERROR_INTERNO") c.reportar("ERROR_INTERNO", c.etapa);
    const r = respuestaError(error, c.id);
    if (c.keyId) await registrarUso(c.admin, c.keyId, c.formato, String(r.status), 0);
    return r;
  }
}
