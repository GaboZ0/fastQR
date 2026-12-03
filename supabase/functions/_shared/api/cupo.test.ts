import { describe, expect, it } from "vitest";
import { fakeAdmin } from "../fake-admin";
import { consumirCupo, registrarUso } from "./cupo";

describe("consumirCupo", () => {
  it("permitido", async () => {
    const a = fakeAdmin({}, { api_consumir_cupo: () => ({ data: [{ permitido: true, retry_after: 0, alcance: null }] }) });
    expect(await consumirCupo(a, "k1", 1)).toEqual({ tipo: "ok" });
    expect(a.rpcCalls).toEqual([{ fn: "api_consumir_cupo", args: { p_key_id: "k1", p_pedidos: 1 } }]);
  });
  for (const [alcance, codigo] of [["min", "LIMITE_MINUTO_EXCEDIDO"], ["dia", "LIMITE_DIA_EXCEDIDO"], ["mes", "LIMITE_MES_EXCEDIDO"]] as const) {
    it(`alcance ${alcance} se mapea a ${codigo} con Retry-After`, async () => {
      const a = fakeAdmin({}, { api_consumir_cupo: () => ({ data: [{ permitido: false, retry_after: 42, alcance }] }) });
      expect(await consumirCupo(a, "k1")).toEqual({ tipo: "limite", codigo, retryAfter: 42 });
    });
  }
  it("alcance clave (revocada o suspendida entre medio) es clave inválida", async () => {
    const a = fakeAdmin({}, { api_consumir_cupo: () => ({ data: [{ permitido: false, retry_after: 0, alcance: "clave" }] }) });
    expect(await consumirCupo(a, "k1")).toEqual({ tipo: "clave_invalida" });
  });
  it("alcance lote_excede es un tipo propio: no es límite (429) ni clave inválida", async () => {
    const a = fakeAdmin({}, { api_consumir_cupo: () => ({ data: [{ permitido: false, retry_after: 0, alcance: "lote_excede" }] }) });
    expect(await consumirCupo(a, "k1", 50)).toEqual({ tipo: "lote_excede" });
  });
  it("alcance clave nunca se traduce a un límite 429", async () => {
    const a = fakeAdmin({}, { api_consumir_cupo: () => ({ data: [{ permitido: false, retry_after: 0, alcance: "clave" }] }) });
    const r = await consumirCupo(a, "k1");
    expect(r.tipo).not.toBe("limite");
    expect(r.tipo).toBe("clave_invalida");
  });
  it("error de la RPC, respuesta vacía, alcance desconocido o excepción son error", async () => {
    for (const rpcs of [
      { api_consumir_cupo: () => ({ error: { message: "boom https://secreto.gob.ar" } }) },
      { api_consumir_cupo: () => ({ data: [] }) },
      { api_consumir_cupo: () => ({ data: [{ permitido: false, retry_after: 1, alcance: "raro" }] }) },
      { api_consumir_cupo: () => { throw new Error("red"); } },
    ]) expect(await consumirCupo(fakeAdmin({}, rpcs), "k1")).toEqual({ tipo: "error" });
  });
});

describe("registrarUso", () => {
  it("manda solo contadores", async () => {
    const a = fakeAdmin({}, { api_registrar_uso: () => ({}) });
    await registrarUso(a, "k1", "svg", "ok", 3);
    expect(a.rpcCalls).toEqual([{ fn: "api_registrar_uso", args: { p_key_id: "k1", p_formato: "svg", p_resultado: "ok", p_unidades: 3 } }]);
  });
  it("sin clave ni formato usa null y 'ninguno'", async () => {
    const a = fakeAdmin({}, { api_registrar_uso: () => ({}) });
    await registrarUso(a, null, null, "401", 0);
    expect(a.rpcCalls[0].args).toEqual({ p_key_id: null, p_formato: "ninguno", p_resultado: "401", p_unidades: 0 });
  });
  it("nunca lanza si la RPC falla", async () => {
    await expect(registrarUso(fakeAdmin({}, { api_registrar_uso: () => ({ error: { message: "x" } }) }), "k1", "png", "ok", 1)).resolves.toBeUndefined();
    await expect(registrarUso(fakeAdmin({}, { api_registrar_uso: () => { throw new Error("x"); } }), "k1", "png", "ok", 1)).resolves.toBeUndefined();
  });
});
