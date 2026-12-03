import { createHash } from "node:crypto";
import jsQR from "jsqr";
import UPNG from "upng-js";
import { unzlibSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  crearMatriz,
  geometriaPng,
  renderPdf,
  renderPng,
  renderQr,
  renderSvg,
  type Correccion,
  type Matriz,
} from "./qr-render";

const URL_EJEMPLO = "https://fastqr.com.ar/ejemplo?a=1&b=dos#seccion";
const sha256 = (datos: Uint8Array | string) => createHash("sha256").update(datos).digest("hex");
// TextDecoder("latin1") es windows-1252 y deforma 0x80-0x9F: se convierte byte a byte.
const texto = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

function aTexto(m: Matriz): string {
  const filas: string[] = [];
  for (let y = 0; y < m.size; y++) {
    filas.push(Array.from(m.bits.slice(y * m.size, (y + 1) * m.size)).join(""));
  }
  return filas.join("\n");
}

function cuadriculaATexto(cuadricula: boolean[][]): string {
  return cuadricula.map((fila) => fila.map((b) => (b ? 1 : 0)).join("")).join("\n");
}

/** Decodifica un PNG a RGBA y devuelve también las dimensiones. */
function decodificarPng(png: Uint8Array) {
  const img = UPNG.decode(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(img)[0]);
  return { img, rgba, ancho: img.width, alto: img.height };
}

/** Reconstruye la matriz de módulos desde el PNG muestreando el centro de cada módulo. */
function matrizDesdePng(png: Uint8Array, size: number, margen: number, tamanoPx: number): boolean[][] {
  const { rgba, ancho } = decodificarPng(png);
  const { escala, desplazamiento } = geometriaPng(size + margen * 2, tamanoPx);
  const filas: boolean[][] = [];
  for (let y = 0; y < size; y++) {
    const fila: boolean[] = [];
    for (let x = 0; x < size; x++) {
      const px = desplazamiento + (x + margen) * escala + Math.floor(escala / 2);
      const py = desplazamiento + (y + margen) * escala + Math.floor(escala / 2);
      fila.push(rgba[(py * ancho + px) * 4] < 128);
    }
    filas.push(fila);
  }
  return filas;
}

function matrizDesdeSvg(svg: string, size: number, margen: number): boolean[][] {
  const d = /<path[^>]* d="([^"]+)"/.exec(svg)![1];
  const cuadricula = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let i = 0; i < Number(w); i++) cuadricula[Number(y) - margen][Number(x) - margen + i] = true;
  }
  return cuadricula;
}

function matrizDesdePdf(pdf: Uint8Array, size: number, margen: number, mm = 1): boolean[][] {
  const crudo = texto(pdf);
  const inicio = crudo.indexOf("stream\n") + 7;
  const fin = crudo.indexOf("\nendstream");
  const flujo = Uint8Array.from(crudo.slice(inicio, fin), (c) => c.charCodeAt(0));
  const contenido = texto(unzlibSync(flujo));
  const m = (mm * 72) / 25.4;
  const total = size + margen * 2;
  const cuadricula = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const rects = [...contenido.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re f/g)].slice(1); // el primero es el fondo
  for (const [, x, y, w] of rects) {
    const col = Math.round(Number(x) / m) - margen;
    const fila = total - Math.round(Number(y) / m) - 1 - margen;
    for (let i = 0; i < Math.round(Number(w) / m); i++) cuadricula[fila][col + i] = true;
  }
  return cuadricula;
}

describe("crearMatriz", () => {
  it("devuelve una matriz cuadrada de 0/1 con los patrones de posición", () => {
    const m = crearMatriz(URL_EJEMPLO, "M");
    expect(m.bits.length).toBe(m.size * m.size);
    expect((m.size - 17) % 4).toBe(0);
    expect(m.bits[0]).toBe(1); // esquina del patrón de posición superior izquierdo
    expect(new Set(m.bits)).toEqual(new Set([0, 1]));
  });

  it("usa M por defecto y la corrección más alta agranda la matriz", () => {
    const largo = "https://fastqr.com.ar/" + "a".repeat(120);
    expect(aTexto(crearMatriz(largo))).toBe(aTexto(crearMatriz(largo, "M")));
    expect(crearMatriz(largo, "H").size).toBeGreaterThan(crearMatriz(largo, "L").size);
  });

  it("es determinista", () => {
    expect(aTexto(crearMatriz(URL_EJEMPLO, "Q"))).toBe(aTexto(crearMatriz(URL_EJEMPLO, "Q")));
  });

  it("lanza CONTENIDO_DEMASIADO_LARGO si no entra y no incluye el contenido", () => {
    const enorme = "https://x.com/" + "ñ".repeat(2000);
    let error: { codigo?: string; message?: string } = {};
    try {
      crearMatriz(enorme, "H");
    } catch (e) {
      error = e as typeof error;
    }
    expect(error.codigo).toBe("CONTENIDO_DEMASIADO_LARGO");
    expect(error.message).not.toContain("ñññ");
  });
});

describe("geometriaPng", () => {
  it("usa escala entera y centra el sobrante", () => {
    expect(geometriaPng(25, 512)).toEqual({ escala: 20, dimension: 512, desplazamiento: 6 });
  });
  it("nunca reduce la escala por debajo de 1 px por módulo", () => {
    const g = geometriaPng(209, 128);
    expect(g.escala).toBe(1);
    expect(g.dimension).toBe(209);
    expect(g.desplazamiento).toBe(0);
  });
});

describe("renderSvg", () => {
  const m = crearMatriz(URL_EJEMPLO, "M");
  it("tiene un solo path, viewBox en módulos y crispEdges", () => {
    const svg = renderSvg(m, { tamano_px: 300, margen_modulos: 2, color: "#112233", fondo: "#FFEEDD" });
    expect(svg.match(/<path/g)).toHaveLength(1);
    const total = m.size + 4;
    expect(svg).toContain(`viewBox="0 0 ${total} ${total}"`);
    expect(svg).toContain('width="300"');
    expect(svg).toContain('height="300"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('fill="#112233"');
    expect(svg).toContain('fill="#FFEEDD"');
    expect(svg).not.toMatch(/<\?xml|<!--|<script|<text/);
  });
  it("rechaza colores que no sean #RRGGBB (evita inyección)", () => {
    expect(() => renderSvg(m, { color: '"/><script>' })).toThrow();
    expect(() => renderSvg(m, { fondo: "red" })).toThrow();
  });
});

describe("renderPng", () => {
  const m = crearMatriz(URL_EJEMPLO, "M");
  it("es indexado de 1 bit con paleta de 2 colores y pHYs de 300 ppp", () => {
    const png = renderPng(m, { tamano_px: 512, color: "#102030", fondo: "#F0E0D0" });
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const crudo = texto(png);
    const ihdr = crudo.indexOf("IHDR") + 4;
    expect(png[ihdr + 8]).toBe(1); // profundidad
    expect(png[ihdr + 9]).toBe(3); // indexado
    const p = png.slice(crudo.indexOf("pHYs") + 4);
    const vista = new DataView(p.buffer, p.byteOffset);
    expect(vista.getUint32(0)).toBe(11811);
    expect(vista.getUint32(4)).toBe(11811);
    expect(p[8]).toBe(1);
    expect(crudo).not.toContain("tEXt");
    expect(crudo).not.toContain("tIME");
    const plte = png.slice(crudo.indexOf("PLTE") + 4, crudo.indexOf("PLTE") + 10);
    expect(Array.from(plte)).toEqual([0xf0, 0xe0, 0xd0, 0x10, 0x20, 0x30]);
    const { ancho, alto } = decodificarPng(png);
    expect(ancho).toBe(512);
    expect(alto).toBe(512);
  });

  it("es determinista byte a byte", () => {
    expect(sha256(renderPng(m, { tamano_px: 400 }))).toBe(sha256(renderPng(m, { tamano_px: 400 })));
  });

  it("decodifica sin errores aun con la imagen más chica que la matriz", () => {
    expect(() => decodificarPng(renderPng(m, { tamano_px: 128, margen_modulos: 3 }))).not.toThrow();
  });
});

describe("renderPdf", () => {
  const m = crearMatriz(URL_EJEMPLO, "M");
  it("es PDF 1.4 sin fechas ni ID, con xref coherente", () => {
    const pdf = renderPdf(m, { margen_modulos: 1 });
    const crudo = texto(pdf);
    expect(crudo.startsWith("%PDF-1.4")).toBe(true);
    expect(crudo).not.toContain("CreationDate");
    expect(crudo).not.toContain("/ID");
    expect(crudo).not.toContain("/Producer");
    expect(crudo.trimEnd().endsWith("%%EOF")).toBe(true);
    const inicioXref = Number(/startxref\n(\d+)\n/.exec(crudo)![1]);
    expect(crudo.slice(inicioXref, inicioXref + 4)).toBe("xref");
    const offsets = [...crudo.slice(inicioXref).matchAll(/(\d{10}) 00000 n /g)].map((x) => Number(x[1]));
    expect(offsets).toHaveLength(4);
    offsets.forEach((o, i) => expect(crudo.slice(o, o + 7)).toBe(`${i + 1} 0 obj`));
  });
  it("1 mm por módulo por defecto en el MediaBox", () => {
    const crudo = texto(renderPdf(m, { margen_modulos: 0 }));
    const lado = Number(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(crudo)![1]);
    expect(lado).toBeCloseTo((m.size * 72) / 25.4, 2);
  });
  it("es determinista", () => {
    expect(sha256(renderPdf(m, {}))).toBe(sha256(renderPdf(m, {})));
  });
});

describe("consistencia entre formatos", () => {
  for (const correccion of ["L", "M", "Q", "H"] as Correccion[]) {
    it(`PNG, SVG y PDF representan la misma matriz y el PNG se decodifica con jsQR (${correccion})`, () => {
      const m = crearMatriz(URL_EJEMPLO, correccion);
      const margen = 2;
      const tamano = 800;
      const referencia = cuadriculaATexto(
        Array.from({ length: m.size }, (_, y) =>
          Array.from({ length: m.size }, (_, x) => m.bits[y * m.size + x] === 1),
        ),
      );
      const png = renderPng(m, { tamano_px: tamano, margen_modulos: margen });
      expect(cuadriculaATexto(matrizDesdePng(png, m.size, margen, tamano))).toBe(referencia);
      expect(cuadriculaATexto(matrizDesdeSvg(renderSvg(m, { margen_modulos: margen }), m.size, margen))).toBe(referencia);
      expect(cuadriculaATexto(matrizDesdePdf(renderPdf(m, { margen_modulos: margen }), m.size, margen))).toBe(referencia);

      // Decodificación real: con margen 0 se rellenan 4 módulos blancos antes de leer.
      const sinMargen = renderPng(m, { tamano_px: tamano, margen_modulos: 0 });
      const { rgba, ancho, alto } = decodificarPng(sinMargen);
      const { escala } = geometriaPng(m.size, tamano);
      const borde = 4 * escala;
      const W = ancho + borde * 2;
      const H = alto + borde * 2;
      const relleno = new Uint8ClampedArray(W * H * 4).fill(255);
      for (let y = 0; y < alto; y++) {
        relleno.set(rgba.subarray(y * ancho * 4, (y + 1) * ancho * 4), ((y + borde) * W + borde) * 4);
      }
      const resultado = jsQR(relleno, W, H);
      expect(resultado?.data).toBe(URL_EJEMPLO);
    });
  }
});

describe("renderQr", () => {
  const base = { contenido: URL_EJEMPLO };
  it("devuelve tipo, extensión y bytes por formato", () => {
    const svg = renderQr({ ...base, formato: "svg" });
    expect(svg.contentType).toBe("image/svg+xml");
    expect(svg.extension).toBe("svg");
    expect(texto(svg.bytes)).toMatch(/^<svg /);
    const png = renderQr({ ...base, formato: "png" });
    expect(png.contentType).toBe("image/png");
    expect(png.extension).toBe("png");
    const pdf = renderQr({ ...base, formato: "pdf" });
    expect(pdf.contentType).toBe("application/pdf");
    expect(pdf.extension).toBe("pdf");
  });

  it("aplica los valores por defecto (M, margen 0, 512 px, negro sobre blanco)", () => {
    const a = renderQr({ ...base, formato: "svg" });
    const b = renderQr({
      ...base, formato: "svg", correccion: "M", margen_modulos: 0, tamano_px: 512, color: "#000000", fondo: "#FFFFFF",
    });
    expect(texto(a.bytes)).toBe(texto(b.bytes));
  });

  // Huellas de referencia: si cambian, cambió la salida para los clientes (o una dependencia).
  // Fijadas tras verificar la salida (decodificación con jsQR y matrices idénticas). Dependen de la versión de fflate (zlib nivel 9).
  // Cómo regenerarlas: si el cambio es intencional (p. ej. subir fflate o cambiar el nivel de zlib), primero corré
  // la prueba «consistencia entre formatos» (jsQR decodifica y PNG/SVG/PDF dan la misma matriz); recién si pasa,
  // imprimí sha256(renderQr(...).bytes) con los mismos parámetros de abajo, pegá los valores nuevos y avisá a los
  // clientes: la salida deja de ser byte a byte la misma.
  const HUELLAS: Record<string, string> = {
    svg: "4f71ab837f9f850312ae870c9245318b2fc0c6194f28f86e4a67051e45cba838",
    png: "796604baa62ba9d1e2332d1b6c110b472a243171329dea53c9523db7a9bcba9d",
    pdf: "2341cc9d35e31b8a6ec5b401e7efc3819ca2e6676aeed19d66f5fb43d2061707",
  };
  for (const formato of ["svg", "png", "pdf"] as const) {
    it(`huella SHA-256 de referencia (${formato})`, () => {
      const { bytes } = renderQr({ ...base, formato, correccion: "Q", margen_modulos: 1, tamano_px: 600, color: "#112233", fondo: "#F5F5F5" });
      expect(sha256(bytes)).toBe(HUELLAS[formato]);
    });
  }

  it("acepta una matriz precalculada y produce los mismos bytes sin recalcularla", () => {
    for (const formato of ["svg", "png", "pdf"] as const) {
      const p = { ...base, formato, correccion: "Q" as const, margen_modulos: 2, tamano_px: 400 };
      const matriz = crearMatriz(p.contenido, "Q");
      expect(sha256(renderQr(p, matriz).bytes)).toBe(sha256(renderQr(p).bytes));
    }
    // Con matriz precalculada el contenido no se vuelve a codificar (solo se usa la matriz).
    const otra = crearMatriz("https://otra.example/x", "L");
    const r = renderQr({ ...base, formato: "svg" }, otra);
    expect(sha256(r.bytes)).toBe(sha256(renderQr({ contenido: "https://otra.example/x", formato: "svg", correccion: "L" }).bytes));
  });

  it("la misma entrada produce los mismos bytes dos veces", () => {
    for (const formato of ["svg", "png", "pdf"] as const) {
      const p = { ...base, formato, correccion: "H" as const, margen_modulos: 4, tamano_px: 700 };
      expect(sha256(renderQr(p).bytes)).toBe(sha256(renderQr(p).bytes));
    }
  });

  // Peor caso de un lote: nivel H, 1200 caracteres, 2048 px, margen 16. Es una prueba de humo del costo, sin tope
  // de milisegundos (dependería de la máquina del CI): solo comprueba que cada formato termina y devuelve bytes.
  // Medido en una notebook de desarrollo (50 ítems, matriz incluida): PNG ~1600 ms, PDF ~2500 ms, SVG ~770 ms.
  // Con esas cifras el handler limita los lotes con PNG a 20 ítems y corta con 503 al pasar 1500 ms de CPU.
  for (const formato of ["png", "pdf", "svg"] as const) {
    it(`peor caso de un lote: 50 ${formato} de 2048 px, nivel H y 1200 caracteres`, { timeout: 60_000 }, () => {
      const contenido = "https://fastqr.com.ar/" + "a".repeat(1200 - 22);
      let total = 0;
      for (let i = 0; i < 50; i++) {
        const r = renderQr({ contenido: `${contenido}${i}`, formato, correccion: "H", tamano_px: 2048, margen_modulos: 16 });
        expect(r.bytes.length).toBeGreaterThan(100);
        total += r.bytes.length;
      }
      expect(total).toBeGreaterThan(50 * 100);
    });
  }
});
