import { Heart, Sun, Moon, Monitor, UserRound, Lock, LogOut, ShieldCheck, AlertTriangle, SlidersHorizontal } from "lucide-react";
import { translateText } from "../i18n";

// Extraído de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function AccountPage({ language, activePage, authBusy, authProfile, authUser, confirmNewPassword, currentPassword, deleteAccountBusy, deleteAccountError, deleteConfirmationText, deleteCurrentPassword, handleAccountDelete, handlePasswordRecoveryForOAuth, handlePremiumSubscriptionCancel, handlePremiumSubscriptionReactivate, handleProfilePasswordChange, handleProfileSave, handleSignOut, isPremiumActive, isProActive, navigateToPage, newPassword, openAuthModal, passwordError, passwordNotice, passwordSaving, premiumCancelled, premiumSubscription, premiumSubscriptionBusy, premiumSubscriptionLoading, profileError, profileName, profileNotice, profileSaving, renewalDate, setConfirmNewPassword, setCurrentPassword, setDeleteConfirmationText, setDeleteCurrentPassword, setNewPassword, setProfileName, setThemePreference, themePreference }) {
  const tr = (value) => translateText(language, value);
  return (
    authUser ? (
      <section className="profile-page">
        <div className="profile-page-heading">
          <span className="eyebrow">{tr("TU CUENTA fastqr")}</span>
          <h1>{activePage === "profile" ? tr("Mi cuenta") : activePage === "security" ? "Seguridad" : tr("Configuración")}</h1>
          <p>{activePage === "profile" ? tr("Consultá tus datos personales, tu plan y tu sesión.") : activePage === "security" ? tr("Administrá tu contraseña y la protección de tu cuenta.") : tr("Personalizá cómo se ve fastqr en tus dispositivos.")}</p>
        </div>
        <nav className="account-section-nav" aria-label={tr("Secciones de cuenta")}>
          <button type="button" className={activePage === "profile" ? "active" : ""} onClick={() => navigateToPage("profile")}><UserRound size={16}/> {tr("Mi cuenta")}</button>
          <button type="button" className={activePage === "security" ? "active" : ""} onClick={() => navigateToPage("security")}><ShieldCheck size={16}/> {tr("Seguridad")}</button>
          <button type="button" className={activePage === "settings" ? "active" : ""} onClick={() => navigateToPage("settings")}><SlidersHorizontal size={16}/> {tr("Configuración")}</button>
        </nav>

        {activePage === "profile" && (
          <div className="profile-layout">
            <section className="profile-panel">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><UserRound size={20}/></div><div><h2>{tr("Información personal")}</h2><p>{tr("Estos datos identifican tu cuenta en fastqr.")}</p></div></div>
              <form className="profile-form" onSubmit={handleProfileSave}>
                <label>{tr("Nombre visible")}<input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={100} required placeholder={tr("Tu nombre")}/></label>
                <label>{tr("Correo electrónico")}<input value={authUser.email || ""} readOnly disabled/><small>{tr("El correo está vinculado a tu método de acceso y no se modifica desde esta pantalla.")}</small></label>
                {profileError && <p className="profile-feedback error" role="alert">{profileError}</p>}
                {profileNotice && <p className="profile-feedback success" role="status">{profileNotice}</p>}
                <button className="generate-button profile-save-button" type="submit" disabled={profileSaving}>{profileSaving ? "Guardando..." : tr("Guardar cambios")}</button>
              </form>
            </section>
            <section className="profile-panel">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><Heart size={20}/></div><div><h2>{tr("Mi plan")}</h2><p>{tr("Estado actual de tu cuenta.")}</p></div></div>
              <div className={`profile-plan-card ${authProfile?.role === "ceo" || authProfile?.role === "admin" ? "plan-ceo" : isPremiumActive ? "plan-premium" : "plan-standard"}`}>
                <div><span className="profile-plan-caption">{tr("PLAN ACTUAL")}</span><strong>{authProfile?.role === "ceo" ? "CEO" : authProfile?.role === "admin" ? "ADMINISTRADOR" : isProActive ? "fastqr PREMIUM" : isPremiumActive ? "fastqr PRO" : tr("CUENTA GRATUITA")}</strong><span className="profile-plan-description">{isProActive ? tr(`Premium activo hasta el ${new Date(authProfile.pro_until).toLocaleDateString("es-AR")}`) : isPremiumActive && authProfile?.premium_until ? `Activo hasta el ${new Date(authProfile.premium_until).toLocaleDateString("es-AR")}` : isPremiumActive ? "Acceso Premium habilitado" : tr("Funciones esenciales de fastqr")}</span></div>
                <span className="profile-plan-pill">{isProActive ? tr("Premium activo") : isPremiumActive ? tr("Pro activo") : tr("Plan gratuito")}</span>
              </div>
              {isPremiumActive ? (
                <div className="profile-subscription-management">
                  {premiumSubscriptionLoading ? <p className="profile-subscription-status">{tr("Consultando tu suscripción…")}</p> : premiumSubscription ? <>
                    <div className="profile-subscription-meta"><span>{tr("Proveedor")}</span><strong>{premiumSubscription.provider === "paypal" ? "PayPal" : tr("Mercado Pago")}</strong><span>{tr("Estado")}</span><strong>{premiumSubscription.cancel_at_period_end || ["cancelled","canceled"].includes(String(premiumSubscription.status).toLowerCase()) ? tr("Renovación cancelada") : "Activa"}</strong></div>
                    {premiumSubscription.cancel_at_period_end || ["cancelled","canceled"].includes(String(premiumSubscription.status).toLowerCase()) ? <p className="profile-subscription-status is-cancelled">{tr("La renovación automática está cancelada.")}{renewalDate ? ` ${tr("Tu acceso sigue hasta el")} ${renewalDate}.` : ""}</p> : <p className="profile-subscription-status">{renewalDate ? `${tr("Próxima renovación:")} ${renewalDate}` : ""}</p>}{premiumCancelled ? <button type="button" className="profile-subscription-reactivate" onClick={handlePremiumSubscriptionReactivate} disabled={premiumSubscriptionBusy}>{premiumSubscriptionBusy ? tr("Preparando…") : tr("Reactivar renovación")}</button> : <button type="button" className="profile-subscription-cancel" onClick={handlePremiumSubscriptionCancel} disabled={premiumSubscriptionBusy}>{premiumSubscriptionBusy ? tr("Cancelando renovación…") : tr("Cancelar renovación automática")}</button>}
                  </> : <p className="profile-subscription-status">{tr("No encontramos una suscripción recurrente vinculada.")}</p>}
                  <button type="button" className="profile-plan-manage-button profile-plan-manage-secondary" onClick={() => navigateToPage("billing")}>{tr("Ver planes y pagos")}</button>
                </div>
              ) : <button type="button" className="profile-plan-manage-button" onClick={() => navigateToPage("billing")}>{tr("Conocer Premium")}</button>}
            </section>
            <section className="profile-panel profile-session-panel">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><ShieldCheck size={20}/></div><div><h2>{tr("Sesión")}</h2><p>{tr("Controlá el acceso a tu cuenta en este dispositivo.")}</p></div></div>
              <div className="profile-detail-row"><span>{tr("Cuenta")}</span><strong>{authUser.email}</strong></div>
              <button type="button" className="profile-danger-button" onClick={handleSignOut} disabled={authBusy}><LogOut size={16}/> {authBusy ? tr("Cerrando sesión...") : tr("Cerrar sesión")}</button>
            </section>
          </div>
        )}

        {activePage === "security" && (
          <div className="profile-layout">
            <section className="profile-panel profile-security-panel">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><Lock size={20}/></div><div><h2>{tr("Cambiar contraseña")}</h2><p>{tr("Confirmá tu identidad antes de actualizarla.")}</p></div></div>
              {(authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) ? (
                <form className="profile-form" onSubmit={handleProfilePasswordChange}>
                  <label>{tr("Contraseña actual")}<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required placeholder={tr("Ingresá tu contraseña actual")}/></label>
                  <label>{tr("Nueva contraseña")}<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required placeholder={tr("Mínimo 8 caracteres")}/></label>
                  <label>{tr("Confirmar nueva contraseña")}<input type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} minLength={8} required placeholder={tr("Repetí la contraseña")}/></label>
                  {passwordError && <p className="profile-feedback error" role="alert">{passwordError}</p>}
                  {passwordNotice && <p className="profile-feedback success" role="status">{passwordNotice}</p>}
                  <button className="profile-secondary-button" type="submit" disabled={passwordSaving}>{passwordSaving ? "Actualizando..." : tr("Cambiar contraseña")}</button>
                </form>
              ) : (
                <div className="profile-form">
                  <p className="profile-muted-note">{tr("Tu cuenta utiliza un proveedor externo. Podés establecer una contraseña mediante un enlace seguro enviado a tu correo.")}</p>
                  {passwordError && <p className="profile-feedback error" role="alert">{passwordError}</p>}
                  {passwordNotice && <p className="profile-feedback success" role="status">{passwordNotice}</p>}
                  <button type="button" className="profile-secondary-button" onClick={handlePasswordRecoveryForOAuth} disabled={passwordSaving}>{passwordSaving ? "Enviando…" : tr("Enviar enlace para establecer contraseña")}</button>
                </div>
              )}
            </section>
            <section className="profile-panel profile-danger-zone">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><AlertTriangle size={20}/></div><div><h2>{tr("Eliminar cuenta")}</h2><p>{tr("Acción permanente e irreversible.")}</p></div></div>
              <p>{tr("Se eliminarán tus datos personales, historial y contenidos vinculados. Los registros de compras, pagos y movimientos necesarios para fines contables se conservarán anonimizados. Las renovaciones activas se cancelarán antes de continuar.")}</p>
              <form className="profile-form" onSubmit={handleAccountDelete}>
                {(authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) ? <label>{tr("Contraseña actual")}<input type="password" autoComplete="current-password" value={deleteCurrentPassword} onChange={(event) => setDeleteCurrentPassword(event.target.value)} required placeholder={tr("Confirmá tu contraseña")}/></label> : <p className="profile-muted-note">{tr("Por seguridad, tu inicio de sesión con el proveedor externo debe haberse realizado durante los últimos 10 minutos. Si no, cerrá sesión y volvé a ingresar antes de continuar.")}</p>}
                <label>{tr("Escribí DELETE para confirmar")}<input value={deleteConfirmationText} onChange={(event) => setDeleteConfirmationText(event.target.value)} autoComplete="off" spellCheck={false} required placeholder="DELETE"/></label>
                {deleteAccountError && <p className="profile-feedback error" role="alert">{deleteAccountError}</p>}
                <button type="submit" className="profile-danger-button" disabled={deleteAccountBusy || deleteConfirmationText !== "DELETE" || ((authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) && !deleteCurrentPassword)}>{deleteAccountBusy ? tr("Eliminando cuenta…") : tr("Eliminar definitivamente mi cuenta")}</button>
              </form>
            </section>
          </div>
        )}

        {activePage === "settings" && (
          <div className="profile-layout">
            <section className="profile-panel profile-preferences-panel">
              <div className="profile-panel-heading"><div className="profile-panel-icon"><SlidersHorizontal size={20}/></div><div><h2>{tr("Apariencia")}</h2><p>{tr("Elegí cómo querés visualizar fastqr.")}</p></div></div>
              <div className="profile-preference-block"><div className="profile-preference-copy"><strong>{tr("Tema visual")}</strong><span>{tr("Automático según tu dispositivo, claro u oscuro.")}</span></div>
                <div className="theme-switcher profile-theme-switcher" role="group" aria-label="Elegir apariencia">
                  <button type="button" className={themePreference === "system" ? "active" : ""} onClick={() => setThemePreference("system")} aria-label={tr("Usar tema del sistema")} aria-pressed={themePreference === "system"} title={tr("Automático según tu dispositivo")}><Monitor size={17}/><span>{tr("Auto")}</span></button>
                  <button type="button" className={themePreference === "light" ? "active" : ""} onClick={() => setThemePreference("light")} aria-label={tr("Activar modo claro")} aria-pressed={themePreference === "light"} title="Modo claro"><Sun size={17}/><span>{tr("Claro")}</span></button>
                  <button type="button" className={themePreference === "dark" ? "active" : ""} onClick={() => setThemePreference("dark")} aria-label={tr("Activar modo oscuro")} aria-pressed={themePreference === "dark"} title="Modo oscuro"><Moon size={17}/><span>{tr("Oscuro")}</span></button>
                </div>
              </div>
              <p className="profile-muted-note">{tr("Tu elección se guarda en este navegador y se aplica automáticamente la próxima vez que ingreses.")}</p>
            </section>
          </div>
        )}
      </section>
    ) : (
      <section className="profile-page profile-login-required"><UserRound size={38}/><h1>{tr("Iniciá sesión para continuar")}</h1><p>{tr("Tu cuenta y configuración están disponibles al ingresar.")}</p><button type="button" className="generate-button" onClick={() => openAuthModal("login")}>{tr("Iniciar sesión")}</button></section>
    )
  );
}
