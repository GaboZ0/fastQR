import { describe, expect, it } from "vitest";
import {
  catalogoErrores,
  errorDesdeExcepcion,
  reportarErrorApi,
  respuestaError,
  respuestaImagen,
  respuestaJson,
} from "./respuestas";
import { QrRenderError } from "./qr-render";

const ID = "11111111-2222-4333-8444-555555555555";

function comunes(r: Response) {
  expect(r.headers.get("Cache-Control")).toBe("no-store");
  expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(r.headers.get("X-Request-Id")).toBe(ID);
  // API de servidor a servidor: sin CORS.
  expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
}

describe("respuestaError", () => {
  const casos: Array<[Parameters<typeof respuestaError>[0]["codigo"], number]> = [
    ["CONTENIDO_INVALIDO", 400],
    ["CONTENIDO_DEMASIADO_LARGO", 400],
    ["COLOR_SIN_CONTRASTE", 400],
    ["PARAMETRO_INVALIDO", 400],
    ["CUERPO_INVALIDO", 400],
    ["LOTE_DEMASIADO_GRANDE", 400],
    ["ID_DUPLICADO", 400],
    ["NO_AUTORIZADO", 401],
    ["CLIENTE_SUSPENDIDO", 403],
    ["FORMATO_NO_PERMITIDO", 403],
    ["RUTA_NO_ENCONTRADA", 404],
    ["METODO_NO_PERMITIDO", 405],
    ["CUERPO_DEMASIADO_GRANDE", 413],
    ["TIPO_CONTENIDO_INVALIDO", 415],
    ["LOTE_NO_PERMITIDO", 403],
    ["LOTE_EXCEDE_LIMITE", 422],
    ["LIMITE_MINUTO_EXCEDIDO", 429],
    ["LIMITE_DIA_EXCEDIDO", 429],
    ["LIMITE_MES_EXCEDIDO", 429],
    ["ERROR_INTERNO", 500],
    ["SERVICIO_NO_DISPONIBLE", 503],
  ];
  for (const [codigo, status] of casos) {
    it(`${codigo} responde ${status} con {codigo, mensaje} y cabeceras seguras`, async () => {
      const r = respuestaError({ codigo }, ID, status === 429 ? { retryAfter: 30 } : {});
      expect(r.status).toBe(status);
      expect(r.headers.get("Content-Type")).toMatch(/^application\/json/);
      comunes(r);
      const cuerpo = await r.json();
      expect(cuerpo.codigo).toBe(codigo);
      expect(typeof cuerpo.mensaje).toBe("string");
      expect(cuerpo.mensaje.length).toBeGreaterThan(0);
    });
  }

  it("429 incluye Retry-After en segundos enteros (mínimo 1)", () => {
    expect(respuestaError({ codigo: "LIMITE_DIA_EXCEDIDO" }, ID, { retryAfter: 12.3 }).headers.get("Retry-After")).toBe("13");
    expect(respuestaError({ codigo: "LIMITE_MES_EXCEDIDO" }, ID, { retryAfter: 0 }).headers.get("Retry-After")).toBe("1");
    expect(respuestaError({ codigo: "NO_AUTORIZADO" }, ID).headers.get("Retry-After")).toBeNull();
  });

  it("503 lleva Retry-After solo si se pide (presupuesto de CPU); sin pedirlo no", () => {
    expect(respuestaError({ codigo: "SERVICIO_NO_DISPONIBLE" }, ID, { retryAfter: 5 }).headers.get("Retry-After")).toBe("5");
    expect(respuestaError({ codigo: "SERVICIO_NO_DISPONIBLE" }, ID).headers.get("Retry-After")).toBeNull();
  });
  it("422 LOTE_EXCEDE_LIMITE no lleva Retry-After", () => {
    expect(respuestaError({ codigo: "LOTE_EXCEDE_LIMITE" }, ID, { retryAfter: 30 }).headers.get("Retry-After")).toBeNull();
  });

  it("conserva campo e índice y usa el mensaje de validación", async () => {
    const r = respuestaError({ codigo: "CONTENIDO_INVALIDO", mensaje: "Mensaje propio.", campo: "contenido", indice: 3 }, ID);
    expect(await r.json()).toEqual({ codigo: "CONTENIDO_INVALIDO", mensaje: "Mensaje propio.", campo: "contenido", indice: 3 });
  });

  it("405 informa los métodos permitidos", () => {
    expect(respuestaError({ codigo: "METODO_NO_PERMITIDO" }, ID, { allow: "POST" }).headers.get("Allow")).toBe("POST");
  });
});

describe("respuestaImagen y respuestaJson", () => {
  it("devuelve los bytes con tipo, nombre de archivo y cabeceras seguras", async () => {
    const bytes = Uint8Array.of(1, 2, 3);
    const r = respuestaImagen({ bytes, contentType: "image/png", extension: "png" }, ID);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/png");
    expect(r.headers.get("Content-Disposition")).toBe('inline; filename="qr.png"');
    comunes(r);
    expect(Array.from(new Uint8Array(await r.arrayBuffer()))).toEqual([1, 2, 3]);
  });
  it("el SVG lleva Content-Security-Policy restrictiva; PNG y PDF no la necesitan", () => {
    const svg = respuestaImagen({ bytes: Uint8Array.of(1), contentType: "image/svg+xml", extension: "svg" }, ID);
    expect(svg.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    comunes(svg);
    expect(respuestaImagen({ bytes: Uint8Array.of(1), contentType: "image/png", extension: "png" }, ID).headers.get("Content-Security-Policy")).toBeNull();
  });
  it("respuestaJson usa el estado pedido", async () => {
    const r = respuestaJson({ ok: true }, 200, ID);
    comunes(r);
    expect(await r.json()).toEqual({ ok: true });
  });
});

describe("errorDesdeExcepcion", () => {
  it("mapea los errores del render por su código", () => {
    expect(errorDesdeExcepcion(new QrRenderError("CONTENIDO_DEMASIADO_LARGO")).codigo).toBe("CONTENIDO_DEMASIADO_LARGO");
    expect(errorDesdeExcepcion(new QrRenderError("PARAMETRO_INVALIDO")).codigo).toBe("PARAMETRO_INVALIDO");
  });
  it("cualquier otro error es ERROR_INTERNO y nunca copia su mensaje", () => {
    const e = errorDesdeExcepcion(new Error("falló https://ministerio.gob.ar/SECRETO"));
    expect(e.codigo).toBe("ERROR_INTERNO");
    expect(JSON.stringify(e)).not.toContain("SECRETO");
    expect(errorDesdeExcepcion("texto").codigo).toBe("ERROR_INTERNO");
    expect(errorDesdeExcepcion(null).codigo).toBe("ERROR_INTERNO");
  });
});

describe("CODIGOS_API", () => {
  it("lista cada código del catálogo con su estado HTTP", () => {
    const lista = catalogoErrores();
    expect(lista.length).toBe(21);
    expect(lista.find((c) => c.codigo === "SERVICIO_NO_DISPONIBLE")?.status).toBe(503);
    expect(new Set(lista.map((c) => c.codigo)).size).toBe(lista.length);
  });
});

describe("reportarErrorApi", () => {
  it("está exportado (todavía no se usa)", () => {
    expect(typeof reportarErrorApi).toBe("function");
  });
});
