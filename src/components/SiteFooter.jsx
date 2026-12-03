import { translateText } from "../i18n";

// Extraído de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function SiteFooter({ language, authUser, navigateToPage, openAuthModal }) {
  const tr = (value) => translateText(language, value);
  return (
<footer className="footer footer-expanded" aria-label={tr("Pie de página")}>
  <div className="footer-main">
    <div className="footer-brand-block">
      <a href="#top" className="footer-brand" aria-label={tr("fastqr, volver al inicio")} onClick={(event) => { event.preventDefault(); navigateToPage("home"); }}>
        <img src="/branding/fastqr-logo-icon.svg" alt="" className="brand-mark-default" />
        <img src="/branding/fastqr-logo-icon-reversed.svg" alt="" className="brand-mark-reversed" />
        <span className="brand-wordmark">fast<span>qr</span></span>
      </a>
      <p>{tr("Creá, personalizá y compartí tus códigos QR de manera rápida y sencilla.")}</p>
      <span className="footer-tagline">{tr("Simple. Rápido. A tu manera.")}</span>
    </div>

    <nav className="footer-links" aria-label="Explorar fastqr">
      <div className="footer-link-group">
        <h3>Explorar</h3>
        <button type="button" onClick={() => navigateToPage("home")}>{tr("Generador QR")}</button>
        <button type="button" onClick={() => navigateToPage("history")}>{tr("Mis QR")}</button>
        <button type="button" onClick={() => navigateToPage("shortener")}>{tr("Enlaces cortos")}</button>
        <button type="button" onClick={() => navigateToPage("dynamic-qr")}>{tr("QR dinámicos")}</button>
        <button type="button" onClick={() => navigateToPage("donate")}>{tr("Apoyar fastqr")}</button>
        <button type="button" onClick={() => authUser ? navigateToPage("profile") : openAuthModal("login")}>
          {authUser ? tr("Mi cuenta") : "Ingresar"}
        </button>
      </div>
      <div className="footer-link-group">
        <h3>{tr("Información")}</h3>
        <button type="button" onClick={() => navigateToPage("privacy")}>{tr("Privacidad")}</button>
        <button type="button" onClick={() => navigateToPage("terms")}>{tr("Términos y condiciones")}</button>
        <button type="button" onClick={() => navigateToPage("contact")}>{tr("Contacto")}</button>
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
