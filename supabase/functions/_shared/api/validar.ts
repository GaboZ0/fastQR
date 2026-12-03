// Validación estricta de los cuerpos de la API. Los errores llevan códigos estables y
// mensajes fijos: nunca incluyen el contenido recibido ni nombres de claves ajenas.
import { crearMatriz, QrRenderError, type Correccion, type FormatoQr } from "./qr-render.ts";
import type { ErrorApi } from "./respuestas.ts";

export const MAX_CARACTERES_CONTENIDO = 2048;
export const MAX_ITEMS_LOTE = 50;
export const MAX_BYTES_CUERPO = 64 * 1024;
export const MAX_BYTES_CUERPO_LOTE = 256 * 1024;
export const CONTRASTE_MINIMO = 7;

export interface QrSolicitud {
  contenido: string;
  formato: FormatoQr;
  correccion: Correccion;
  margen_modulos: number;
  tamano_px: number;
  color: string;
  fondo: string;
}

export interface QrSolicitudLote extends QrSolicitud {
  id: string;
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: ErrorApi };

const CLAVES_QR = ["contenido", "formato", "correccion", "margen_modulos", "tamano_px", "color", "fondo", "estatico"];
const FORMATOS: readonly string[] = ["svg", "png", "pdf"];
const CORRECCIONES: readonly string[] = ["L", "M", "Q", "H"];
const HEX = /^#[0-9A-Fa-f]{6}$/;
const ID_LOTE = /^[A-Za-z0-9_-]{1,64}$/;
const ESQUEMA = /^https?:\/\//i;
// Espacios (incluidos los Unicode), controles (Cc) y caracteres invisibles o de formato (Cf).
const PROHIBIDOS = /[\s\p{Cc}\p{Cf}]/u;

const fallo = (error: ErrorApi): { ok: false; error: ErrorApi } => ({ ok: false, error });
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function validarContentType(valor: string | null): ErrorApi | null {
  const tipo = (valor ?? "").split(";")[0].trim().toLowerCase();
  return tipo === "application/json"
    ? null
    : { codigo: "TIPO_CONTENIDO_INVALIDO", mensaje: "El Content-Type debe ser application/json." };
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG 2.x entre dos colores #RRGGBB (1 a 21). */
export function contrasteWcag(a: string, b: string): number {
  const [la, lb] = [luminancia(a), luminancia(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function contenidoValido(c: unknown): c is string {
  if (typeof c !== "string" || c.length < 1 || c.length > MAX_CARACTERES_CONTENIDO) return false;
  if (!ESQUEMA.test(c) || PROHIBIDOS.test(c)) return false;
  const autoridad = c.slice(c.indexOf("//") + 2).split(/[/?#]/)[0];
  if (autoridad.includes("@")) return false; // sin credenciales
  try {
    const u = new URL(c);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.length > 0;
  } catch {
    return false;
  }
}

function enteroEnRango(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

function validarCampos(cuerpo: Record<string, unknown>, extras: string[] = []): Resultado<QrSolicitud> {
  const permitidas = new Set([...CLAVES_QR, ...extras]);
  if (Object.keys(cuerpo).some((k) => !permitidas.has(k))) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "El pedido incluye un parámetro desconocido." });
  }
  if (!contenidoValido(cuerpo.contenido)) {
    return fallo({
      codigo: "CONTENIDO_INVALIDO",
      mensaje: "El contenido debe ser una URL http o https de 1 a 2048 caracteres, sin espacios, caracteres de control ni credenciales.",
      campo: "contenido",
    });
  }
  const contenido = cuerpo.contenido;
  if (typeof cuerpo.formato !== "string" || !FORMATOS.includes(cuerpo.formato)) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "El formato debe ser svg, png o pdf.", campo: "formato" });
  }
  const correccion = cuerpo.correccion === undefined ? "M" : cuerpo.correccion;
  if (typeof correccion !== "string" || !CORRECCIONES.includes(correccion)) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "La corrección debe ser L, M, Q o H.", campo: "correccion" });
  }
  const margen = cuerpo.margen_modulos === undefined ? 0 : cuerpo.margen_modulos;
  if (!enteroEnRango(margen, 0, 16)) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "margen_modulos debe ser un entero de 0 a 16.", campo: "margen_modulos" });
  }
  const tamano = cuerpo.tamano_px === undefined ? 512 : cuerpo.tamano_px;
  if (!enteroEnRango(tamano, 128, 2048)) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "tamano_px debe ser un entero de 128 a 2048.", campo: "tamano_px" });
  }
  for (const campo of ["color", "fondo"] as const) {
    const v = cuerpo[campo];
    if (v !== undefined && (typeof v !== "string" || !HEX.test(v))) {
      return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: `${campo} debe tener el formato #RRGGBB.`, campo });
    }
  }
  const color = (cuerpo.color as string | undefined) ?? "#000000";
  const fondo = (cuerpo.fondo as string | undefined) ?? "#FFFFFF";
  if (luminancia(color) >= luminancia(fondo) || contrasteWcag(color, fondo) < CONTRASTE_MINIMO) {
    return fallo({
      codigo: "COLOR_SIN_CONTRASTE",
      mensaje: "El color debe ser más oscuro que el fondo, con un contraste WCAG de al menos 7:1.",
      campo: "color",
    });
  }
  if (cuerpo.estatico !== true) {
    return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "estatico debe ser true: la API solo genera QR estáticos.", campo: "estatico" });
  }
  try {
    crearMatriz(contenido, correccion as Correccion);
  } catch (e) {
    if (e instanceof QrRenderError) {
      return fallo({
        codigo: "CONTENIDO_DEMASIADO_LARGO",
        mensaje: "El contenido no entra en un QR con la corrección pedida; probá con una corrección menor.",
        campo: "contenido",
      });
    }
    throw e;
  }
  return {
    ok: true,
    valor: {
      contenido, formato: cuerpo.formato as FormatoQr, correccion: correccion as Correccion,
      margen_modulos: margen, tamano_px: tamano, color, fondo,
    },
  };
}

export function validarQr(cuerpo: unknown): Resultado<QrSolicitud> {
  if (!esObjeto(cuerpo)) {
    return fallo({ codigo: "CUERPO_INVALIDO", mensaje: "El cuerpo debe ser un objeto JSON." });
  }
  return validarCampos(cuerpo);
}

export function validarLote(cuerpo: unknown): Resultado<QrSolicitudLote[]> {
  if (!esObjeto(cuerpo) || Object.keys(cuerpo).some((k) => k !== "items")) {
    return fallo({ codigo: "CUERPO_INVALIDO", mensaje: "El cuerpo debe ser un objeto JSON con la clave items." });
  }
  const items = cuerpo.items;
  if (!Array.isArray(items) || items.length === 0) {
    return fallo({ codigo: "CUERPO_INVALIDO", mensaje: "items debe ser una lista con al menos un elemento.", campo: "items" });
  }
  if (items.length > MAX_ITEMS_LOTE) {
    return fallo({ codigo: "LOTE_DEMASIADO_GRANDE", mensaje: `Un lote admite hasta ${MAX_ITEMS_LOTE} ítems.`, campo: "items" });
  }
  const vistos = new Set<string>();
  const salida: QrSolicitudLote[] = [];
  for (const [indice, item] of items.entries()) {
    if (!esObjeto(item)) {
      return fallo({ codigo: "CUERPO_INVALIDO", mensaje: "Cada ítem debe ser un objeto JSON.", campo: "items", indice });
    }
    const id = item.id;
    if (typeof id !== "string" || !ID_LOTE.test(id)) {
      return fallo({ codigo: "PARAMETRO_INVALIDO", mensaje: "El id debe cumplir ^[A-Za-z0-9_-]{1,64}$.", campo: "id", indice });
    }
    if (vistos.has(id)) {
      return fallo({ codigo: "ID_DUPLICADO", mensaje: "Hay ids repetidos en el lote.", campo: "id", indice });
    }
    vistos.add(id);
    const { id: _id, ...resto } = item;
    const r = validarCampos(resto);
    if (!r.ok) return fallo({ ...r.error, indice });
    salida.push({ id, ...r.valor });
  }
  return { ok: true, valor: salida };
}
