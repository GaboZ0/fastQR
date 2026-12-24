// Formatos de QR que se arman a partir de varios campos (correo, SMS, teléfono, ubicación, evento y perfiles).
// `t(es, en)` traduce los mensajes de error al idioma de la interfaz.

const SOCIAL = {
  facebook: { label: "Facebook", host: ["facebook.com", "fb.com", "fb.me"], base: "https://www.facebook.com/", handle: /^[A-Za-z0-9._-]{2,80}$/ },
  youtube: { label: "YouTube", host: ["youtube.com", "youtu.be"], base: "https://www.youtube.com/@", handle: /^[A-Za-z0-9._-]{3,30}$/ },
  tiktok: { label: "TikTok", host: ["tiktok.com"], base: "https://www.tiktok.com/@", handle: /^[A-Za-z0-9._]{2,24}$/ },
  linkedin: { label: "LinkedIn", host: ["linkedin.com", "lnkd.in"], base: "https://www.linkedin.com/in/", handle: /^[A-Za-z0-9_%-]{3,100}$/ },
  telegram: { label: "Telegram", host: ["t.me", "telegram.me"], base: "https://t.me/", handle: /^[A-Za-z0-9_]{5,32}$/ },
  x: { label: "X", host: ["x.com", "twitter.com"], base: "https://x.com/", handle: /^[A-Za-z0-9_]{1,15}$/ }
};

const handleField = { name: "handle", es: "Usuario o enlace del perfil", en: "Username or profile link", placeholder: "@usuario", required: true };

export const TYPE_FIELDS = {
  email: [
    { name: "to", es: "Correo del destinatario", en: "Recipient email", input: "email", placeholder: "hola@ejemplo.com", required: true },
    { name: "subject", es: "Asunto (opcional)", en: "Subject (optional)", placeholder: "Consulta desde el QR" },
    { name: "body", es: "Mensaje (opcional)", en: "Message (optional)", input: "textarea", placeholder: "Hola, quisiera más información…" }
  ],
  sms: [
    { name: "phone", es: "Número de teléfono", en: "Phone number", input: "tel", placeholder: "+54 9 264 123 4567", required: true },
    { name: "message", es: "Mensaje (opcional)", en: "Message (optional)", input: "textarea", placeholder: "Hola, quiero hacer una consulta" }
  ],
  phone: [
    { name: "phone", es: "Número de teléfono", en: "Phone number", input: "tel", placeholder: "+54 9 264 123 4567", required: true }
  ],
  location: [
    { name: "place", es: "Dirección o coordenadas", en: "Address or coordinates", placeholder: "Av. Libertador 123, San Juan  ·  -31.5375, -68.5364", required: true }
  ],
  event: [
    { name: "title", es: "Nombre del evento", en: "Event name", placeholder: "Cumpleaños de Ana", required: true },
    { name: "start", es: "Comienza", en: "Starts", input: "datetime-local", required: true },
    { name: "end", es: "Termina (opcional)", en: "Ends (optional)", input: "datetime-local" },
    { name: "place", es: "Lugar (opcional)", en: "Place (optional)", placeholder: "Salón Central" },
    { name: "description", es: "Descripción (opcional)", en: "Description (optional)", input: "textarea", placeholder: "Detalles del evento" }
  ],
  ...Object.fromEntries(Object.keys(SOCIAL).map((id) => [id, [handleField]]))
};

export const EXTRA_TYPE_IDS = Object.keys(TYPE_FIELDS);
export const isExtraType = (type) => EXTRA_TYPE_IDS.includes(type);

const val = (values, name) => String(values?.[name] ?? "").trim();
const encode = (text) => encodeURIComponent(text);

export function hasRequiredInput(type, values) {
  return (TYPE_FIELDS[type] || []).filter((f) => f.required).every((f) => val(values, f.name));
}

function phoneDigits(raw, t, min = 6) {
  const text = String(raw || "").trim();
  const digits = text.replace(/\D/g, "");
  if (digits.length < min || digits.length > 15) throw new Error(t("Ingresá un número de teléfono válido, con código de país si es de otro país.", "Enter a valid phone number, with country code if it is international."));
  return `${text.startsWith("+") ? "+" : ""}${digits}`;
}

const icsText = (text) => String(text)
  .replace(/\\/g, "\\\\")
  .replace(/\r?\n/g, "\\n")
  .replace(/;/g, "\\;")
  .replace(/,/g, "\\,");
const icsDate = (local) => `${local.replace(/[-:]/g, "")}${local.length === 16 ? "00" : ""}`;

function buildEvent(values, t) {
  const title = val(values, "title");
  const start = val(values, "start");
  const end = val(values, "end");
  if (!title) throw new Error(t("Ingresá el nombre del evento.", "Enter the event name."));
  if (!start) throw new Error(t("Elegí cuándo comienza el evento.", "Pick when the event starts."));
  if (end && end < start) throw new Error(t("El evento no puede terminar antes de empezar.", "The event cannot end before it starts."));
  const place = val(values, "place");
  const description = val(values, "description");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT",
    `SUMMARY:${icsText(title)}`, `DTSTART:${icsDate(start)}`,
    end ? `DTEND:${icsDate(end)}` : "",
    place ? `LOCATION:${icsText(place)}` : "",
    description ? `DESCRIPTION:${icsText(description)}` : "",
    "END:VEVENT", "END:VCALENDAR"
  ].filter(Boolean).join("\r\n");
}

function buildSocial(type, values, t) {
  const network = SOCIAL[type];
  const typed = val(values, "handle");
  // "facebook.com/mipagina" vale igual que con https://
  const raw = /^[\w.-]+\.[a-z]+\//i.test(typed) ? `https://${typed}` : typed;
  const invalid = new Error(t(`Ingresá un usuario o enlace válido de ${network.label}.`, `Enter a valid ${network.label} username or link.`));
  if (/^https?:\/\//i.test(raw)) {
    let url;
    try { url = new URL(raw); } catch { throw invalid; }
    const host = url.hostname.toLowerCase();
    if (!network.host.some((domain) => host === domain || host.endsWith(`.${domain}`))) throw invalid;
    return url.href;
  }
  const handle = raw.replace(/^@/, "");
  if (!network.handle.test(handle)) throw invalid;
  return `${network.base}${handle}`;
}

export function buildQrData(type, values, t = (es) => es) {
  if (type === "email") {
    const to = val(values, "to");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) throw new Error(t("Ingresá un correo electrónico válido.", "Enter a valid email address."));
    const params = [["subject", val(values, "subject")], ["body", val(values, "body")]]
      .filter(([, value]) => value).map(([key, value]) => `${key}=${encode(value)}`);
    return `mailto:${to}${params.length ? `?${params.join("&")}` : ""}`;
  }
  if (type === "sms") {
    const message = val(values, "message");
    return `SMSTO:${phoneDigits(values?.phone, t)}:${message}`;
  }
  if (type === "phone") return `tel:${phoneDigits(values?.phone, t)}`;
  if (type === "location") {
    const place = val(values, "place");
    if (!place) throw new Error(t("Ingresá una dirección o coordenadas.", "Enter an address or coordinates."));
    return `https://www.google.com/maps/search/?api=1&query=${encode(place)}`;
  }
  if (type === "event") return buildEvent(values, t);
  if (SOCIAL[type]) return buildSocial(type, values, t);
  throw new Error(t("Tipo de QR no soportado.", "Unsupported QR type."));
}

const LABELS = { email: "Correo", sms: "SMS", phone: "Teléfono", location: "Ubicación", event: "Evento", ...Object.fromEntries(Object.entries(SOCIAL).map(([id, n]) => [id, n.label])) };
const MAIN_FIELD = { email: "to", sms: "phone", phone: "phone", location: "place", event: "title" };

export function historyLabel(type, values) {
  return `${LABELS[type] || type} ${val(values, MAIN_FIELD[type] || "handle")}`.trim().slice(0, 100);
}

// Enlace web: agrega https:// si falta y rechaza lo que no sea un sitio (correos, javascript:, hosts sin punto).
export function normalizeWebUrl(value) {
  const text = String(value || "").trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || url.username || url.password) throw new Error("URL");
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
}

// Chat de WhatsApp con mensaje opcional. También acepta un enlace wa.me ya armado (así se guarda en el historial).
export function whatsappLink(value, message = "") {
  const text = String(value || "").trim();
  if (/^https:\/\/wa\.me\/\d{8,15}(\?text=\S*)?$/i.test(text)) return text;
  const phone = text.replace(/\D/g, "");
  if (phone.length < 8 || phone.length > 15) return "";
  const body = String(message || "").trim();
  return `https://wa.me/${phone}${body ? `?text=${encode(body)}` : ""}`;
}

// Inversa de whatsappLink, para volver a editar un chat guardado. Devuelve null si no es un enlace wa.me.
export function splitWhatsappLink(link) {
  const match = /^https:\/\/wa\.me\/(\d{8,15})(?:\?text=(\S*))?$/i.exec(String(link || "").trim());
  if (!match) return null;
  try { return { phone: match[1], message: decodeURIComponent(match[2] || "") }; }
  catch { return null; }
}
