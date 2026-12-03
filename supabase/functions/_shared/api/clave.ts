// Autenticación de la API cerrada. La clave solo se lee de `Authorization: Bearer`; la query string y
// cualquier otra cabecera se ignoran. Clave inexistente, mal formada o revocada dan el mismo 401.
import type { ErrorApi } from "./respuestas.ts";

export interface ClienteAutenticado {
  keyId: string;
  formatos: string[];
  lotePermitido: boolean;
}

/** `keyId` solo viene cuando la clave es válida pero el cliente está suspendido (ese pedido sí se anota). */
export type ResultadoAutenticacion =
  | { ok: true; cliente: ClienteAutenticado }
  | { ok: false; error: ErrorApi; keyId?: string };

/** Lo mínimo del cliente de Supabase que usa este módulo (el real y el falso lo cumplen). */
export interface AdminLike {
  // deno-lint-ignore no-explicit-any
  from(tabla: string): any;
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

const FORMATO_CLAVE = /^Bearer (fqr_live_([0-9a-f]{8})_([A-Za-z0-9_-]{43}))$/i;
const NO_AUTORIZADO: ErrorApi = { codigo: "NO_AUTORIZADO" };
const HASH_FALSO = new Uint8Array(32);

export function parsearClave(cabecera: string | null): { prefijo: string; clave: string } | null {
  if (!cabecera) return null;
  const m = FORMATO_CLAVE.exec(cabecera);
  // El esquema «Bearer» no distingue mayúsculas, pero la clave sí.
  if (!m || !m[1].startsWith("fqr_live_") || m[2] !== m[2].toLowerCase()) return null;
  return { prefijo: m[2], clave: m[1] };
}

export async function hashClave(clave: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clave)));
}

/** Compara sin cortar en el primer byte distinto. */
export function compararConstante(a: Uint8Array, b: Uint8Array): boolean {
  let dif = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}

/** PostgREST devuelve bytea como `\x<hex>`. */
function hashGuardado(v: unknown): Uint8Array | null {
  if (typeof v !== "string" || !/^\\x[0-9a-f]{64}$/i.test(v)) return null;
  const hex = v.slice(2);
  return Uint8Array.from({ length: 32 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

export async function autenticar(admin: AdminLike, req: Request): Promise<ResultadoAutenticacion> {
  const parseada = parsearClave(req.headers.get("Authorization"));
  if (!parseada) return { ok: false, error: NO_AUTORIZADO };
  try {
    const { data, error } = await admin
      .from("api_keys")
      .select("id, hash, revocada_en, api_clients(estado, formatos_permitidos, lote_permitido)")
      .eq("prefijo", parseada.prefijo)
      .maybeSingle();
    if (error) return { ok: false, error: { codigo: "SERVICIO_NO_DISPONIBLE" } };
    const guardado = data ? hashGuardado(data.hash) : null;
    // Siempre se calcula y compara un hash, exista o no la clave, para no filtrar por tiempo.
    const coincide = compararConstante(await hashClave(parseada.clave), guardado ?? HASH_FALSO) && guardado !== null;
    const cliente = Array.isArray(data?.api_clients) ? data.api_clients[0] : data?.api_clients;
    if (!data || !coincide || data.revocada_en || !cliente) return { ok: false, error: NO_AUTORIZADO };
    if (cliente.estado !== "activo") return { ok: false, error: { codigo: "CLIENTE_SUSPENDIDO" }, keyId: String(data.id) };
    return {
      ok: true,
      cliente: {
        keyId: String(data.id),
        formatos: Array.isArray(cliente.formatos_permitidos) ? cliente.formatos_permitidos.map(String) : [],
        lotePermitido: cliente.lote_permitido === true,
      },
    };
  } catch {
    return { ok: false, error: { codigo: "SERVICIO_NO_DISPONIBLE" } };
  }
}
