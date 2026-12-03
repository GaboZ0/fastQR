import { X, User, UserRound, Mail, Lock, LogOut } from "lucide-react";
import { translateText } from "../i18n";

// Extraído de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function AuthDialogs({ language, authBusy, authEmail, authError, authMessage, authModalOpen, authMode, authName, authPassword, authProfile, authUser, closeAuthModal, handleAuthSubmit, handleGoogleSignIn, handleSignOut, navigateToPage, requestSignOut, setAuthEmail, setAuthError, setAuthMessage, setAuthMode, setAuthName, setAuthPassword, setSignOutConfirmOpen, signOutConfirmOpen }) {
  const tr = (value) => translateText(language, value);
  return (
    <>
{signOutConfirmOpen && (
  <div className="fq-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !authBusy) setSignOutConfirmOpen(false); }}>
    <section className="fq-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fq-signout-title" aria-describedby="fq-signout-description">
      <div className="fq-confirm-icon"><LogOut size={23} /></div>
      <h2 id="fq-signout-title">{tr("¿Seguro que querés cerrar sesión?")}</h2>
      <p id="fq-signout-description">{tr("Vas a salir de tu cuenta de fastqr en este dispositivo. Tus códigos, enlaces y compras permanecerán guardados.")}</p>
      <div className="fq-confirm-actions">
        <button type="button" className="fq-confirm-cancel" onClick={() => setSignOutConfirmOpen(false)} disabled={authBusy}>{tr("No, permanecer")}</button>
        <button type="button" className="fq-confirm-accept" onClick={handleSignOut} disabled={authBusy}>
          <LogOut size={16} /> {authBusy ? tr("Cerrando sesión...") : tr("Sí, cerrar sesión")}
        </button>
      </div>
    </section>
  </div>
)}

{authModalOpen && (
  <div className="auth-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAuthModal(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <button type="button" className="auth-modal-close" onClick={closeAuthModal} aria-label={tr("Cerrar ventana")}>
        <X size={19} />
      </button>

      <div className="auth-modal-brand"><img src="/branding/fastqr-logo-icon.svg" alt="" className="brand-mark-default" /><img src="/branding/fastqr-logo-icon-reversed.svg" alt="" className="brand-mark-reversed" /><span className="brand-wordmark">fast<span>qr</span></span></div>

      {authMode === "account" ? (
        <>
          <h2 id="auth-modal-title">{tr("Mi cuenta")}</h2>
          <p className="auth-modal-description">{tr("Administrá tu sesión y consultá tu plan.")}</p>
          <div className="auth-account-card">
            <div className="auth-avatar"><User size={22} /></div>
            <div className="auth-account-details">
              <strong>{authProfile?.full_name || authUser?.user_metadata?.full_name || "Usuario fastqr"}</strong>
              <span>{authUser?.email}</span>
              <small>
                {authProfile?.role === "ceo"
                  ? "CEO · "
                  : authProfile?.role === "admin"
                    ? "ADMIN · "
                    : ""}
                {tr("Cuenta gratuita")}
              </small>
            </div>
          </div>
          <button
            type="button"
            className="auth-submit-button profile-open-button"
            onClick={() => { closeAuthModal(); navigateToPage("profile"); }}
          >
            <UserRound size={17} /> {tr("Administrar mi perfil")}
          </button>
          {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
          {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
          <button type="button" className="auth-submit-button auth-signout-button" onClick={requestSignOut} disabled={authBusy}>
            <LogOut size={17} /> {authBusy ? tr("Cerrando sesión...") : tr("Cerrar sesión")}
          </button>
        </>
      ) : (
        <>
          <h2 id="auth-modal-title">
            {authMode === "register" ? tr("Crear tu cuenta") : authMode === "forgot" ? tr("Recuperar contraseña") : authMode === "update-password" ? tr("Elegir nueva contraseña") : tr("Iniciar sesión")}
          </h2>
          <p className="auth-modal-description">
            {authMode === "register" ? tr("Registrate gratis y empezá a disfrutar de fastqr.") : authMode === "forgot" ? tr("Te enviaremos un enlace para restablecer tu contraseña.") : authMode === "update-password" ? tr("Ingresá una contraseña nueva para tu cuenta.") : tr("Ingresá a tu cuenta para continuar con fastqr.")}
          </p>

          {(authMode === "login" || authMode === "register") && (
            <>
              <button
                type="button"
                className="auth-google-button"
                onClick={handleGoogleSignIn}
                disabled={authBusy}
              >
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.17l7.65 5.94c4.46-4.12 7.12-10.18 7.12-17.58Z"/>
                  <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" transform="translate(0 4)"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.87l-7.65-5.94c-2.12 1.42-4.83 2.26-8.25 2.26-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
                </svg>
                {authBusy ? "Conectando..." : tr("Continuar con Google")}
              </button>
              <div className="auth-divider"><span>{tr("o continuar con correo")}</span></div>
            </>
          )}

          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {authMode === "register" && (
              <label className="auth-field">
                <span>{tr("Nombre")}</span>
                <div className="auth-input-wrap"><User size={17} /><input type="text" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder={tr("Tu nombre")} autoComplete="name" required minLength={2} /></div>
              </label>
            )}
            <label className="auth-field">
              <span>{tr("Correo electrónico")}</span>
              <div className="auth-input-wrap"><Mail size={17} /><input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder={language === "en" ? "you@email.com" : "tu@email.com"} autoComplete="email" required /></div>
            </label>
            {authMode !== "forgot" && (
              <label className="auth-field">
                <span>{tr("Contraseña")}</span>
                <div className="auth-input-wrap"><Lock size={17} /><input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder={tr("Mínimo 8 caracteres")} autoComplete={authMode === "login" ? "current-password" : "new-password"} required minLength={8} /></div>
              </label>
            )}
            {authMode === "login" && <button type="button" className="auth-text-button forgot-link" onClick={() => { setAuthMode("forgot"); setAuthError(""); setAuthMessage(""); }}>{tr("¿Olvidaste tu contraseña?")}</button>}
            {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
            {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
            <button type="submit" className="auth-submit-button" disabled={authBusy}>
              {authBusy ? tr("Un momento...") : authMode === "register" ? tr("Crear cuenta") : authMode === "forgot" ? tr("Enviar enlace") : authMode === "update-password" ? tr("Guardar nueva contraseña") : tr("Iniciar sesión")}
            </button>
          </form>

          <div className="auth-modal-switch">
            {authMode === "register" ? <>{tr("¿Ya tenés cuenta?")} <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>{tr("Iniciá sesión")}</button></> : authMode === "forgot" ? <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>{tr("Volver a iniciar sesión")}</button> : authMode === "update-password" ? null : <>{tr("¿Todavía no tenés cuenta?")} <button type="button" onClick={() => { setAuthMode("register"); setAuthError(""); setAuthMessage(""); }}>{tr("Registrate")}</button></>}
          </div>
        </>
      )}
    </section>
  </div>
)}
    </>
  );
}
