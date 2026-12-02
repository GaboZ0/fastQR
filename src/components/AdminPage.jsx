import { RefreshCw, Users, Heart, User, ShieldCheck, QrCode, Search, LoaderCircle, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { translateText } from "../i18n";

// Página extraída de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function AdminPage({ language, adjustPremiumDays, adminActionBusy, adminError, adminLoading, adminNotice, adminOffset, adminSearch, adminStats, adminTotal, adminUsers, auditError, auditLoading, auditLogs, auditOffset, auditTotal, authProfile, changeUserRole, loadAdminPanel, loadAuditLogs, navigateToPage, setAdminOffset, setAdminSearch, setAuditOffset, setUserSuspension }) {
  const tr = (value) => translateText(language, value);
  return (
      ["ceo", "admin"].includes(authProfile?.role) ? (
        <section className="admin-page">
          <div className="admin-page-heading">
            <div>
              <span className="eyebrow">{tr("fastqr · CONTROL INTERNO")}</span>
              <h1>{tr("Panel administrativo")}</h1>
              <p>{tr("Administrá y consultá la actividad de las cuentas registradas.")}</p>
            </div>
            <button
              type="button"
              className="admin-refresh-button"
              onClick={loadAdminPanel}
              disabled={adminLoading}
            >
              <RefreshCw size={16} className={adminLoading ? "admin-spinning" : ""} />
              Actualizar
            </button>
          </div>

          {adminError && <p className="admin-feedback error" role="alert">{adminError}</p>}
          {adminNotice && <p className="admin-feedback success" role="status">{adminNotice}</p>}

          {authProfile.role === "ceo" && adminStats && (
            <div className="admin-stats-grid">
              <article className="admin-stat-card">
                <span className="admin-stat-icon"><Users size={19} /></span>
                <span className="admin-stat-label">{tr("Usuarios registrados")}</span>
                <strong>{adminStats.totalUsers}</strong>
              </article>
              <article className="admin-stat-card">
                <span className="admin-stat-icon"><Heart size={19} /></span>
                <span className="admin-stat-label">{tr("Cuentas con plan legado")}</span>
                <strong>{adminStats.premiumUsers}</strong>
              </article>
              <article className="admin-stat-card">
                <span className="admin-stat-icon"><User size={19} /></span>
                <span className="admin-stat-label">{tr("Cuentas Estándar")}</span>
                <strong>{adminStats.standardUsers}</strong>
              </article>
              <article className="admin-stat-card">
                <span className="admin-stat-icon"><ShieldCheck size={19} /></span>
                <span className="admin-stat-label">{tr("CEO y administradores")}</span>
                <strong>{adminStats.totalAdmins}</strong>
              </article>
              <article className="admin-stat-card">
                <span className="admin-stat-icon"><QrCode size={19} /></span>
                <span className="admin-stat-label">{tr("QR guardados")}</span>
                <strong>{adminStats.totalQrs}</strong>
              </article>
            </div>
          )}

          <section className="admin-users-section">
            <div className="admin-users-heading">
              <div>
                <h2><Users size={19} /> {tr("Usuarios")}</h2>
                <p>{adminTotal} cuentas registradas</p>
              </div>
              <label className="admin-search">
                <Search size={16} />
                <input
                  type="search"
                  value={adminSearch}
                  onChange={(event) => setAdminSearch(event.target.value)}
                  placeholder="Buscar por nombre o correo"
                  aria-label="Buscar usuarios por nombre o correo"
                />
              </label>
            </div>

            {adminLoading ? (
              <div className="admin-empty"><LoaderCircle className="loading-spinner" size={27} /> {tr("Cargando información...")}</div>
            ) : adminUsers.length === 0 ? (
              <div className="admin-empty">{tr("No se encontraron usuarios.")}</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{tr("Usuario")}</th>
                      <th>{tr("Rol")}</th>
                      <th>{tr("Estado")}</th>
                      <th>{tr("Plan")}</th>
                      <th>{tr("Fecha de registro")}</th>
                      {authProfile.role === "ceo" && <th>{tr("Acciones")}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {adminUsers
                      .filter((user) => {
                        const query = adminSearch.trim().toLowerCase();
                        return !query ||
                          (user.full_name || "").toLowerCase().includes(query) ||
                          (user.email || "").toLowerCase().includes(query);
                      })
                      .map((user) => (
                        <tr key={user.id}>
                          <td>
                            <strong>{user.full_name || "Sin nombre"}</strong>
                            <span>{user.email || "Sin correo"}</span>
                          </td>
                          <td><span className={`admin-role-badge role-${user.role}`}>{user.role === "ceo" ? "CEO" : user.role === "admin" ? "ADMIN" : "USER"}</span></td>
                          <td><span className={`admin-account-status ${user.is_suspended ? "suspended" : "active"}`}>{user.is_suspended ? "Suspendida" : "Activa"}</span></td>
                          <td>
                            <span className={`admin-plan-badge plan-${user.plan}`}>{user.plan === "premium" ? "Premium" : "Gratuita"}</span>
                            {user.plan === "premium" && user.premium_until && <span className="admin-user-premium-expiry">Hasta {new Date(user.premium_until).toLocaleDateString("es-AR")}</span>}
                          </td>
                          <td>{user.created_at ? new Date(user.created_at).toLocaleDateString("es-AR") : "—"}</td>
                          {authProfile.role === "ceo" && (
                            <td>
                              {user.role === "ceo" ? (
                                <span className="admin-protected-label"><ShieldCheck size={14} /> {tr("Protegido")}</span>
                              ) : (
                                <div className="admin-user-actions">
                                  <button
                                    type="button"
                                    className={`admin-role-action ${user.role === "admin" ? "remove" : "promote"}`}
                                    onClick={() => changeUserRole(user)}
                                    disabled={adminActionBusy === user.id || Boolean(adminActionBusy) || adminLoading}
                                  >
                                    {adminActionBusy === user.id ? "Guardando..." : user.role === "admin" ? "Quitar ADMIN" : "Promover a ADMIN"}
                                  </button>
                                  <button
                                    type="button"
                                    className="admin-role-action promote"
                                    onClick={() => adjustPremiumDays(user, "grant_premium_days")}
                                    disabled={Boolean(adminActionBusy) || adminLoading}
                                  >
                                    {adminActionBusy === user.id ? "Guardando..." : "+ Días Premium"}
                                  </button>
                                  {user.plan === "premium" && user.premium_until && new Date(user.premium_until).getTime() > Date.now() && (
                                    <button
                                      type="button"
                                      className="admin-role-action remove"
                                      onClick={() => adjustPremiumDays(user, "remove_premium_days")}
                                      disabled={Boolean(adminActionBusy) || adminLoading}
                                    >
                                      − Días Premium
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={`admin-suspension-action ${user.is_suspended ? "reactivate" : "suspend"}`}
                                    onClick={() => setUserSuspension(user)}
                                    disabled={adminActionBusy === user.id || Boolean(adminActionBusy) || adminLoading}
                                  >
                                    {adminActionBusy === user.id ? "Guardando..." : user.is_suspended ? "Reactivar" : "Suspender"}
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="admin-pagination">
              <span>Mostrando {adminUsers.length ? adminOffset + 1 : 0}–{Math.min(adminOffset + adminUsers.length, adminTotal)} de {adminTotal}</span>
              <div>
                <button
                  type="button"
                  onClick={() => setAdminOffset((offset) => Math.max(0, offset - 50))}
                  disabled={adminOffset === 0 || adminLoading}
                  aria-label="Página anterior"
                ><ChevronLeft size={17} /> {tr("Anterior")}</button>
                <button
                  type="button"
                  onClick={() => setAdminOffset((offset) => offset + 50)}
                  disabled={adminOffset + 50 >= adminTotal || adminLoading}
                  aria-label="Página siguiente"
                >{tr("Siguiente")} <ChevronRight size={17} /></button>
              </div>
            </div>
          </section>

          {authProfile.role === "ceo" && (
            <section className="admin-audit-section">
              <div className="admin-audit-heading">
                <div>
                  <h2><ClipboardList size={19} /> {tr("Registro de auditoría")}</h2>
                  <p>Historial de acciones administrativas · {auditTotal} registros</p>
                </div>
                <button type="button" className="admin-refresh-button" onClick={loadAuditLogs} disabled={auditLoading}>
                  <RefreshCw size={15} className={auditLoading ? "admin-spinning" : ""} /> {tr("Actualizar historial")}
                </button>
              </div>
              {auditError && <p className="admin-feedback error" role="alert">{auditError}</p>}
              {auditLoading ? (
                <div className="admin-empty"><LoaderCircle className="loading-spinner" size={24} /> {tr("Cargando auditoría...")}</div>
              ) : auditLogs.length === 0 ? (
                <div className="admin-empty">{tr("Todavía no hay acciones registradas.")}</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table admin-audit-table">
                    <thead><tr><th>{tr("Acción")}</th><th>{tr("Administrador")}</th><th>{tr("Usuario afectado")}</th><th>{tr("Detalles")}</th><th>{tr("Fecha y hora")}</th></tr></thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td><span className="admin-audit-action">{log.action === "promote_to_admin" ? "Promoción a ADMIN" : log.action === "remove_admin" ? "Retiro de ADMIN" : log.action}</span></td>
                          <td><strong>{log.actor?.full_name || "Sin nombre"}</strong><span>{log.actor?.email || log.actor_user_id || "—"}</span></td>
                          <td><strong>{log.target?.full_name || "Sin nombre"}</strong><span>{log.target?.email || log.target_user_id || "—"}</span></td>
                          <td>{log.details?.previous_role && log.details?.new_role ? `${String(log.details.previous_role).toUpperCase()} → ${String(log.details.new_role).toUpperCase()}` : "—"}</td>
                          <td>{log.created_at ? new Date(log.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="admin-pagination">
                <span>Mostrando {auditLogs.length ? auditOffset + 1 : 0}–{Math.min(auditOffset + auditLogs.length, auditTotal)} de {auditTotal}</span>
                <div>
                  <button type="button" onClick={() => setAuditOffset((offset) => Math.max(0, offset - 25))} disabled={auditOffset === 0 || auditLoading}><ChevronLeft size={17} /> {tr("Anterior")}</button>
                  <button type="button" onClick={() => setAuditOffset((offset) => offset + 25)} disabled={auditOffset + 25 >= auditTotal || auditLoading}>{tr("Siguiente")} <ChevronRight size={17} /></button>
                </div>
              </div>
            </section>
          )}
        </section>
      ) : (
        <section className="admin-denied">
          <ShieldCheck size={35} />
          <h1>{tr("Acceso restringido")}</h1>
          <p>{tr("Esta sección está disponible únicamente para el equipo administrativo de fastqr.")}</p>
          <button type="button" className="generate-button" onClick={() => navigateToPage("home")}>{tr("Volver al generador")}</button>
        </section>
      )
  );
}
