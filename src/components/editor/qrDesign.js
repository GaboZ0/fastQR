// Utilidades puras del editor de QR: contraste, análisis de legibilidad,
// diseños aleatorios y persistencia de estilos guardados.

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeHex(value, fallback = "#000000") {
  if (typeof value !== "string" || !HEX.test(value.trim())) return fallback;
  const hex = value.trim().slice(1);
  return "#" + (hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex).toLowerCase();
}

function channel(value) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex) {
  const value = normalizeHex(hex).slice(1);
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

// Claves de diseño que se guardan en el historial y en "Mis estilos".
export const DESIGN_KEYS = [
  "color", "qrColorMode", "qrGradientType", "qrGradientColor1", "qrGradientColor2", "qrGradientRotation",
  "backgroundColor", "backgroundMode", "backgroundGradientType", "backgroundGradientColor1",
  "backgroundGradientColor2", "backgroundGradientRotation", "dotStyle", "cornerSquareStyle", "cornerDotStyle",
  "customDotsColorEnabled", "customDotsColor", "customCornerSquareColorEnabled", "customCornerSquareColor",
  "customCornerDotColorEnabled", "customCornerDotColor", "quietZone", "errorCorrectionLevel"
];

/**
 * Evalúa qué tan fácil será escanear el QR con el diseño actual.
 * Devuelve un puntaje (0-100), un nivel y una lista de observaciones accionables.
 */
export function analyzeDesign(design, { hasLogo = false, logoSize = 0, transparentBackground = false, language = "es" } = {}) {
  const en = language === "en";
  const issues = [];
  const fgColors = design.qrColorMode === "gradient"
    ? [design.qrGradientColor1, design.qrGradientColor2]
    : [design.color];
  if (design.customDotsColorEnabled) fgColors.push(design.customDotsColor);
  if (design.customCornerSquareColorEnabled) fgColors.push(design.customCornerSquareColor);
  if (design.customCornerDotColorEnabled) fgColors.push(design.customCornerDotColor);

  const bgColors = transparentBackground
    ? ["#ffffff"]
    : design.backgroundMode === "gradient"
      ? [design.backgroundGradientColor1, design.backgroundGradientColor2]
      : [design.backgroundColor];

  let worst = Infinity;
  let inverted = false;
  for (const fg of fgColors) {
    for (const bg of bgColors) {
      worst = Math.min(worst, contrastRatio(fg, bg));
      if (luminance(fg) > luminance(bg)) inverted = true;
    }
  }

  let score = 100;
  if (worst < 2.2) {
    score -= 60;
    issues.push({ level: "critical", text: en ? "Very low contrast: most phones won't read it. Darken the code or lighten the background." : "Contraste muy bajo: la mayoría de los teléfonos no lo va a leer. Oscurecé el código o aclará el fondo." });
  } else if (worst < 4) {
    score -= 25;
    issues.push({ level: "warning", text: en ? "Fair contrast. It may fail in low light or when printed." : "Contraste justo. Puede fallar con poca luz o al imprimirlo." });
  }
  if (inverted) {
    score -= 15;
    issues.push({ level: "warning", text: en ? "Light code on dark background: some older readers don't support inverted QR codes." : "Código claro sobre fondo oscuro: algunos lectores antiguos no reconocen QR invertidos." });
  }
  if (hasLogo && design.errorCorrectionLevel !== "H") {
    score -= 20;
    issues.push({ level: "warning", text: en ? "With a logo, use error correction H so the covered area can be recovered." : "Con logo, usá corrección H para que el área tapada se pueda recuperar." });
  }
  if (hasLogo && logoSize > 26) {
    score -= 10;
    issues.push({ level: "info", text: en ? "Large logo: reduce it a bit if a phone takes a while to scan." : "Logo grande: reducilo un poco si algún teléfono tarda en escanear." });
  }
  if (Number(design.quietZone) < 12) {
    score -= 8;
    issues.push({ level: "info", text: en ? "Narrow margin: leave white space around the code when printing it." : "Margen angosto: dejá espacio libre alrededor del código al imprimirlo." });
  }
  if (transparentBackground) {
    issues.push({ level: "info", text: en ? "Transparent background: make sure the surface where you place it is light." : "Fondo transparente: asegurate de que la superficie donde lo pongas sea clara." });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= 85 ? "great" : score >= 60 ? "ok" : "risky";
  return { score, level, contrast: Number.isFinite(worst) ? worst : 21, inverted, issues };
}

// Combinaciones con buen contraste (código oscuro sobre fondo claro).
const HARMONIES = [
  ["#0f172a", "#f8fafc"], ["#1e3a8a", "#eff6ff"], ["#7c2d12", "#fff7ed"], ["#14532d", "#f0fdf4"],
  ["#581c87", "#faf5ff"], ["#831843", "#fdf2f8"], ["#134e4a", "#f0fdfa"], ["#3f3f46", "#fafafa"],
  ["#9a3412", "#fffbeb"], ["#1f2937", "#fef3c7"], ["#312e81", "#e0e7ff"], ["#064e3b", "#ecfdf5"]
];
const GRADIENTS = [
  ["#f97316", "#7c3aed"], ["#0ea5e9", "#1e3a8a"], ["#db2777", "#7c2d12"], ["#059669", "#1e3a8a"],
  ["#9333ea", "#be123c"], ["#0f766e", "#1d4ed8"]
];
const DOTS = ["square", "rounded", "dots", "extra-rounded", "classy", "classy-rounded"];
const CORNERS = ["square", "extra-rounded", "dot"];
const CORNER_DOTS = ["square", "extra-rounded", "dot"];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function randomDesign({ allowGradient = false } = {}) {
  const [fg, bg] = pick(HARMONIES);
  const useGradient = allowGradient && Math.random() < 0.45;
  const [g1, g2] = pick(GRADIENTS);
  return {
    color: fg,
    qrColorMode: useGradient ? "gradient" : "solid",
    qrGradientType: Math.random() < 0.7 ? "linear" : "radial",
    qrGradientColor1: g1,
    qrGradientColor2: g2,
    qrGradientRotation: pick(["0", "45", "90", "135"]),
    backgroundColor: bg,
    backgroundMode: "solid",
    dotStyle: pick(DOTS),
    cornerSquareStyle: pick(CORNERS),
    cornerDotStyle: pick(CORNER_DOTS),
    customDotsColorEnabled: false,
    customCornerSquareColorEnabled: false,
    customCornerDotColorEnabled: false,
    quietZone: 16,
    errorCorrectionLevel: "H"
  };
}

const STORAGE_KEY = "fastqr-saved-styles-v1";
export const MAX_SAVED_STYLES = 8;

export function loadSavedStyles() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.id && item.design).slice(0, MAX_SAVED_STYLES) : [];
  } catch {
    return [];
  }
}

export function persistSavedStyles(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_SAVED_STYLES)));
    return true;
  } catch {
    return false;
  }
}

export const COLOR_SWATCHES = [
  "#171717", "#0f172a", "#1e3a8a", "#2563eb", "#0f766e", "#15803d",
  "#ca8a04", "#ea580c", "#dc2626", "#be185d", "#7c3aed", "#ffffff"
];
