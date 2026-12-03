import { Trash2, Search, LoaderCircle, QrCode, RotateCcw } from "lucide-react";
import { useState } from "react";
import { translateText } from "../i18n";
import HistoryLibrary from "./HistoryLibrary";

// Página extraída de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function HistoryPage({ language, authUser, clearHistory, deleteHistoryItem, filteredHistoryItems, historyBusy, historyError, historyFilter, historyItems, historySearch, navigateToPage, restoreHistoryItem, setHistoryFilter, setHistorySearch }) {
  const tr = (value) => translateText(language, value);
  // Al vaciar el historial se remonta la biblioteca para que vuelva a leer de la base.
  const [libraryKey, setLibraryKey] = useState(0);
  const clearAndRefresh = async () => { if ((await clearHistory()) === true) setLibraryKey((n) => n + 1); };
  return (
      <section className="qr-history-page">
        <div className="qr-history-heading">
          <div>
            <span className="eyebrow">{tr("TU COLECCIÓN")}</span>
            <h1>{tr("Mis códigos QR")}</h1>
            <p>{authUser ? tr("Organizá tus QR en carpetas, recuperalos y exportalos.") : tr("Consultá y recuperá tus últimos 10 códigos generados.")}</p>
          </div>
          {historyItems.length > 0 && <button type="button" className="history-clear-button" onClick={clearAndRefresh}><Trash2 size={16} /> {tr("Vaciar historial")}</button>}
        </div>
        <div className="history-account-note">{authUser ? tr("Historial sincronizado con tu cuenta.") : tr("Historial guardado en este navegador. Iniciá sesión para sincronizar tus QR entre dispositivos.")}</div>
        {authUser ? (
          <>
            {historyError && <p className="history-feedback error">{historyError}</p>}
            <HistoryLibrary key={libraryKey} language={language} authUser={authUser} deleteHistoryItem={deleteHistoryItem} historyFilter={historyFilter} historySearch={historySearch} restoreHistoryItem={restoreHistoryItem} setHistoryFilter={setHistoryFilter} setHistorySearch={setHistorySearch} />
          </>
        ) : (<>
        {historyItems.length > 0 && (
          <div className="history-tools">
            <label className="history-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder={tr("Buscar por nombre o contenido...")}
                aria-label={tr("Buscar códigos QR")}
              />
            </label>
            <div className="history-filter-group" role="group" aria-label={tr("Filtrar códigos QR")}>
              <button type="button" className={historyFilter === "all" ? "active" : ""} onClick={() => setHistoryFilter("all")}>{tr("Todos")}</button>
              <button type="button" className={historyFilter === "url" ? "active" : ""} onClick={() => setHistoryFilter("url")}>{tr("Enlaces")}</button>
              <button type="button" className={historyFilter === "whatsapp" ? "active" : ""} onClick={() => setHistoryFilter("whatsapp")}>{tr("WhatsApp")}</button>
            </div>
          </div>
        )}
        {historyError && <p className="history-feedback error">{historyError}</p>}
        {historyBusy ? <div className="history-empty"><LoaderCircle className="loading-spinner" size={28} /> {tr("Cargando tu historial...")}</div> : historyItems.length === 0 ? (
          <div className="history-empty"><QrCode size={48} /><h2>{tr("Todavía no tenés códigos guardados")}</h2><p>{tr("Generá tu primer QR y aparecerá automáticamente acá.")}</p><button type="button" className="generate-button history-create-button" onClick={() => navigateToPage("home")}>{tr("Crear mi primer QR")}</button></div>
        ) : (
          <>
            <div className="history-results-note">{filteredHistoryItems.length} resultado(s)</div>
            {filteredHistoryItems.length === 0 ? (
              <div className="history-empty"><Search size={30} /><p>{tr("No encontramos códigos con esos filtros.")}</p></div>
            ) : (
              <div className="history-grid">
                {filteredHistoryItems.map((item) => (
                  <article className="history-card" key={item.id}>
                    <div className="history-card-icon"><QrCode size={34} /></div>
                    <div className="history-card-content">
                      <h2>{item.name || (item.qr_type === "whatsapp" ? tr("Código de WhatsApp") : tr("Página web"))}</h2>
                      <p title={item.content}>{item.content}</p>
                      <div className="history-card-meta"><span>{item.qr_type === "whatsapp" ? "WhatsApp" : "Enlace"}</span><time>{new Date(item.created_at).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}</time></div>
                      <div className="history-card-actions">
                        <button type="button" onClick={() => restoreHistoryItem(item)}><RotateCcw size={15} /> {tr("Recuperar diseño")}</button>
                        <button type="button" className="history-delete-button" onClick={() => deleteHistoryItem(item.id)} aria-label={`Eliminar ${item.name || tr("código QR")}`}><Trash2 size={15} /> {tr("Eliminar")}</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
        </>)}
      </section>
  );
}
