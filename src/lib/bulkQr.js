// Generación masiva de QR estáticos en el navegador: nada se sube ni se guarda.
// QRCodeStyling se importa de forma estática (ya está en el bundle del generador);
// jszip se carga recién al generar, así no pesa en la carga inicial.
import QRCodeStyling from "qr-code-styling";
import { buildIndexCsv } from "./bulkCsv";

export const BULK_ZIP_NAME = "fastqr-qr-masivos.zip";
const QR_SIZE = 1024;
const BATCH_SIZE = 4;

const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

async function renderPng(qr, url) {
  qr.update({ data: url });
  const blob = await qr.getRawData("png");
  if (!blob) throw new Error("QR_RENDER_FAILED");
  return blob;
}

/**
 * Genera un PNG de 1024x1024 por fila y los empaqueta en un ZIP con indice.csv.
 * @param {{ name: string, url: string }[]} rows
 * @param {{ color?: string, background?: string, onProgress?: (done: number, total: number) => void, signal?: AbortSignal }} [options]
 * @returns {Promise<Blob>}
 */
export async function generateBulkZip(rows, { color = "#171717", background = "#ffffff", onProgress, signal } = {}) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const qr = new QRCodeStyling({
    width: QR_SIZE,
    height: QR_SIZE,
    type: "canvas",
    data: rows[0]?.url ?? "",
    margin: 16,
    qrOptions: { errorCorrectionLevel: "Q" },
    dotsOptions: { color, type: "square" },
    cornersSquareOptions: { color, type: "square" },
    cornersDotOptions: { color, type: "square" },
    backgroundOptions: { color: background },
  });

  const index = [];
  onProgress?.(0, rows.length);
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    if (signal?.aborted) throw new DOMException("Cancelado", "AbortError");
    const batch = rows.slice(start, start + BATCH_SIZE);
    // Se renderiza de a uno (el mismo lienzo) y se cede el hilo entre lotes.
    for (const row of batch) {
      const file = `${row.name}.png`;
      zip.file(file, await renderPng(qr, row.url));
      index.push({ file, url: row.url });
    }
    onProgress?.(Math.min(start + BATCH_SIZE, rows.length), rows.length);
    await yieldToBrowser();
  }
  zip.file("indice.csv", buildIndexCsv(index));
  return zip.generateAsync({ type: "blob" });
}

// Descarga un Blob con un enlace temporal y libera el object URL.
export function downloadBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
