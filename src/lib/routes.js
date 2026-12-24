// Dirección, título y descripción de cada página. Lo usan la app (navegación) y el build,
// que genera un HTML por ruta con sus propios metadatos (scripts/seo/rutas-build.mjs).
export const SITE_URL = "https://www.fastqr.com.ar";

export const ROUTES = {
  home: {
    path: "/",
    es: { title: "Generador de QR gratis, sin registro ni límites | fastqr", description: "Creá códigos QR estáticos gratis, sin registrarte ni límites. Personalizá colores, formas y logos. Descargalos en PNG, SVG, PDF o WEBP." },
    en: { title: "Free QR Code Generator, No Sign-Up or Limits | fastqr", description: "Create unlimited static QR codes for free, with no sign-up. Customize colors, shapes and logos, then download in PNG, SVG, PDF or WEBP." },
  },
  "dynamic-qr": {
    path: "/qr-dinamicos",
    es: { title: "QR dinámicos: cambiá el destino sin reimprimir | fastqr", description: "Creá códigos QR dinámicos: cambiá el enlace cuando quieras sin volver a imprimir y mirá cuántas veces los escanearon." },
    en: { title: "Dynamic QR codes: change the link anytime | fastqr", description: "Create dynamic QR codes: change the destination whenever you want without reprinting, and see how many times they were scanned." },
  },
  shortener: {
    path: "/acortador",
    es: { title: "Acortador de enlaces con estadísticas | fastqr", description: "Acortá enlaces largos en segundos, compartilos donde quieras y mirá cuántas visitas recibe cada uno." },
    en: { title: "Link shortener with statistics | fastqr", description: "Shorten long links in seconds, share them anywhere and see how many visits each one gets." },
  },
  billing: {
    path: "/precios",
    es: { title: "Planes y precios | fastqr", description: "El generador de QR es gratis. Mirá los planes para tener más QR dinámicos y enlaces cortos, y pagá con PayPal o Mercado Pago." },
    en: { title: "Plans and pricing | fastqr", description: "The QR generator is free. See the plans for more dynamic QR codes and short links, and pay with PayPal or Mercado Pago." },
  },
  donate: {
    path: "/donaciones",
    es: { title: "Apoyar fastqr con una donación", description: "Ayudá a que fastqr siga siendo gratis con una donación por PayPal o Mercado Pago." },
    en: { title: "Support fastqr with a donation", description: "Help keep fastqr free with a donation through PayPal or Mercado Pago." },
  },
  privacy: {
    path: "/privacidad",
    es: { title: "Política de privacidad | fastqr", description: "Qué datos trata fastqr, para qué los usa, con qué proveedores y cómo pedir su acceso, corrección o eliminación." },
    en: { title: "Privacy policy | fastqr", description: "What data fastqr processes, why, with which providers, and how to request access, correction or deletion." },
  },
  terms: {
    path: "/terminos",
    es: { title: "Términos y condiciones | fastqr", description: "Condiciones de uso de fastqr: herramientas gratuitas, planes, cupos, pagos y responsabilidades." },
    en: { title: "Terms and conditions | fastqr", description: "Terms of use for fastqr: free tools, plans, quotas, payments and responsibilities." },
  },
  contact: {
    path: "/contacto",
    es: { title: "Contacto | fastqr", description: "Escribinos por consultas, problemas con un código QR, pagos o sugerencias para mejorar fastqr." },
    en: { title: "Contact | fastqr", description: "Write to us with questions, issues with a QR code, payments or suggestions to improve fastqr." },
  },
  "bulk-qr": { path: "/qr-masivos", private: true, es: { title: "Crear varios QR desde un CSV | fastqr" }, en: { title: "Create several QR codes from a CSV | fastqr" } },
  history: { path: "/mis-qr", private: true, es: { title: "Mis QR | fastqr" }, en: { title: "My QR codes | fastqr" } },
  profile: { path: "/cuenta", private: true, es: { title: "Mi cuenta | fastqr" }, en: { title: "My account | fastqr" } },
  security: { path: "/cuenta/seguridad", private: true, es: { title: "Seguridad | fastqr" }, en: { title: "Security | fastqr" } },
  settings: { path: "/cuenta/configuracion", private: true, es: { title: "Configuración | fastqr" }, en: { title: "Settings | fastqr" } },
  credits: { path: "/creditos", private: true, es: { title: "Mis compras y créditos | fastqr" }, en: { title: "My purchases and credits | fastqr" } },
  admin: { path: "/admin", private: true, es: { title: "Administración | fastqr" }, en: { title: "Administration | fastqr" } },
  "credits-admin": { path: "/admin/creditos", private: true, es: { title: "Administración de créditos | fastqr" }, en: { title: "Credit administration | fastqr" } },
};

const cleanPath = (pathname) => pathname.replace(/\/(?:index\.html)?$/, "") || "/";

/** Regresos de PayPal y Mercado Pago: la dirección no se toca hasta que la app procesó el pago. */
export const isPaymentReturn = (pathname) => /^\/pagos\/(?:cancelado|resultado|suscripcion\/|mercadopago\/)/.test(pathname);

export const pathForPage = (page, language) => (page === "home" && language === "en" ? "/en/" : ROUTES[page]?.path ?? "/");

export function pageFromPath(pathname) {
  const path = cleanPath(pathname);
  if (path === "/pagos" || path.startsWith("/pagos/")) return "billing";
  if (path.startsWith("/donaciones/")) return "donate";
  return Object.keys(ROUTES).find((page) => ROUTES[page].path === path) ?? "home";
}

/** Deja título, descripción, canonical y robots de la pestaña de acuerdo con la página. */
export function applyPageMetadata(page, language) {
  const route = ROUTES[page] ?? ROUTES.home;
  const text = route[language === "en" ? "en" : "es"];
  document.title = text.title;
  const set = (selector, attribute, value) => document.querySelector(selector)?.setAttribute(attribute, value);
  set('meta[name="description"]', "content", text.description ?? text.title);
  set('meta[name="robots"]', "content", route.private ? "noindex" : "index, follow, max-image-preview:large");
  set('link[rel="canonical"]', "href", SITE_URL + pathForPage(page, language));
}
