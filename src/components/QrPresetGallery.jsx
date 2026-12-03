import { useState } from "react";
import {
  Check, Sparkles, Lock, Palette, Camera, MessageCircle, Users, Play, Music2, Globe, Mail, MapPin, Wifi,
  Phone, Contact, ShoppingBag, Utensils, CalendarDays, Star, Briefcase, Send
} from "lucide-react";
import { tx, translateText } from "../i18n";
import { RUBRO_PRESETS } from "./editor/rubroTemplates";
import { BRAND_LOGO_FILES, brandLogoAllowed, isOfficialBrandId } from "./editor/brandLogos";

const presets = [
  { id: "brand", es: "Marca moderna", en: "Modern brand", color: "#171717", background: "#ffffff", dots: "rounded", corners: "extra-rounded", cornerDots: "dot" },
  { id: "sunset", es: "Atardecer", en: "Sunset", color: "#c2410c", background: "#fff7ed", dots: "dots", corners: "extra-rounded", cornerDots: "dot" },
  { id: "ocean", es: "Azul océano", en: "Ocean blue", color: "#075985", background: "#f0f9ff", dots: "classy-rounded", corners: "extra-rounded", cornerDots: "dot" },
  { id: "forest", es: "Verde natural", en: "Forest", color: "#166534", background: "#f0fdf4", dots: "rounded", corners: "square", cornerDots: "square" },
  { id: "violet", es: "Violeta creativo", en: "Creative violet", color: "#6d28d9", background: "#faf5ff", dots: "classy", corners: "extra-rounded", cornerDots: "dot" },
  { id: "rose", es: "Rosa elegante", en: "Elegant rose", color: "#be185d", background: "#fff1f2", dots: "dots", corners: "dot", cornerDots: "dot" },
  { id: "midnight", es: "Negro premium", en: "Premium black", color: "#111827", background: "#f9fafb", dots: "extra-rounded", corners: "square", cornerDots: "square" },
  { id: "citrus", es: "Cítrico", en: "Citrus", color: "#365314", background: "#f7fee7", dots: "classy-rounded", corners: "extra-rounded", cornerDots: "dot" },
  { id: "classic", es: "Clásico", en: "Classic", color: "#000000", background: "#ffffff", dots: "square", corners: "square", cornerDots: "square" },
  { id: "kraft", es: "Papel kraft", en: "Kraft paper", color: "#422006", background: "#fef3c7", dots: "rounded", corners: "extra-rounded", cornerDots: "square" },
  { id: "indigo", es: "Índigo", en: "Indigo", color: "#312e81", background: "#eef2ff", dots: "extra-rounded", corners: "dot", cornerDots: "dot" },
  { id: "teal", es: "Turquesa", en: "Teal", color: "#115e59", background: "#f0fdfa", dots: "dots", corners: "extra-rounded", cornerDots: "extra-rounded" }
];

// Símbolos listos para el centro del QR. Si colocás el logo oficial de una
// marca en /public/brand-logos/<id>.svg (o .png), fastqr lo usa automáticamente.
const logoItems = [
  { id: "instagram", name: "Instagram", Icon: Camera, color: "#d6249f" },
  { id: "whatsapp", name: "WhatsApp", Icon: MessageCircle, color: "#25d366" },
  { id: "facebook", name: "Facebook", Icon: Users, color: "#1877f2" },
  { id: "youtube", name: "YouTube", Icon: Play, color: "#ff0000" },
  { id: "tiktok", name: "TikTok", Icon: Music2, color: "#111111" },
  { id: "telegram", name: "Telegram", Icon: Send, color: "#229ed9" },
  { id: "linkedin", name: "LinkedIn", Icon: Briefcase, color: "#0a66c2" },
  { id: "website", es: "Sitio web", en: "Website", Icon: Globe, color: "#2563eb" },
  { id: "email", es: "Correo", en: "Email", Icon: Mail, color: "#475569" },
  { id: "phone", es: "Teléfono", en: "Phone", Icon: Phone, color: "#16a34a" },
  { id: "location", es: "Ubicación", en: "Location", Icon: MapPin, color: "#ea580c" },
  { id: "wifi", name: "Wi-Fi", Icon: Wifi, color: "#0f766e" },
  { id: "shop", es: "Tienda", en: "Shop", Icon: ShoppingBag, color: "#9333ea" },
  { id: "menu", es: "Menú", en: "Menu", Icon: Utensils, color: "#b45309" },
  { id: "event", es: "Evento", en: "Event", Icon: CalendarDays, color: "#db2777" },
  { id: "review", es: "Reseñas", en: "Reviews", Icon: Star, color: "#eab308" }
];

const badgeStyles = [
  { id: "color", es: "Color", en: "Color" },
  { id: "light", es: "Claro", en: "Light" },
  { id: "dark", es: "Oscuro", en: "Dark" }
];

function badgeSvg(iconMarkup, accent, style) {
  const bg = style === "color" ? accent : style === "dark" ? "#111111" : "#ffffff";
  const fg = style === "light" ? accent : "#ffffff";
  const ring = style === "light" ? `<circle cx="128" cy="128" r="104" fill="none" stroke="${accent}" stroke-opacity=".18" stroke-width="6"/>` : "";
  const inner = iconMarkup
    .replace(/<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">`
    + `<circle cx="128" cy="128" r="110" fill="${bg}"/>${ring}`
    + `<g transform="translate(62 62) scale(5.5)" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`
    + `</svg>`;
}

const toDataUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

async function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function findOfficialLogo(id) {
  for (const ext of ["svg", "png"]) {
    try {
      const response = await fetch(`/brand-logos/${id}.${ext}`, { cache: "force-cache" });
      const type = response.headers.get("content-type") || "";
      if (response.ok && type.startsWith("image/")) return await readBlobAsDataUrl(await response.blob());
    } catch {
      // Sin logo oficial: se usa el símbolo generado.
    }
  }
  return null;
}

const RUBRO_ICONS = { menu: Utensils, contact: Contact, wifi: Wifi };

// Vista previa vectorial de las plantillas por rubro (no tienen miniatura .webp).
function RubroArt({ preset, label }) {
  const Icon = RUBRO_ICONS[preset.icon] || Palette;
  const corner = (x, y) => (
    <g key={`${x}${y}`}>
      <rect x={x} y={y} width="22" height="22" rx="6" fill="none" stroke={preset.color} strokeWidth="5" />
      <rect x={x + 8} y={y + 8} width="6" height="6" rx="2" fill={preset.color} />
    </g>
  );
  return (
    <span className="qr-template-art" style={{ background: preset.background }}>
      <svg viewBox="0 0 100 100" role="img" aria-label={label} width="160" height="160">
        {corner(10, 10)}{corner(68, 10)}{corner(10, 68)}
        {[[40, 12], [50, 22], [40, 32], [14, 40], [26, 46], [40, 48], [56, 44], [70, 46], [84, 42], [48, 66], [60, 76], [72, 84], [84, 70], [86, 88]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="7" height="7" rx="2.5" fill={preset.color} />
        ))}
        <circle cx="60" cy="60" r="14" fill={preset.background} stroke={preset.color} strokeWidth="3" />
        <g transform="translate(50 50) scale(.83)" fill="none" stroke={preset.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <Icon size={24} />
        </g>
      </svg>
    </span>
  );
}

function TemplateArt({ preset, label }) {
  if (preset.rubro) return <RubroArt preset={preset} label={label} />;
  return (
    <span className="qr-template-art" style={{ background: preset.background }}>
      <img src={`/templates/${preset.id}.webp`} alt={label} width="160" height="160" loading="lazy" decoding="async" draggable="false" />
    </span>
  );
}

export default function QrPresetGallery({ onApplyPreset, onSelectLogo, onPremiumClick, isPremiumActive, language = "es", activeLogoId, qrType = "url", content = "" }) {
  const l = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
  const [activePreset, setActivePreset] = useState(null);
  const [activeTab, setActiveTab] = useState("templates");
  const [badgeStyle, setBadgeStyle] = useState("color");
  const [busyId, setBusyId] = useState(null);

  const chooseLogo = async (item, event) => {
    const iconMarkup = event.currentTarget.querySelector(".qr-logo-symbol svg")?.outerHTML || "";
    const name = item.name || l(item.es, item.en);
    setBusyId(item.id);
    const official = await findOfficialLogo(item.id);
    setBusyId(null);
    onSelectLogo({ id: item.id, name, official: Boolean(official), data: official || toDataUrl(badgeSvg(iconMarkup, item.color, badgeStyle)) });
  };

  return (
    <section className="qr-studio-gallery" aria-label={l("Plantillas y logotipos para códigos QR", "QR templates and logos")}>
      <div className="qr-studio-heading">
        <div>
          <span className="qr-studio-eyebrow"><Sparkles size={13} /> fastqr STUDIO</span>
          <h2>{l("Empezá con un diseño", "Start from a design")}</h2>
          <p>{l("Elegí una plantilla o agregá un símbolo al centro de tu QR.", "Pick a template or add a symbol to the center of your QR.")}</p>
        </div>
      </div>
      <div className="qr-studio-tabs" role="tablist" aria-label={l("Recursos de diseño", "Design resources")}>
        <button type="button" role="tab" aria-selected={activeTab === "templates"} className={activeTab === "templates" ? "active" : ""} onClick={() => setActiveTab("templates")}><Palette size={15} /> {l("Plantillas", "Templates")}</button>
        <button type="button" role="tab" aria-selected={activeTab === "logos"} className={activeTab === "logos" ? "active" : ""} onClick={() => setActiveTab("logos")}><Sparkles size={15} /> {l("Logotipos", "Logos")}</button>
      </div>

      {activeTab === "templates" ? (
        <div className="qr-template-grid" role="tabpanel">
          {[...RUBRO_PRESETS, ...presets].map((p) => (
            <button key={p.id} type="button" className={"qr-template-card " + (activePreset === p.id ? "selected" : "")}
              onClick={() => { setActivePreset(p.id); onApplyPreset(p); }} aria-pressed={activePreset === p.id}>
              <TemplateArt preset={p} label={l(`Vista previa de la plantilla ${p.es}`, `${p.en} template preview`)} />
              <span className="qr-template-meta"><strong>{l(p.es, p.en)}</strong>{p.rubro ? <small className="qr-template-rubro">{l(p.rubro.es, p.rubro.en)}</small> : null}{activePreset === p.id ? <Check size={14} /> : null}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="qr-logo-gallery-wrap" role="tabpanel">
          {!isPremiumActive ? (
            <button type="button" className="qr-logo-premium-note" onClick={onPremiumClick}>
              <span><Lock size={17} /></span>
              <div>
                <strong>{l("Logotipos integrados", "Built-in logos")}</strong>
                <small>{l("Elegí entre símbolos listos para usar o subí tu propio logo con Premium.", "Choose ready-made symbols or upload your own logo with Premium.")}</small>
              </div>
              <span className="qr-logo-premium-label">Premium</span>
            </button>
          ) : (
            <>
              <div className="qr-logo-style-switch" role="radiogroup" aria-label={l("Estilo del símbolo", "Symbol style")}>
                {badgeStyles.map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={badgeStyle === s.id} className={badgeStyle === s.id ? "active" : ""} onClick={() => setBadgeStyle(s.id)}>
                    <span className={`badge-dot badge-${s.id}`} aria-hidden="true" />{l(s.es, s.en)}
                  </button>
                ))}
              </div>
              <div className={`qr-logo-grid badge-style-${badgeStyle}`}>
                {logoItems.map((item) => {
                  const { id, Icon, color } = item;
                  const name = item.name || l(item.es, item.en);
                  // Las marcas solo autorizan su logo para promocionar su propia plataforma.
                  const brandLocked = isOfficialBrandId(id) && !brandLogoAllowed(id, qrType, content);
                  return (
                    <button type="button" className={`qr-logo-option ${activeLogoId === id ? "selected" : ""} ${brandLocked ? "brand-locked" : ""}`} key={id}
                      onClick={(event) => chooseLogo(item, event)} disabled={busyId === id || brandLocked}
                      title={brandLocked
                        ? l(`El logo de ${name} solo se puede usar en un QR que apunte a ${name}.`, `The ${name} logo can only be used on a QR that points to ${name}.`)
                        : l("Agregar " + name + " al centro del QR", "Add " + name + " to the center of the QR")}>
                      {BRAND_LOGO_FILES[id]
                        ? <span className="qr-logo-symbol qr-logo-symbol-brand"><img src={BRAND_LOGO_FILES[id]} alt="" width="30" height="30" draggable="false" /></span>
                        : <span className="qr-logo-symbol" style={{ "--logo-accent": color }}><Icon size={22} strokeWidth={2} /></span>}
                      <span>{name}</span>
                      {brandLocked && <small className="qr-logo-lock"><Lock size={10} aria-hidden="true" /> {l(`Solo en QR de ${name}`, `Only on ${name} QRs`)}</small>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <p className="qr-logo-helper">{l("Los logos oficiales de Instagram, WhatsApp, Facebook, YouTube, LinkedIn y Telegram se usan sin modificar y solo se habilitan cuando tu QR apunta a esa plataforma.", "Official Instagram, WhatsApp, Facebook, YouTube, LinkedIn and Telegram logos are used unmodified and only unlock when your QR points to that platform.")}</p>
          <p className="qr-logo-helper">{l("Los símbolos se agregan al centro del código con corrección de errores alta. Comprobá siempre que el QR se pueda escanear.", "Symbols are placed in the center with high error correction. Always check that the QR scans correctly.")}</p>
        </div>
      )}
    </section>
  );
}
