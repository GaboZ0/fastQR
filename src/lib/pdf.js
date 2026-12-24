// PDF de una página con una sola imagen JPEG centrada, armado a mano: evita sumar una librería para esto.
const POINTS_PER_MM = 72 / 25.4;
const points = (mm) => (mm * POINTS_PER_MM).toFixed(2);

export function buildPdf(jpeg, { width, height, widthMm, heightMm, imageWidthMm = widthMm }) {
  const imageHeightMm = (imageWidthMm * height) / width;
  const content = `q ${points(imageWidthMm)} 0 0 ${points(imageHeightMm)} ${points((widthMm - imageWidthMm) / 2)} ${points((heightMm - imageHeightMm) / 2)} cm /I Do Q`;
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = (chunk) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (...chunks) => {
    offsets.push(size);
    push(`${offsets.length} 0 obj\n`);
    chunks.forEach(push);
    push("\nendobj\n");
  };
  push("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${points(widthMm)} ${points(heightMm)}] /Resources << /XObject << /I 5 0 R >> >> /Contents 4 0 R >>`);
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream");
  const xref = size;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export async function canvasToPdf(canvas, page) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
  if (!blob) throw new Error("jpeg");
  return buildPdf(new Uint8Array(await blob.arrayBuffer()), { width: canvas.width, height: canvas.height, ...page });
}

export async function imageToPdf(blob, page) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  return canvasToPdf(canvas, page);
}
