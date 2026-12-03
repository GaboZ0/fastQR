// Plantillas por rubro: mismo formato que los presets de QrPresetGallery (colores y estilo),
// más el tipo de contenido que conviene sugerir. No llevan logos de marca: los logos oficiales
// siguen rigiéndose solo por brandLogoAllowed.
export const RUBRO_PRESETS = [
  {
    id: "menu-restaurante", es: "Menú de restaurante", en: "Restaurant menu",
    rubro: { es: "Gastronomía", en: "Food service" },
    suggestedType: "url", icon: "menu",
    color: "#7c2d12", background: "#fff7ed", dots: "rounded", corners: "extra-rounded", cornerDots: "dot"
  },
  {
    id: "tarjeta-contacto", es: "Tarjeta de contacto", en: "Contact card",
    rubro: { es: "Profesionales y comercios", en: "Professionals and shops" },
    suggestedType: "vcard", icon: "contact",
    color: "#1e3a8a", background: "#eff6ff", dots: "classy-rounded", corners: "extra-rounded", cornerDots: "dot"
  },
  {
    id: "wifi-local", es: "Wi-Fi para locales", en: "Wi-Fi for venues",
    rubro: { es: "Locales y hoteles", en: "Venues and hotels" },
    suggestedType: "wifi", icon: "wifi",
    color: "#134e4a", background: "#f0fdfa", dots: "dots", corners: "extra-rounded", cornerDots: "extra-rounded"
  }
];

export const rubroPresetById = (id) => RUBRO_PRESETS.find((p) => p.id === id) || null;

/**
 * Devuelve el tipo de QR a sugerir al aplicar una plantilla, o null si no hay que tocar nada.
 * Solo cambia de tipo con el formulario vacío, para no borrar lo que la persona ya escribió.
 */
export function shouldSuggestType(preset, { qrType, content = "", wifiName = "", wifiPassword = "", vcardName = "", vcardPhone = "", vcardEmail = "", vcardOrganization = "", extra = {} } = {}) {
  const type = preset?.suggestedType;
  if (!type || type === qrType) return null;
  // changeType vacía todos estos campos: si hay algo cargado en cualquiera, no se cambia el tipo.
  const typed = [content, wifiName, wifiPassword, vcardName, vcardPhone, vcardEmail, vcardOrganization, ...Object.values(extra || {})];
  if (typed.some((value) => String(value ?? "").trim())) return null;
  return type;
}
