// Cupo y registro de uso de la API vía RPC de Postgres. Solo viajan contadores: nunca URL, imagen ni IP.
import type { AdminLike } from "./clave.ts";
import type { CodigoApi } from "./respuestas.ts";

export type ResultadoCupo =
  | { tipo: "ok" }
  | { tipo: "limite"; codigo: CodigoApi; retryAfter: number }
  | { tipo: "clave_invalida" }
  | { tipo: "lote_excede" }
  | { tipo: "error" };

const POR_ALCANCE: Record<string, CodigoApi> = {
  min: "LIMITE_MINUTO_EXCEDIDO",
  dia: "LIMITE_DIA_EXCEDIDO",
  mes: "LIMITE_MES_EXCEDIDO",
};

export async function consumirCupo(admin: AdminLike, keyId: string, pedidos = 1): Promise<ResultadoCupo> {
  try {
    const { data, error } = await admin.rpc("api_consumir_cupo", { p_key_id: keyId, p_pedidos: pedidos });
    const fila = Array.isArray(data) ? data[0] : null;
    if (error || !fila) return { tipo: "error" };
    if (fila.permitido === true) return { tipo: "ok" };
    if (fila.alcance === "lote_excede") return { tipo: "lote_excede" };
    if (fila.alcance === "clave") return { tipo: "clave_invalida" };
    const codigo = POR_ALCANCE[String(fila.alcance)];
    if (!codigo) return { tipo: "error" };
    return { tipo: "limite", codigo, retryAfter: Number(fila.retry_after) || 1 };
  } catch {
    return { tipo: "error" };
  }
}

/** Suma un pedido al uso diario. Nunca lanza: un fallo de contadores no cambia la respuesta. */
export async function registrarUso(
  admin: AdminLike,
  keyId: string | null,
  formato: string | null,
  resultado: string,
  unidades: number,
): Promise<void> {
  try {
    await admin.rpc("api_registrar_uso", {
      p_key_id: keyId,
      p_formato: formato ?? "ninguno",
      p_resultado: resultado,
      p_unidades: unidades,
    });
  } catch {
    // Se ignora a propósito (y sin loguear el error original).
  }
}
