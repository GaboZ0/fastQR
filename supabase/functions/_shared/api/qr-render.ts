// Generación de QR para la API cerrada (plan 11). Solo la matriz viene de `qrcode`;
// SVG, PNG y PDF se arman acá, sin fechas, IDs ni metadatos: misma entrada, mismos bytes.
import QRCode from "qrcode";
import { zlibSync } from "fflate";

export type Correccion = "L" | "M" | "Q" | "H";
export type FormatoQr = "svg" | "png" | "pdf";

export interface Matriz {
  size: number;
  /** Fila por fila; 1 = módulo oscuro. */
  bits: Uint8Array;
}

export interface OpcionesRender {
  margen_modulos?: number;
  tamano_px?: number;
  color?: string;
  fondo?: string;
  /** Solo PDF: lado de cada módulo en milímetros. */
  mm_por_modulo?: number;
}

export interface ParametrosQr extends OpcionesRender {
  contenido: string;
  formato: FormatoQr;
  correccion?: Correccion;
}

export interface ResultadoQr {
  bytes: Uint8Array;
  contentType: string;
  extension: FormatoQr;
}

export class QrRenderError extends Error {
  constructor(public readonly codigo: "CONTENIDO_DEMASIADO_LARGO" | "PARAMETRO_INVALIDO") {
    // El mensaje nunca incluye el contenido recibido.
    super(codigo);
    this.name = "QrRenderError";
  }
}

const DEFECTO_TAMANO_PX = 512;
const DEFECTO_COLOR = "#000000";
const DEFECTO_FONDO = "#FFFFFF";
const PPM_300_PPP = 11811; // 300 ppp en píxeles por metro
const PT_POR_MM = 72 / 25.4;
const HEX = /^#[0-9A-Fa-f]{6}$/;
// Nivel de zlib: se mantiene en 9 a propósito. Medido (50 ítems, peor caso 2048 px / H / 1200 caracteres, que incluye
// ~14 ms de matriz por ítem): PNG 1626 ms (nivel 9), 1468 (6), 1374 (3), 1390 (1); el tiempo casi no baja porque el
// costo está en armar la imagen cruda y la matriz, y en cambio el PNG crece (352 KB, 362 KB, 550 KB, 684 KB).
// Con URL típicas pasa lo mismo (130 ms -> 100 ms por 50 ítems, +8 % de tamaño). No justifica cambiar las huellas.
const NIVEL_ZLIB = 9;

export function crearMatriz(contenido: string, correccion: Correccion = "M"): Matriz {
  try {
    const qr = QRCode.create(contenido, { errorCorrectionLevel: correccion });
    return { size: qr.modules.size, bits: Uint8Array.from(qr.modules.data, (b: number) => (b ? 1 : 0)) };
  } catch {
    throw new QrRenderError("CONTENIDO_DEMASIADO_LARGO");
  }
}

function resolver(opciones: OpcionesRender) {
  const margen = opciones.margen_modulos ?? 0;
  const tamano = opciones.tamano_px ?? DEFECTO_TAMANO_PX;
  const color = opciones.color ?? DEFECTO_COLOR;
  const fondo = opciones.fondo ?? DEFECTO_FONDO;
  if (!HEX.test(color) || !HEX.test(fondo) || !Number.isInteger(margen) || margen < 0 || !Number.isInteger(tamano) || tamano < 1) {
    throw new QrRenderError("PARAMETRO_INVALIDO");
  }
  return { margen, tamano, color, fondo };
}

/** Tramos horizontales consecutivos de módulos oscuros: [fila, columna, largo]. */
function tramos(m: Matriz): Array<[number, number, number]> {
  const salida: Array<[number, number, number]> = [];
  for (let y = 0; y < m.size; y++) {
    let x = 0;
    while (x < m.size) {
      if (!m.bits[y * m.size + x]) { x++; continue; }
      const inicio = x;
      while (x < m.size && m.bits[y * m.size + x]) x++;
      salida.push([y, inicio, x - inicio]);
    }
  }
  return salida;
}

export function renderSvg(m: Matriz, opciones: OpcionesRender = {}): string {
  const { margen, tamano, color, fondo } = resolver(opciones);
  const total = m.size + margen * 2;
  const d = tramos(m).map(([y, x, w]) => `M${x + margen} ${y + margen}h${w}v1h-${w}z`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tamano}" height="${tamano}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${fondo}"/><path fill="${color}" d="${d}"/></svg>`;
}

/** Escala entera por módulo (mínimo 1 px) y desplazamiento que centra el QR en `tamanoPx`. */
export function geometriaPng(totalModulos: number, tamanoPx: number) {
  const escala = Math.max(1, Math.floor(tamanoPx / totalModulos));
  const dimension = Math.max(tamanoPx, totalModulos * escala);
  return { escala, dimension, desplazamiento: Math.floor((dimension - totalModulos * escala) / 2) };
}

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(tipo: string, datos: Uint8Array): Uint8Array {
  const salida = new Uint8Array(12 + datos.length);
  const vista = new DataView(salida.buffer);
  vista.setUint32(0, datos.length);
  for (let i = 0; i < 4; i++) salida[4 + i] = tipo.charCodeAt(i);
  salida.set(datos, 8);
  vista.setUint32(8 + datos.length, crc32(salida.subarray(4, 8 + datos.length)));
  return salida;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function unir(partes: Uint8Array[]): Uint8Array {
  const salida = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of partes) { salida.set(p, pos); pos += p.length; }
  return salida;
}

export function renderPng(m: Matriz, opciones: OpcionesRender = {}): Uint8Array {
  const { margen, tamano, color, fondo } = resolver(opciones);
  const total = m.size + margen * 2;
  const { escala, dimension, desplazamiento } = geometriaPng(total, tamano);
  const bytesFila = Math.ceil(dimension / 8);
  const crudo = new Uint8Array((bytesFila + 1) * dimension); // filtro 0 + bits; 0 = fondo
  const colBit = (px: number): number => {
    const mx = Math.floor((px - desplazamiento) / escala) - margen;
    return px >= desplazamiento && mx >= 0 && mx < m.size ? mx : -1;
  };
  const columnas = Array.from({ length: dimension }, (_, px) => colBit(px));
  for (let py = 0; py < dimension; py++) {
    const my = Math.floor((py - desplazamiento) / escala) - margen;
    if (py < desplazamiento || my < 0 || my >= m.size) continue;
    const base = py * (bytesFila + 1) + 1;
    for (let px = 0; px < dimension; px++) {
      const mx = columnas[px];
      if (mx >= 0 && m.bits[my * m.size + mx]) crudo[base + (px >> 3)] |= 0x80 >> (px & 7);
    }
  }
  const ihdr = new Uint8Array(13);
  const vi = new DataView(ihdr.buffer);
  vi.setUint32(0, dimension);
  vi.setUint32(4, dimension);
  ihdr.set([1, 3, 0, 0, 0], 8); // 1 bit, indexado, sin entrelazado
  const phys = new Uint8Array(9);
  const vp = new DataView(phys.buffer);
  vp.setUint32(0, PPM_300_PPP);
  vp.setUint32(4, PPM_300_PPP);
  phys[8] = 1; // metros
  return unir([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk("IHDR", ihdr),
    chunk("PLTE", Uint8Array.from([...rgb(fondo), ...rgb(color)])), // 0 = fondo, 1 = color
    chunk("pHYs", phys),
    chunk("IDAT", zlibSync(crudo, { level: NIVEL_ZLIB })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

const num = (n: number) => String(Math.round(n * 1000) / 1000);
const aBytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const color01 = (hex: string) => rgb(hex).map((v) => num(v / 255)).join(" ");

export function renderPdf(m: Matriz, opciones: OpcionesRender = {}): Uint8Array {
  const { margen, color, fondo } = resolver(opciones);
  const mm = opciones.mm_por_modulo ?? 1;
  if (!(mm > 0) || mm > 100) throw new QrRenderError("PARAMETRO_INVALIDO");
  const total = m.size + margen * 2;
  const modulo = mm * PT_POR_MM;
  const lado = num(total * modulo);
  const lineas = [`${color01(fondo)} rg`, `0 0 ${lado} ${lado} re f`, `${color01(color)} rg`];
  for (const [y, x, w] of tramos(m)) {
    lineas.push(`${num((x + margen) * modulo)} ${num((total - 1 - (y + margen)) * modulo)} ${num(w * modulo)} ${num(modulo)} re f`);
  }
  const flujo = zlibSync(aBytes(lineas.join("\n")), { level: NIVEL_ZLIB });
  const objetos: Uint8Array[] = [
    aBytes("<< /Type /Catalog /Pages 2 0 R >>"),
    aBytes("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    aBytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${lado} ${lado}] /Contents 4 0 R /Resources << >> >>`),
    unir([aBytes(`<< /Length ${flujo.length} /Filter /FlateDecode >>\nstream\n`), flujo, aBytes("\nendstream")]),
  ];
  const partes: Uint8Array[] = [aBytes("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")];
  const offsets: number[] = [];
  let pos = partes[0].length;
  objetos.forEach((cuerpo, i) => {
    offsets.push(pos);
    const obj = unir([aBytes(`${i + 1} 0 obj\n`), cuerpo, aBytes("\nendobj\n")]);
    partes.push(obj);
    pos += obj.length;
  });
  const pad = (n: number) => String(n).padStart(10, "0");
  const xref = `xref\n0 5\n0000000000 65535 f \n${offsets.map((o) => `${pad(o)} 00000 n \n`).join("")}` +
    `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  partes.push(aBytes(xref));
  return unir(partes);
}

const TIPOS: Record<FormatoQr, string> = { svg: "image/svg+xml", png: "image/png", pdf: "application/pdf" };

/** Con `matrizPrecalculada` no se vuelve a codificar el contenido (el handler la genera una sola vez por ítem). */
export function renderQr(p: ParametrosQr, matrizPrecalculada?: Matriz): ResultadoQr {
  const matriz = matrizPrecalculada ?? crearMatriz(p.contenido, p.correccion ?? "M");
  const bytes = p.formato === "svg"
    ? new TextEncoder().encode(renderSvg(matriz, p))
    : p.formato === "png" ? renderPng(matriz, p) : renderPdf(matriz, p);
  return { bytes, contentType: TIPOS[p.formato], extension: p.formato };
}
