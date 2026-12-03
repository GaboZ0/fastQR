import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAdmin } from "../_shared/fake-admin";
import { hashClave } from "../_shared/api/clave";
import { crearCacheEstado, manejar } from "./handler";

const PREFIJO = "a1b2c3d4";
const CLAVE = `fqr_live_${PREFIJO}_${"A".repeat(43)}`;
const URL_SECRETA = "https://ministerio.gob.ar/analitico/EXPEDIENTE-SECRETO-123";
const aHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

interface Opciones {
  revocada?: boolean;
  estado?: string;
  formatos?: string[];
  lote?: boolean;
  cupo?: { permitido: boolean; retry_after: number; alcance: string | null } | "error";
  registrarFalla?: boolean;
  sinClave?: boolean;
}

async function armar(o: Opciones = {}) {
  const hash = "\\x" + aHex(await hashClave(CLAVE));
  const admin = fakeAdmin(
    o.sinClave ? { api_keys: [] } : {
      api_keys: [{
        id: "key-1", prefijo: PREFIJO, hash, revocada_en: o.revocada ? "2026-12-01T00:00:00Z" : null,
        api_clients: { estado: o.estado ?? "activo", formatos_permitidos: o.formatos ?? ["svg", "png", "pdf"], lote_permitido: o.lote ?? true },
      }],
    },
    {
      api_consumir_cupo: () => o.cupo === "error"
        ? { error: { message: "caído" } }
        : { data: [o.cupo ?? { permitido: true, retry_after: 0, alcance: null }] },
      api_registrar_uso: () => (o.registrarFalla ? { error: { message: "x" } } : {}),
      api_estado: () => ({ data: 1 }),
    },
  );
  const reportes: Array<[string, string]> = [];
  const deps = { admin, cacheEstado: crearCacheEstado(), reportar: (c: string, e: string) => { reportes.push([c, e]); } };
  return { admin, deps, reportes };
}

const cuerpoQr = (extra: Record<string, unknown> = {}) => ({ contenido: URL_SECRETA, formato: "svg", estatico: true, ...extra });
function post(ruta: string, cuerpo: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://fastqr.com.ar/functions/v1/api-v1${ruta}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json", ...headers },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
}
const get = (ruta: string, headers: Record<string, string> = {}) =>
  new Request(`https://fastqr.com.ar/functions/v1/api-v1${ruta}`, { headers });

function seguras(r: Response) {
  expect(r.headers.get("Cache-Control")).toBe("no-store");
  expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(r.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
  expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
}

describe("POST /qr: éxito", () => {
  for (const [formato, tipo] of [["svg", "image/svg+xml"], ["png", "image/png"], ["pdf", "application/pdf"]] as const) {
    it(`200 ${formato}`, async () => {
      const { deps, admin } = await armar();
      const r = await manejar(post("/qr", cuerpoQr({ formato })), deps);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Type")).toBe(tipo);
      seguras(r);
      expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(50);
      expect(admin.rpcCalls.map((c) => c.fn)).toEqual(["api_consumir_cupo", "api_registrar_uso"]);
      expect(admin.rpcCalls[1].args).toEqual({ p_key_id: "key-1", p_formato: formato, p_resultado: "ok", p_unidades: 1 });
    });
  }
  it("acepta la ruta sin el prefijo de la función y con barra final", async () => {
    const { deps } = await armar();
    expect((await manejar(new Request("https://x.test/qr/", { method: "POST", headers: { Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json" }, body: JSON.stringify(cuerpoQr()) }), deps)).status).toBe(200);
  });
  it("una falla al registrar el uso no cambia la respuesta", async () => {
    const { deps } = await armar({ registrarFalla: true });
    expect((await manejar(post("/qr", cuerpoQr()), deps)).status).toBe(200);
  });
});

describe("POST /qr: errores del pedido", () => {
  it("400 contenido inválido, sin consumir cupo", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(post("/qr", cuerpoQr({ contenido: "ftp://x.test" })), deps);
    expect(r.status).toBe(400);
    expect((await r.json()).codigo).toBe("CONTENIDO_INVALIDO");
    expect(admin.rpcCalls.some((c) => c.fn === "api_consumir_cupo")).toBe(false);
    expect(admin.rpcCalls.at(-1)?.args.p_resultado).toBe("400");
  });
  it("400 JSON malformado o que no es objeto", async () => {
    const { deps } = await armar();
    for (const c of ["{no es json", "[1,2]", "null"]) {
      const r = await manejar(post("/qr", c), deps);
      expect(r.status).toBe(400);
      expect((await r.json()).codigo).toBe("CUERPO_INVALIDO");
    }
  });
  it("400 con UTF-8 inválido", async () => {
    const { deps } = await armar();
    const r = await manejar(new Request("https://x.test/qr", { method: "POST", headers: { Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json" }, body: Uint8Array.of(0x7b, 0xff, 0x7d) }), deps);
    expect(r.status).toBe(400);
  });
  it("415 sin Content-Type JSON", async () => {
    const { deps } = await armar();
    const r = await manejar(post("/qr", cuerpoQr(), { "Content-Type": "text/plain" }), deps);
    expect(r.status).toBe(415);
    expect((await r.json()).codigo).toBe("TIPO_CONTENIDO_INVALIDO");
  });
  it("413 cuando el cuerpo real supera 64 KB aunque Content-Length mienta", async () => {
    const { deps } = await armar();
    const grande = JSON.stringify(cuerpoQr({ relleno: "x".repeat(70 * 1024) }));
    const r = await manejar(post("/qr", grande, { "Content-Length": "10" }), deps);
    expect(r.status).toBe(413);
    expect((await r.json()).codigo).toBe("CUERPO_DEMASIADO_GRANDE");
  });
  it("413 cuando Content-Length ya declara demasiado", async () => {
    const { deps } = await armar();
    expect((await manejar(post("/qr", cuerpoQr(), { "Content-Length": String(70 * 1024) }), deps)).status).toBe(413);
  });
  it("acepta un cuerpo justo en el límite", async () => {
    const { deps } = await armar();
    const base = JSON.stringify(cuerpoQr({ x: "" }));
    const relleno = "x".repeat(64 * 1024 - base.length);
    const r = await manejar(post("/qr", JSON.stringify(cuerpoQr({ x: relleno }))), deps);
    expect(r.status).toBe(400); // pasa el tope y recién la validación rechaza la clave desconocida
  });
});

describe("autenticación y permisos", () => {
  it("401 sin clave válida no escribe en la base (ni registrarUso ni RPC)", async () => {
    const casos: Array<[string, Opciones, Record<string, string>]> = [
      ["sin cabecera", {}, { Authorization: "" }],
      ["formato inválido", {}, { Authorization: "Bearer cualquier-cosa" }],
      ["clave inexistente", { sinClave: true }, {}],
      ["clave revocada", { revocada: true }, {}],
      ["hash incorrecto", {}, { Authorization: `Bearer fqr_live_${PREFIJO}_${"B".repeat(43)}` }],
    ];
    for (const [nombre, opciones, headers] of casos) {
      const { deps, admin } = await armar(opciones);
      const r = await manejar(post("/qr", cuerpoQr(), headers), deps);
      expect(r.status, nombre).toBe(401);
      expect(admin.rpcCalls, nombre).toEqual([]);
    }
  });
  it("401 en el lote tampoco escribe en la base", async () => {
    const { deps, admin } = await armar({ sinClave: true });
    expect((await manejar(post("/qr/lote", lote([itemLote("a")])), deps)).status).toBe(401);
    expect(admin.rpcCalls).toEqual([]);
  });
  it("clave revocada e inexistente dan exactamente la misma respuesta", async () => {
    const a = await manejar(post("/qr", cuerpoQr()), (await armar({ revocada: true })).deps);
    const b = await manejar(post("/qr", cuerpoQr()), (await armar({ sinClave: true })).deps);
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(await a.text()).toBe(await b.text());
    expect([...a.headers.keys()].sort()).toEqual([...b.headers.keys()].sort());
    expect(a.headers.get("WWW-Authenticate")).toBe(b.headers.get("WWW-Authenticate"));
  });
  it("la clave en la query string no autentica", async () => {
    const { deps } = await armar();
    const r = await manejar(post(`/qr?api_key=${CLAVE}`, cuerpoQr(), { Authorization: "" }), deps);
    expect(r.status).toBe(401);
  });
  it("403 cliente suspendido", async () => {
    const r = await manejar(post("/qr", cuerpoQr()), (await armar({ estado: "suspendido" })).deps);
    expect(r.status).toBe(403);
    expect((await r.json()).codigo).toBe("CLIENTE_SUSPENDIDO");
  });
  it("403 cliente suspendido sí se anota: la clave es válida", async () => {
    const { deps, admin } = await armar({ estado: "suspendido" });
    await manejar(post("/qr", cuerpoQr()), deps);
    expect(admin.rpcCalls).toEqual([{ fn: "api_registrar_uso", args: { p_key_id: "key-1", p_formato: "ninguno", p_resultado: "403", p_unidades: 0 } }]);
  });
  it("403 formato no permitido", async () => {
    const { deps, admin } = await armar({ formatos: ["svg"] });
    const r = await manejar(post("/qr", cuerpoQr({ formato: "png" })), deps);
    expect(r.status).toBe(403);
    expect((await r.json()).codigo).toBe("FORMATO_NO_PERMITIDO");
    expect(admin.rpcCalls.some((c) => c.fn === "api_consumir_cupo")).toBe(false);
  });
});

describe("cupo", () => {
  for (const [alcance, codigo] of [["min", "LIMITE_MINUTO_EXCEDIDO"], ["dia", "LIMITE_DIA_EXCEDIDO"], ["mes", "LIMITE_MES_EXCEDIDO"]] as const) {
    it(`429 ${codigo} con Retry-After`, async () => {
      const { deps } = await armar({ cupo: { permitido: false, retry_after: 37, alcance } });
      const r = await manejar(post("/qr", cuerpoQr()), deps);
      expect(r.status).toBe(429);
      expect(r.headers.get("Retry-After")).toBe("37");
      expect((await r.json()).codigo).toBe(codigo);
    });
  }
  it("422 LOTE_EXCEDE_LIMITE sin Retry-After cuando el pedido nunca podría pasar", async () => {
    const { deps, admin } = await armar({ cupo: { permitido: false, retry_after: 0, alcance: "lote_excede" } });
    const r = await manejar(post("/qr", cuerpoQr()), deps);
    expect(r.status).toBe(422);
    expect(r.headers.get("Retry-After")).toBeNull();
    expect((await r.json()).codigo).toBe("LOTE_EXCEDE_LIMITE");
    expect(admin.rpcCalls.filter((c) => c.fn === "api_consumir_cupo")).toHaveLength(1);
  });
  it("503 genérico si la RPC de cupo falla", async () => {
    const { deps } = await armar({ cupo: "error" });
    const r = await manejar(post("/qr", cuerpoQr()), deps);
    expect(r.status).toBe(503);
    expect((await r.json()).codigo).toBe("SERVICIO_NO_DISPONIBLE");
  });
  it("503 si falla la consulta de la clave", async () => {
    const { deps } = await armar();
    const roto = { from: () => { throw new Error("red"); }, rpc: deps.admin.rpc };
    expect((await manejar(post("/qr", cuerpoQr()), { ...deps, admin: roto })).status).toBe(503);
    expect(deps.admin.rpcCalls).toEqual([]); // sin clave autenticada no se anota nada
  });
  it("clave revocada entre la autenticación y el cupo es 401", async () => {
    const { deps, admin } = await armar({ cupo: { permitido: false, retry_after: 0, alcance: "clave" } });
    const r = await manejar(post("/qr", cuerpoQr()), deps);
    expect(r.status).toBe(401);
    // La clave ya no es válida: solo se pidió el cupo, no se anotó uso.
    expect(admin.rpcCalls.map((c) => c.fn)).toEqual(["api_consumir_cupo"]);
  });
});

describe("ruteo", () => {
  it("404 en rutas desconocidas, sin pedir clave", async () => {
    const { deps } = await armar();
    const r = await manejar(get("/nada", { Authorization: "" }), deps);
    expect(r.status).toBe(404);
    expect((await r.json()).codigo).toBe("RUTA_NO_ENCONTRADA");
    seguras(r);
  });
  it("405 con Allow para métodos incorrectos, incluido OPTIONS (sin CORS)", async () => {
    const { deps } = await armar();
    const g = await manejar(get("/qr"), deps);
    expect(g.status).toBe(405);
    expect(g.headers.get("Allow")).toBe("POST");
    const o = await manejar(new Request("https://x.test/qr", { method: "OPTIONS", headers: { Origin: "https://evil.test" } }), deps);
    expect(o.status).toBe(405);
    expect(o.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const p = await manejar(post("/estado", {}), deps);
    expect(p.status).toBe(405);
    expect(p.headers.get("Allow")).toBe("GET");
  });
  it("GET /estado responde 200 sin clave y 503 si la base no responde", async () => {
    const ok = await manejar(get("/estado"), (await armar()).deps);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ estado: "ok" });
    seguras(ok);
    const { deps } = await armar();
    const caida = { ...deps, admin: { from: deps.admin.from, rpc: async () => ({ data: null, error: { message: "x" } }) } };
    expect((await manejar(get("/estado"), caida)).status).toBe(503);
  });
  it("GET /estado cachea el resultado 15 s y no pega a la base en cada pedido", async () => {
    let ahora = 1_000;
    const { admin, deps } = await armar();
    const conCache = { ...deps, cacheEstado: crearCacheEstado(15_000, () => ahora) };
    for (let i = 0; i < 5; i++) expect((await manejar(get("/estado"), conCache)).status).toBe(200);
    expect(admin.rpcCalls.filter((c) => c.fn === "api_estado")).toHaveLength(1);
    ahora += 14_999;
    await manejar(get("/estado"), conCache);
    expect(admin.rpcCalls.filter((c) => c.fn === "api_estado")).toHaveLength(1);
    ahora += 2;
    await manejar(get("/estado"), conCache);
    expect(admin.rpcCalls.filter((c) => c.fn === "api_estado")).toHaveLength(2);
  });
});

describe("la URL del cliente no sale en ninguna parte", () => {
  const espias: Array<ReturnType<typeof vi.spyOn>> = [];
  const enviados: string[] = [];
  beforeEach(() => {
    enviados.length = 0;
    for (const m of ["log", "info", "warn", "error", "debug"] as const) espias.push(vi.spyOn(console, m).mockImplementation(() => {}));
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "SENTRY_DSN" ? "https://k@o1.ingest.sentry.io/42" : undefined) } });
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: { body: string }) => { enviados.push(init.body); return new Response("ok"); }));
  });
  afterEach(() => { espias.length = 0; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const salidaConsola = () => JSON.stringify(vi.mocked(console.log).mock.calls)
    + JSON.stringify(vi.mocked(console.error).mock.calls) + JSON.stringify(vi.mocked(console.warn).mock.calls)
    + JSON.stringify(vi.mocked(console.info).mock.calls) + JSON.stringify(vi.mocked(console.debug).mock.calls);

  it("un error inesperado del render da 500 genérico y Sentry recibe solo código y etapa", async () => {
    const { admin } = await armar();
    const deps = {
      admin,
      render: () => { throw new Error(`falló al dibujar ${URL_SECRETA}`); },
    };
    const r = await manejar(post("/qr", cuerpoQr()), deps);
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(JSON.parse(texto).codigo).toBe("ERROR_INTERNO");
    expect(texto).not.toContain("SECRETO");
    await new Promise((res) => setTimeout(res, 10));
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toContain("ERROR_INTERNO");
    expect(enviados[0]).toContain("render");
    expect(enviados[0]).not.toContain("SECRETO");
    expect(enviados[0]).not.toContain("ministerio");
    expect(salidaConsola()).not.toContain("SECRETO");
  });

  it("un pedido normal no deja la URL en consola ni en Sentry", async () => {
    const { deps } = await armar();
    const r = await manejar(post("/qr", cuerpoQr({ formato: "png" })), deps);
    expect(r.status).toBe(200);
    expect(salidaConsola()).not.toContain("SECRETO");
    expect(enviados.join("")).not.toContain("SECRETO");
  });

  it("un error de validación tampoco la copia", async () => {
    const { deps } = await armar();
    const r = await manejar(post("/qr", cuerpoQr({ color: "#FFFFFF", fondo: "#FFFFFF" })), deps);
    expect(r.status).toBe(400);
    expect(await r.text()).not.toContain("SECRETO");
    expect(salidaConsola()).not.toContain("SECRETO");
  });
});

const itemLote = (id: string, extra: Record<string, unknown> = {}) => ({ id, ...cuerpoQr(), ...extra });
const lote = (items: unknown[]) => ({ items });
const aBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

describe("POST /qr/lote", () => {
  it("200 con items {id, formato, mime, base64} y un solo pedido de cupo", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b", { formato: "png" }), itemLote("c", { formato: "pdf" })])), deps);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toMatch(/^application\/json/);
    seguras(r);
    const { items } = await r.json();
    expect(items.map((i: { id: string }) => i.id)).toEqual(["a", "b", "c"]);
    expect(items.map((i: { formato: string }) => i.formato)).toEqual(["svg", "png", "pdf"]);
    expect(items.map((i: { mime: string }) => i.mime)).toEqual(["image/svg+xml", "image/png", "application/pdf"]);
    expect(Object.keys(items[0]).sort()).toEqual(["base64", "formato", "id", "mime"]);
    // El primer ítem es idéntico al QR individual.
    const solo = new Uint8Array(await (await manejar(post("/qr", cuerpoQr()), deps)).arrayBuffer());
    expect(items[0].base64).toBe(aBase64(solo));
    const cupos = admin.rpcCalls.filter((c) => c.fn === "api_consumir_cupo");
    expect(cupos[0].args).toEqual({ p_key_id: "key-1", p_pedidos: 1 });
    expect(admin.rpcCalls.find((c) => c.fn === "api_registrar_uso")?.args).toEqual({ p_key_id: "key-1", p_formato: "ninguno", p_resultado: "ok", p_unidades: 3 });
  });
  it("403 LOTE_NO_PERMITIDO sin consumir cupo", async () => {
    const { deps, admin } = await armar({ lote: false });
    const r = await manejar(post("/qr/lote", lote([itemLote("a")])), deps);
    expect(r.status).toBe(403);
    expect((await r.json()).codigo).toBe("LOTE_NO_PERMITIDO");
    expect(admin.rpcCalls.some((c) => c.fn === "api_consumir_cupo")).toBe(false);
  });
  it("400 con el índice del ítem inválido y sin consumir cupo", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b", { contenido: "nope" })])), deps);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ codigo: "CONTENIDO_INVALIDO", indice: 1 });
    expect(admin.rpcCalls.some((c) => c.fn === "api_consumir_cupo")).toBe(false);
  });
  it("400 por más de 50 ítems, ids repetidos o lista vacía", async () => {
    const { deps } = await armar();
    const muchos = Array.from({ length: 51 }, (_, i) => itemLote(`i${i}`));
    expect((await (await manejar(post("/qr/lote", lote(muchos)), deps)).json()).codigo).toBe("LOTE_DEMASIADO_GRANDE");
    expect((await (await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("a")])), deps)).json()).codigo).toBe("ID_DUPLICADO");
    expect((await manejar(post("/qr/lote", lote([])), deps)).status).toBe(400);
  });
  it("acepta 50 ítems", async () => {
    const { deps } = await armar();
    const r = await manejar(post("/qr/lote", lote(Array.from({ length: 50 }, (_, i) => itemLote(`i${i}`)))), deps);
    expect(r.status).toBe(200);
    expect((await r.json()).items).toHaveLength(50);
  });
  it("403 FORMATO_NO_PERMITIDO con índice", async () => {
    const { deps } = await armar({ formatos: ["svg"] });
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b", { formato: "pdf" })])), deps);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ codigo: "FORMATO_NO_PERMITIDO", indice: 1 });
  });
  it("tope de 256 KB: acepta más de 64 KB y rechaza más de 256 KB con 413", async () => {
    const { deps } = await armar();
    const medio = JSON.stringify({ ...lote([itemLote("a")]), relleno: "x".repeat(100 * 1024) });
    expect((await manejar(post("/qr/lote", medio), deps)).status).toBe(400); // pasó el tope; la validación rechaza la clave extra
    const grande = JSON.stringify({ ...lote([itemLote("a")]), relleno: "x".repeat(260 * 1024) });
    expect((await manejar(post("/qr/lote", grande, { "Content-Length": "5" }), deps)).status).toBe(413);
  });
  it("415 sin JSON y 401 sin clave", async () => {
    const { deps } = await armar();
    expect((await manejar(post("/qr/lote", lote([itemLote("a")]), { "Content-Type": "text/plain" }), deps)).status).toBe(415);
    expect((await manejar(post("/qr/lote", lote([itemLote("a")]), { Authorization: "" }), deps)).status).toBe(401);
  });
  it("429 y 503 como en el QR individual", async () => {
    const limite = await manejar(post("/qr/lote", lote([itemLote("a")])), (await armar({ cupo: { permitido: false, retry_after: 5, alcance: "dia" } })).deps);
    expect(limite.status).toBe(429);
    expect(limite.headers.get("Retry-After")).toBe("5");
    expect((await manejar(post("/qr/lote", lote([itemLote("a")])), (await armar({ cupo: "error" })).deps)).status).toBe(503);
  });
  it("si un ítem falla al generarse, falla todo el lote con su índice y sin copiar el error", async () => {
    const { admin } = await armar();
    let n = 0;
    const render = () => { if (n++ === 2) throw new Error(`falló ${URL_SECRETA}`); return { bytes: Uint8Array.of(1), contentType: "image/svg+xml", extension: "svg" as const }; };
    const reportes: string[] = [];
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b"), itemLote("c")])), { admin, render, reportar: (c, e) => { reportes.push(`${c}/${e}`); } });
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(JSON.parse(texto)).toMatchObject({ codigo: "ERROR_INTERNO", indice: 2 });
    expect(texto).not.toContain("SECRETO");
    expect(reportes).toEqual(["ERROR_INTERNO/render"]);
  });
});

describe("GET /openapi.json", () => {
  it("es público y devuelve el documento OpenAPI 3.1", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(get("/openapi.json"), deps);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(r.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect((await r.json()).openapi).toBe("3.1.0");
    expect(admin.rpcCalls).toEqual([]);
  });
  it("es cacheable una hora y las demás respuestas siguen en no-store", async () => {
    const { deps } = await armar();
    const r = await manejar(get("/openapi.json"), deps);
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect((await manejar(get("/estado"), deps)).headers.get("Cache-Control")).toBe("no-store");
  });
  it("se calcula una sola vez: dos pedidos devuelven el mismo documento", async () => {
    const { deps } = await armar();
    expect(await (await manejar(get("/openapi.json"), deps)).text()).toBe(await (await manejar(get("/openapi.json"), deps)).text());
  });
  it("405 con POST", async () => {
    expect((await manejar(post("/openapi.json", {}), (await armar()).deps)).status).toBe(405);
  });
});

describe("orden del pedido: la validación barata va antes del cupo y la matriz se genera una sola vez", () => {
  // Cabe en un QR con L pero no con H, y pasa la validación barata (≤ 2048 caracteres, URL válida).
  const largo = "https://a.com/" + "ñ".repeat(1000);

  it("el contenido que no entra en el QR es 400 pero el cupo ya se consumió y el pedido se anota", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(post("/qr", cuerpoQr({ contenido: largo, correccion: "H" })), deps);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ codigo: "CONTENIDO_DEMASIADO_LARGO", campo: "contenido" });
    expect(admin.rpcCalls.map((c) => c.fn)).toEqual(["api_consumir_cupo", "api_registrar_uso"]);
    expect(admin.rpcCalls[1].args).toMatchObject({ p_resultado: "400", p_unidades: 0 });
  });
  it("en el lote el ítem que no entra falla todo con su índice, ya cobrado", async () => {
    const { deps, admin } = await armar();
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b", { contenido: largo, correccion: "H" })])), deps);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ codigo: "CONTENIDO_DEMASIADO_LARGO", indice: 1 });
    expect(admin.rpcCalls.filter((c) => c.fn === "api_consumir_cupo")).toHaveLength(1);
  });
  it("el render recibe la matriz ya calculada (una por ítem)", async () => {
    const { admin } = await armar();
    const recibidas: Array<{ size: number } | undefined> = [];
    const render = (_p: unknown, matriz?: { size: number }) => { recibidas.push(matriz); return { bytes: Uint8Array.of(1), contentType: "image/svg+xml", extension: "svg" as const }; };
    await manejar(post("/qr", cuerpoQr()), { admin, render });
    await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b")])), { admin, render });
    expect(recibidas).toHaveLength(3);
    for (const m of recibidas) expect(m?.size).toBeGreaterThan(20);
  });
});

describe("presupuesto de CPU del lote y tope de PNG", () => {
  it("503 SERVICIO_NO_DISPONIBLE con Retry-After 5 y sin resultados parciales al pasar 1500 ms", async () => {
    const { admin } = await armar();
    let t = 0;
    const ahora = () => (t += 600);
    const r = await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b"), itemLote("c"), itemLote("d")])), { admin, ahora });
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe("5");
    const cuerpo = await r.json();
    expect(cuerpo.codigo).toBe("SERVICIO_NO_DISPONIBLE");
    expect(cuerpo.items).toBeUndefined();
    expect(admin.rpcCalls.at(-1)?.args).toMatchObject({ p_resultado: "503", p_unidades: 0 });
  });
  it("dentro del presupuesto responde normal", async () => {
    const { admin } = await armar();
    const ahora = () => 0;
    expect((await manejar(post("/qr/lote", lote([itemLote("a"), itemLote("b")])), { admin, ahora })).status).toBe(200);
  });
  it("400 LOTE_DEMASIADO_GRANDE con más de 20 PNG, sin consumir cupo", async () => {
    const { deps, admin } = await armar();
    const items = Array.from({ length: 21 }, (_, i) => itemLote(`i${i}`, { formato: "png" }));
    const r = await manejar(post("/qr/lote", lote(items)), deps);
    expect(r.status).toBe(400);
    const cuerpo = await r.json();
    expect(cuerpo.codigo).toBe("LOTE_DEMASIADO_GRANDE");
    expect(cuerpo.mensaje).toContain("20");
    expect(admin.rpcCalls.some((c) => c.fn === "api_consumir_cupo")).toBe(false);
  });
});
