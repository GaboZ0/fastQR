import { tx } from "../i18n";
import { contrastRatio } from "../components/editor/qrDesign";

// Cartel A4 a 300 dpi. A5 y A6 tienen la misma proporción: alcanza con un solo dibujo.
export const POSTER_WIDTH = 2480;
export const POSTER_HEIGHT = 3508;
export const PAPER_SIZES = {
  a4: { widthMm: 210, heightMm: 297 },
  a5: { widthMm: 148, heightMm: 210 },
  a6: { widthMm: 105, heightMm: 148 }
};

// Textos sugeridos según lo que comparte el QR.
export function suggestPoster(type, language, { wifiName = "" } = {}) {
  const l = (es, en) => tx(language, es, en);
  const scan = l("Escaneá el código con la cámara de tu celular", "Scan the code with your phone camera");
  const social = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", youtube: "YouTube", telegram: "Telegram", x: "X" }[type];
  if (social) return { title: l(`Seguinos en ${social}`, `Follow us on ${social}`), subtitle: scan };
  const titles = {
    whatsapp: l("Escribinos por WhatsApp", "Message us on WhatsApp"),
    wifi: l("Wi-Fi gratis", "Free Wi-Fi"),
    pdf: l("Mirá nuestro catálogo", "See our catalog"),
    vcard: l("Guardá nuestro contacto", "Save our contact"),
    email: l("Escribinos", "Email us"),
    sms: l("Mandanos un mensaje", "Text us"),
    phone: l("Llamanos", "Call us"),
    location: l("Cómo llegar", "Get directions"),
    event: l("Agendá la fecha", "Save the date"),
    text: l("Escaneá para leer", "Scan to read")
  };
  return {
    title: titles[type] || l("Visitá nuestra web", "Visit our website"),
    subtitle: type === "wifi" && wifiName.trim() ? l(`Red: ${wifiName.trim()}. Escaneá para conectarte`, `Network: ${wifiName.trim()}. Scan to connect`) : scan
  };
}

// Parte el texto en renglones que entren en `maxWidth`. `measure(texto)` devuelve el ancho.
export function wrapText(text, maxWidth, measure) {
  const lines = [];
  for (const word of String(text).trim().split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && measure(`${last} ${word}`) <= maxWidth) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// Achica la letra hasta que el texto entre en los renglones permitidos.
function fitText(context, text, { weight, size, min, maxLines, maxWidth }) {
  for (let current = size; ; current -= 6) {
    context.font = `${weight} ${current}px Inter, system-ui, sans-serif`;
    const lines = wrapText(text, maxWidth, (value) => context.measureText(value).width);
    const fits = lines.length <= maxLines && lines.every((line) => context.measureText(line).width <= maxWidth);
    if (!fits && current > min) continue;
    // Renglones parejos: angosta la caja mientras no haga falta un renglón más (evita una palabra suelta abajo).
    let best = lines;
    for (let width = maxWidth - 40; width > maxWidth / 2; width -= 40) {
      const narrower = wrapText(text, width, (value) => context.measureText(value).width);
      if (narrower.length > lines.length || narrower.some((line) => context.measureText(line).width > width)) break;
      best = narrower;
    }
    return { lines: best.slice(0, maxLines), size: current };
  }
}

export function drawPoster(canvas, qrImage, { title, subtitle, accent = "" }) {
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const context = canvas.getContext("2d");
  const background = accent || "#ffffff";
  context.fillStyle = background;
  context.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  const ink = contrastRatio("#ffffff", background) >= 4.5 ? "#ffffff" : "#171717";
  const maxWidth = POSTER_WIDTH - 400;
  const heading = fitText(context, title, { weight: 800, size: 260, min: 110, maxLines: 3, maxWidth });
  const headingFont = context.font;
  const caption = fitText(context, subtitle, { weight: 500, size: 104, min: 56, maxLines: 3, maxWidth });
  const captionFont = context.font;

  // Título, QR y bajada forman un bloque centrado en la hoja.
  const card = 1560;
  const gap = 170;
  const headingLine = heading.size * 1.1;
  const captionLine = caption.size * 1.35;
  const headingHeight = heading.lines.length ? heading.lines.length * headingLine + gap : 0;
  const captionHeight = caption.lines.length ? caption.lines.length * captionLine + gap : 0;
  let y = (POSTER_HEIGHT - headingHeight - card - captionHeight) / 2;

  context.fillStyle = ink;
  context.textAlign = "center";
  context.textBaseline = "top";
  context.font = headingFont;
  heading.lines.forEach((line, index) => context.fillText(line, POSTER_WIDTH / 2, y + index * headingLine));
  y += headingHeight;

  const padding = accent ? 60 : 0;
  if (accent) {
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.roundRect((POSTER_WIDTH - card) / 2, y, card, card, 72);
    context.fill();
  }
  context.imageSmoothingEnabled = true;
  context.drawImage(qrImage, (POSTER_WIDTH - card) / 2 + padding, y + padding, card - padding * 2, card - padding * 2);
  y += card + gap;

  context.fillStyle = ink;
  context.font = captionFont;
  caption.lines.forEach((line, index) => context.fillText(line, POSTER_WIDTH / 2, y + index * captionLine));
}
