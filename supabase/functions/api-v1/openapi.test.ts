import { describe, expect, it } from "vitest";
import { generarOpenApi } from "../_shared/api/openapi";
import { catalogoErrores } from "../_shared/api/respuestas";
import { MAX_CARACTERES_CONTENIDO, MAX_ITEMS_LOTE } from "../_shared/api/validar";
import { RUTAS_DECLARADAS } from "./handler";

type Json = Record<string, any>;
const doc = generarOpenApi() as Json;
const codigosDe = (nodo: unknown, salida: string[] = []): string[] => {
  if (Array.isArray(nodo)) nodo.forEach((n) => codigosDe(n, salida));
  else if (nodo && typeof nodo === "object") {
    for (const [k, v] of Object.entries(nodo)) {
      if (k === "x-codigos") salida.push(...(v as string[]));
      else codigosDe(v, salida);
    }
  }
  return salida;
};

describe("generarOpenApi: estructura básica", () => {
  it("es OpenAPI 3.1 con info, servidor y seguridad Bearer", () => {
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toMatch(/\S/);
    expect(doc.info.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(doc.servers[0].url).toBe("https://fastqr.com.ar/api/v1");
    expect(doc.components.securitySchemes.claveApi).toMatchObject({ type: "http", scheme: "bearer" });
    expect(doc.security).toEqual([{ claveApi: [] }]);
  });
  it("está en español", () => {
    expect(doc.info.description).toMatch(/estáticos/);
  });
  it("documenta exactamente las rutas y métodos que atiende el handler", () => {
    const real = RUTAS_DECLARADAS.map((r) => `${r.metodo.toLowerCase()} ${r.ruta}`).sort();
    const documentadas = Object.entries(doc.paths as Json)
      .flatMap(([ruta, ops]) => Object.keys(ops as Json).map((m) => `${m} ${ruta}`)).sort();
    expect(documentadas).toEqual(real);
  });
  it("estado y openapi.json no piden autenticación", () => {
    expect(doc.paths["/openapi.json"].get.security).toEqual([]);
    expect(doc.paths["/estado"].get.security).toEqual([]);
    expect(doc.paths["/qr"].post.security).toBeUndefined();
  });
  it("es serializable a JSON y estable", () => {
    expect(JSON.stringify(generarOpenApi())).toBe(JSON.stringify(doc));
  });
});

describe("generarOpenApi: coherencia con los límites y códigos reales", () => {
  const qr = doc.components.schemas.PedidoQr;
  it("los límites coinciden con la validación", () => {
    expect(qr.properties.contenido.maxLength).toBe(MAX_CARACTERES_CONTENIDO);
    expect(qr.properties.tamano_px).toMatchObject({ minimum: 128, maximum: 2048 });
    expect(qr.properties.margen_modulos).toMatchObject({ minimum: 0, maximum: 16 });
    expect(qr.properties.formato.enum).toEqual(["svg", "png", "pdf"]);
    expect(qr.properties.correccion.enum).toEqual(["L", "M", "Q", "H"]);
    expect(qr.properties.estatico.const).toBe(true);
    expect(qr.additionalProperties).toBe(false);
    expect(qr.required).toEqual(["contenido", "formato", "estatico"]);
    expect(doc.components.schemas.PedidoLote.properties.items.maxItems).toBe(MAX_ITEMS_LOTE);
  });
  it("el enum de códigos del esquema Error es el catálogo real", () => {
    expect([...doc.components.schemas.Error.properties.codigo.enum].sort()).toEqual(catalogoErrores().map((c) => c.codigo).sort());
  });
  it("cada código documentado está en el catálogo y bajo su estado HTTP", () => {
    const catalogo = new Map(catalogoErrores().map((c) => [c.codigo as string, c.status]));
    const revisar = (respuestas: Json) => {
      for (const [status, r] of Object.entries(respuestas)) {
        for (const codigo of codigosDe(r)) expect(catalogo.get(codigo), codigo).toBe(Number(status));
      }
    };
    for (const ops of Object.values(doc.paths as Json)) for (const op of Object.values(ops as Json)) revisar(op.responses);
    // Las respuestas reutilizables se llaman R<estado> (R404, R405).
    revisar(Object.fromEntries(Object.entries(doc.components.responses as Json).map(([nombre, r]) => [nombre.slice(1), r])));
  });
  it("todos los códigos del catálogo están documentados en alguna parte", () => {
    const documentados = new Set(codigosDe(doc));
    for (const { codigo } of catalogoErrores()) expect(documentados.has(codigo), codigo).toBe(true);
  });
  it("el 429 documenta Retry-After y los límites por defecto", () => {
    const r429 = doc.paths["/qr"].post.responses["429"];
    expect(r429.headers["Retry-After"]).toBeDefined();
    expect(doc.info.description).toMatch(/9\.000/);
    expect(doc.info.description).toMatch(/60 pedidos por minuto/);
  });
  it("el lote documenta sus códigos propios y el tope de 256 KB", () => {
    const lote = doc.paths["/qr/lote"].post;
    expect(codigosDe(lote.responses["400"])).toEqual(expect.arrayContaining(["LOTE_DEMASIADO_GRANDE", "ID_DUPLICADO"]));
    expect(codigosDe(lote.responses["403"])).toContain("LOTE_NO_PERMITIDO");
    expect(lote.description).toMatch(/256 KB/);
    expect(doc.paths["/qr"].post.description).toMatch(/64 KB/);
  });
  it("documenta el 422 LOTE_EXCEDE_LIMITE sin Retry-After", () => {
    for (const ruta of ["/qr", "/qr/lote"]) {
      const r422 = doc.paths[ruta].post.responses["422"];
      expect(codigosDe(r422)).toEqual(["LOTE_EXCEDE_LIMITE"]);
      expect(r422.headers?.["Retry-After"]).toBeUndefined();
    }
  });
  it("las respuestas 200 de /qr cubren los tres tipos de imagen", () => {
    expect(Object.keys(doc.paths["/qr"].post.responses["200"].content).sort()).toEqual(["application/pdf", "image/png", "image/svg+xml"]);
  });
});
