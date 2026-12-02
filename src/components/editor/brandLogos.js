// Marcas cuyo logo oficial se coloca sin modificar en /public/brand-logos (ver README de esa carpeta).
// Sus normas permiten el logo para promocionar la propia presencia en la plataforma, y prohíben
// sugerir afiliación o respaldo: por eso solo se habilita si el QR apunta a esa marca.
const HOSTS = {
  instagram: ["instagram.com"],
  whatsapp: ["wa.me", "whatsapp.com"],
  facebook: ["facebook.com", "fb.com", "fb.me", "fb.watch"],
  youtube: ["youtube.com", "youtu.be"],
  linkedin: ["linkedin.com", "lnkd.in"],
  telegram: ["t.me", "telegram.me", "telegram.org"]
};

// Tipos de QR de la app que ya son, por definición, de esa marca.
const TYPES = { instagram: "instagram", whatsapp: "whatsapp", facebook: "facebook", youtube: "youtube", linkedin: "linkedin", telegram: "telegram" };

export const OFFICIAL_BRAND_IDS = Object.keys(HOSTS);

export const isOfficialBrandId = (id) => OFFICIAL_BRAND_IDS.includes(id);

function hostnameOf(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function brandLogoAllowed(id, qrType, content) {
  if (!isOfficialBrandId(id)) return true;
  if (TYPES[id] === qrType) return true;
  if (qrType !== "url") return false;
  const host = hostnameOf(content);
  return HOSTS[id].some((domain) => host === domain || host.endsWith(`.${domain}`));
}

// Archivo del logo oficial de cada marca (carpeta public/brand-logos), usado también en los botones de la galería.
export const BRAND_LOGO_FILES = {
  instagram: "/brand-logos/instagram.svg",
  whatsapp: "/brand-logos/whatsapp.svg",
  facebook: "/brand-logos/facebook.png",
  youtube: "/brand-logos/youtube.png",
  linkedin: "/brand-logos/linkedin.png",
  telegram: "/brand-logos/telegram.svg"
};
