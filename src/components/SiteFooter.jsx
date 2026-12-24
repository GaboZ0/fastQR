import { translateText } from "../i18n";
import { pathForPage } from "../lib/routes";

// Extraído de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function SiteFooter({ language, authUser, navigateToPage, openAuthModal }) {
  const tr = (value) => translateText(language, value);
  // Enlaces reales: se pueden abrir en otra pestaña y los buscadores los siguen.
  const link = (page) => ({
    href: pathForPage(page, language),
    onClick: (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      navigateToPage(page);
    },
  });
  return (
<footer className="footer footer-expanded" aria-label={tr("Pie de página")}>
  <div className="footer-main">
    <div className="footer-brand-block">
      <a {...link("home")} className="footer-brand" aria-label={tr("fastqr, volver al inicio")}>
        <img src="/branding/fastqr-logo-icon.svg" alt="" className="brand-mark-default" />
        <img src="/branding/fastqr-logo-icon-reversed.svg" alt="" className="brand-mark-reversed" />
        <span className="brand-wordmark">fast<span>qr</span></span>
      </a>
      <p>{tr("Creá, personalizá y compartí tus códigos QR de manera rápida y sencilla.")}</p>
      <span className="footer-tagline">{tr("Simple. Rápido. A tu manera.")}</span>
    </div>

    <nav className="footer-links" aria-label={tr("Explorar fastqr")}>
      <div className="footer-link-group">
        <h3>{tr("Explorar")}</h3>
        <a {...link("home")}>{tr("Generador QR")}</a>
        <a {...link("history")}>{tr("Mis QR")}</a>
        <a {...link("shortener")}>{tr("Enlaces cortos")}</a>
        <a {...link("dynamic-qr")}>{tr("QR dinámicos")}</a>
        <a {...link("billing")}>{tr("Planes y precios")}</a>
        <a {...link("donate")}>{tr("Apoyar fastqr")}</a>
        <button type="button" onClick={() => authUser ? navigateToPage("profile") : openAuthModal("login")}>
          {authUser ? tr("Mi cuenta") : tr("Ingresar")}
        </button>
      </div>
      <div className="footer-link-group">
        <h3>{tr("Información")}</h3>
        <a {...link("privacy")}>{tr("Privacidad")}</a>
        <a {...link("terms")}>{tr("Términos y condiciones")}</a>
        <a {...link("contact")}>{tr("Contacto")}</a>
      </div>
    </nav>
  </div>

  <div className="footer-bottom">
    <span>© {new Date().getFullYear()} {tr("fastqr. Todos los derechos reservados.")}</span>
    <span className="footer-made">{tr("Creado por Gabriel Arrieta · Hecho para crear, compartir y conectar.")}</span>
  </div>
</footer>
  );
}
