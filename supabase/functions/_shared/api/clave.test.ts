import { describe, expect, it } from "vitest";
import { fakeAdmin } from "../fake-admin";
import { autenticar, compararConstante, hashClave, parsearClave } from "./clave";

const PREFIJO = "a1b2c3d4";
const SECRETO = "A".repeat(20) + "_-" + "b".repeat(21); // 43 caracteres base64url
const CLAVE = `fqr_live_${PREFIJO}_${SECRETO}`;

const aHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

async function admin(over: { revocada?: string | null; estado?: string; hash?: string } = {}) {
  const hash = over.hash ?? "\\x" + aHex(await hashClave(CLAVE));
  return fakeAdmin({
    api_keys: [{
      id: "key-1", prefijo: PREFIJO, hash, revocada_en: over.revocada ?? null,
      api_clients: { estado: over.estado ?? "activo", formatos_permitidos: ["svg", "png"], lote_permitido: true },
    }],
  });
}
const pedido = (headers: Record<string, string> = {}, url = "https://www.fastqr.com.ar/api/v1/qr") =>
  new Request(url, { method: "POST", headers });

describe("parsearClave", () => {
  it("separa prefijo y clave completa", () => {
    expect(parsearClave(`Bearer ${CLAVE}`)).toEqual({ prefijo: PREFIJO, clave: CLAVE });
  });
  it("el secreto puede contener guiones bajos sin romper el prefijo", () => {
    const c = `fqr_live_${PREFIJO}_${"_".repeat(43)}`;
    expect(parsearClave(`Bearer ${c}`)?.prefijo).toBe(PREFIJO);
  });
  it("rechaza lo mal formado", () => {
    for (const v of [
      null, "", CLAVE, `Basic ${CLAVE}`, `Bearer`, `Bearer  ${CLAVE}`, `Bearer ${CLAVE} `, `Bearer ${CLAVE}x`,
      `Bearer fqr_test_${PREFIJO}_${SECRETO}`, `Bearer fqr_live_${PREFIJO.toUpperCase()}_${SECRETO}`,
      `Bearer fqr_live_a1b2c3_${SECRETO}`, `Bearer fqr_live_${PREFIJO}_${SECRETO.slice(1)}`,
      `Bearer fqr_live_${PREFIJO}_${SECRETO.slice(1)}+`, `Bearer fqr_live_${PREFIJO}`,
    ]) expect(parsearClave(v)).toBeNull();
  });
});

describe("hashClave y compararConstante", () => {
  it("SHA-256 del texto UTF-8 de la clave completa", async () => {
    const h = await hashClave("abc");
    expect(aHex(h)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("compara bytes", () => {
    expect(compararConstante(Uint8Array.of(1, 2), Uint8Array.of(1, 2))).toBe(true);
    expect(compararConstante(Uint8Array.of(1, 2), Uint8Array.of(1, 3))).toBe(false);
    expect(compararConstante(Uint8Array.of(1, 2), Uint8Array.of(1))).toBe(false);
  });
});

describe("autenticar", () => {
  it("acepta la clave vigente y devuelve lo que el handler necesita", async () => {
    const r = await autenticar(await admin(), pedido({ Authorization: `Bearer ${CLAVE}` }));
    expect(r).toEqual({ ok: true, cliente: { keyId: "key-1", formatos: ["svg", "png"], lotePermitido: true } });
  });
  it("clave inexistente, mal formada, revocada o con hash distinto dan el mismo 401", async () => {
    const otra = `fqr_live_${PREFIJO}_${"Z".repeat(43)}`;
    const casos: Array<[Awaited<ReturnType<typeof admin>>, Record<string, string>]> = [
      [await admin(), { Authorization: `Bearer fqr_live_ffffffff_${SECRETO}` }],
      [await admin(), { Authorization: "Bearer basura" }],
      [await admin(), {}],
      [await admin({ revocada: "2026-12-01T00:00:00Z" }), { Authorization: `Bearer ${CLAVE}` }],
      [await admin(), { Authorization: `Bearer ${otra}` }],
    ];
    for (const [a, h] of casos) {
      expect(await autenticar(a, pedido(h))).toEqual({ ok: false, error: { codigo: "NO_AUTORIZADO" } });
    }
  });
  it("ignora la clave en la query string y en otras cabeceras", async () => {
    const a = await admin();
    expect((await autenticar(a, pedido({}, `https://x.test/api/v1/qr?api_key=${CLAVE}&authorization=${CLAVE}`))).ok).toBe(false);
    expect((await autenticar(a, pedido({ "X-Api-Key": CLAVE, "X-Authorization": `Bearer ${CLAVE}` }))).ok).toBe(false);
  });
  it("cliente suspendido con clave correcta da 403", async () => {
    const r = await autenticar(await admin({ estado: "suspendido" }), pedido({ Authorization: `Bearer ${CLAVE}` }));
    expect(r).toEqual({ ok: false, error: { codigo: "CLIENTE_SUSPENDIDO" }, keyId: "key-1" });
  });
  it("cliente suspendido con clave incorrecta no revela el estado: 401", async () => {
    const r = await autenticar(await admin({ estado: "suspendido" }), pedido({ Authorization: `Bearer fqr_live_${PREFIJO}_${"Z".repeat(43)}` }));
    expect(r).toEqual({ ok: false, error: { codigo: "NO_AUTORIZADO" } });
  });
  it("hash guardado con formato inválido es 401", async () => {
    const r = await autenticar(await admin({ hash: "\\x1234" }), pedido({ Authorization: `Bearer ${CLAVE}` }));
    expect(r).toEqual({ ok: false, error: { codigo: "NO_AUTORIZADO" } });
  });
  it("si la consulta falla o lanza responde 503", async () => {
    const roto = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: { message: "x" } }) }) }) }) };
    expect(await autenticar(roto as never, pedido({ Authorization: `Bearer ${CLAVE}` }))).toEqual({ ok: false, error: { codigo: "SERVICIO_NO_DISPONIBLE" } });
    const lanza = { from: () => { throw new Error("red"); } };
    expect(await autenticar(lanza as never, pedido({ Authorization: `Bearer ${CLAVE}` }))).toEqual({ ok: false, error: { codigo: "SERVICIO_NO_DISPONIBLE" } });
  });
});
