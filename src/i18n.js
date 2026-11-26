const LANGUAGE_STORAGE_KEY = "fastqr-language";

export function getInitialLanguage() {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch { /* local storage may be unavailable */ }

  const browserLanguages = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language || "",
  ];
  return browserLanguages.some((value) => /^es(?:-|$)/i.test(value)) ? "es" : "en";
}

const messages = {
  es: {
    "brand.tagline": "Generador de códigos QR",
    "nav.tools": "Herramientas principales",
    "nav.generator": "Generador de QR",
    "nav.dynamic": "QR dinámico",
    "nav.shortener": "Acortador de enlaces",
    "language.label": "Seleccionar idioma",
  },
  en: {
    "brand.tagline": "QR code generator",
    "nav.tools": "Main tools",
    "nav.generator": "QR generator",
    "nav.dynamic": "Dynamic QR",
    "nav.shortener": "Link shortener",
    "language.label": "Select language",
  },
};

export function tx(language, spanish, english) { return language === "en" ? english : spanish; }

export function translate(language, key) {
  return messages[language]?.[key] ?? messages.es[key] ?? key;
}
