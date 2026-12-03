import { useState } from "react";
import { Download, FolderPlus, LoaderCircle, Pencil, QrCode, RotateCcw, Search, Trash2 } from "lucide-react";
import { tx } from "../i18n";
import { MAX_FOLDER_NAME, NO_FOLDER, publicUrl } from "../lib/folders";
import { useFolders } from "./useFolders";

const TABS = [
  ["static", "Estáticos", "Static"],
  ["dynamic", "Dinámicos", "Dynamic"],
  ["link", "Enlaces cortos", "Short links"],
];

const formatDate = (iso) => new Date(iso).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });

// Historial de un usuario con sesión: pestañas por tipo, carpetas, «Mover a…», «Cargar más» y «Exportar todo».
export default function HistoryLibrary({ language, authUser, deleteHistoryItem, historyFilter, historySearch, restoreHistoryItem, setHistoryFilter, setHistorySearch }) {
  const t = (es, en) => tx(language, es, en);
  const lib = useFolders({ userId: authUser.id, language });
  const [editor, setEditor] = useState(null); // { mode: "create" | "rename", name }
  const [exporting, setExporting] = useState(null);
  const [exportNote, setExportNote] = useState("");

  const folderName = (id) => lib.folders.find((f) => f.id === id)?.name || "";
  const selected = lib.folders.find((f) => f.id === lib.folderFilter);
  const query = historySearch.trim().toLowerCase();
  const visible = lib.items.filter((item) => {
    if (lib.kind !== "static") return !query || `${item.title || ""} ${item.slug}`.toLowerCase().includes(query);
    return (historyFilter === "all" || item.qr_type === historyFilter) && `${item.name || ""} ${item.content || ""}`.toLowerCase().includes(query);
  });

  const saveFolder = async (event) => {
    event.preventDefault();
    const ok = editor.mode === "create" ? await lib.create(editor.name) : await lib.rename(selected.id, editor.name);
    if (ok) setEditor(null);
  };

  const removeFolder = async () => {
    if (!window.confirm(t(`¿Borrar la carpeta «${selected.name}»? Los QR no se borran: quedan sin carpeta.`, `Delete the folder "${selected.name}"? The QR codes are not deleted: they just have no folder.`))) return;
    await lib.remove(selected.id);
  };

  const removeStatic = async (item) => {
    const ok = await deleteHistoryItem(item.id);
    if (ok !== false) lib.removeLocal(item.id);
  };

  const runExport = async () => {
    setExportNote("");
    setExporting({ phase: "fetch", done: 0 });
    try {
      const { exportAll, downloadExport, MAX_EXPORT_ROWS } = await import("../lib/exportAll");
      const result = await exportAll({ userId: authUser.id, language, onProgress: setExporting });
      if (result.count === 0) { setExportNote(t("Todavía no tenés nada para exportar.", "You have nothing to export yet.")); return; }
      await downloadExport(result);
      const notes = [t(`Listo: exportamos ${result.count} QR.`, `Done: we exported ${result.count} QR codes.`)];
      if (result.truncated) notes.push(t(`Exportamos solo los ${MAX_EXPORT_ROWS} más recientes; quedaron más sin incluir.`, `We exported only the ${MAX_EXPORT_ROWS} most recent; more were left out.`));
      if (result.skipped) notes.push(t(`${result.skipped} QR con contenido muy largo figuran en el CSV pero no en el ZIP.`, `${result.skipped} QR codes with very long content are in the CSV but not in the ZIP.`));
      setExportNote(notes.join(" "));
    } catch {
      setExportNote(t("No pudimos exportar tus QR. Intentá nuevamente.", "We couldn't export your QR codes. Please try again."));
    } finally { setExporting(null); }
  };

  const progressText = exporting && (exporting.phase === "zip" ? t(`Generando QR ${exporting.done} de ${exporting.total}...`, `Generating QR ${exporting.done} of ${exporting.total}...`) : t(`Leyendo tus QR (${exporting.done})...`, `Reading your QR codes (${exporting.done})...`));

  return (
    <>
      <div className="history-tools">
        <div className="history-filter-group" role="group" aria-label={t("Tipo de QR", "QR type")}>
          {TABS.map(([id, es, en]) => (
            <button type="button" key={id} className={lib.kind === id ? "active" : ""} aria-pressed={lib.kind === id} onClick={() => lib.setKind(id)}>{t(es, en)}</button>
          ))}
        </div>
        <label className="history-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder={t("Buscar por nombre o contenido...", "Search by name or content...")} aria-label={t("Buscar códigos QR", "Search QR codes")} />
        </label>
        {lib.kind === "static" && (
          <div className="history-filter-group" role="group" aria-label={t("Filtrar códigos QR", "Filter QR codes")}>
            <button type="button" className={historyFilter === "all" ? "active" : ""} onClick={() => setHistoryFilter("all")}>{t("Todos", "All")}</button>
            <button type="button" className={historyFilter === "url" ? "active" : ""} onClick={() => setHistoryFilter("url")}>{t("Enlaces", "Links")}</button>
            <button type="button" className={historyFilter === "whatsapp" ? "active" : ""} onClick={() => setHistoryFilter("whatsapp")}>WhatsApp</button>
          </div>
        )}
      </div>

      <div className="history-folder-bar">
        <label>
          <span>{t("Carpeta", "Folder")}</span>
          <select value={lib.folderFilter ?? ""} onChange={(event) => lib.setFolderFilter(event.target.value || null)} aria-label={t("Carpeta", "Folder")}>
            <option value="">{t("Todas", "All")}</option>
            <option value={NO_FOLDER}>{t("Sin carpeta", "No folder")}</option>
            {lib.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => setEditor({ mode: "create", name: "" })}><FolderPlus size={15} /> {t("Nueva carpeta", "New folder")}</button>
        {selected && <button type="button" onClick={() => setEditor({ mode: "rename", name: selected.name })}><Pencil size={15} /> {t("Renombrar", "Rename")}</button>}
        {selected && <button type="button" className="history-delete-button" onClick={removeFolder}><Trash2 size={15} /> {t("Borrar carpeta", "Delete folder")}</button>}
        <button type="button" className="history-export-button" onClick={runExport} disabled={Boolean(exporting)}><Download size={15} /> {t("Exportar todo", "Export all")}</button>
      </div>

      {editor && (
        <form className="history-folder-form" onSubmit={saveFolder}>
          <input type="text" value={editor.name} maxLength={MAX_FOLDER_NAME} autoFocus onChange={(event) => setEditor({ ...editor, name: event.target.value })} aria-label={t("Nombre de la carpeta", "Folder name")} placeholder={t("Nombre de la carpeta", "Folder name")} />
          <button type="submit">{t("Guardar", "Save")}</button>
          <button type="button" onClick={() => setEditor(null)}>{t("Cancelar", "Cancel")}</button>
        </form>
      )}

      {exporting && <p className="history-feedback" role="status">{progressText}</p>}
      {exportNote && <p className="history-feedback" role="status">{exportNote}</p>}
      {lib.error && <p className="history-feedback error" role="alert">{lib.error}</p>}

      {lib.loading ? (
        <div className="history-empty"><LoaderCircle className="loading-spinner" size={28} /> {t("Cargando tu historial...", "Loading your history...")}</div>
      ) : visible.length === 0 ? (
        <div className="history-empty"><QrCode size={40} /><p>{lib.items.length === 0 ? t("No hay códigos en esta vista.", "There are no codes in this view.") : t("No encontramos códigos con esos filtros.", "We found no codes with those filters.")}</p></div>
      ) : (
        <div className="history-grid">
          {visible.map((item) => {
            const isStatic = lib.kind === "static";
            const title = isStatic ? item.name || (item.qr_type === "whatsapp" ? t("Código de WhatsApp", "WhatsApp code") : t("Página web", "Web page")) : item.title || item.slug;
            const detail = isStatic ? item.content : publicUrl(lib.kind, item.slug);
            return (
              <article className="history-card" key={item.id}>
                <div className="history-card-icon"><QrCode size={34} /></div>
                <div className="history-card-content">
                  <h2>{title}</h2>
                  <p title={detail}>{detail}</p>
                  <div className="history-card-meta">
                    <span>{isStatic ? (item.qr_type === "whatsapp" ? "WhatsApp" : t("Enlace", "Link")) : lib.kind === "dynamic" ? t("Dinámico", "Dynamic") : t("Enlace corto", "Short link")}</span>
                    {!isStatic && <span>{t(`${item.click_count ?? 0} escaneos`, `${item.click_count ?? 0} scans`)}</span>}
                    {item.folder_id && <span className="history-folder-chip">{folderName(item.folder_id)}</span>}
                    <time>{formatDate(item.created_at)}</time>
                  </div>
                  <div className="history-card-actions">
                    {isStatic && <button type="button" onClick={() => restoreHistoryItem(item)}><RotateCcw size={15} /> {t("Recuperar diseño", "Restore design")}</button>}
                    <select value={item.folder_id || ""} onChange={(event) => lib.move(item, event.target.value || null)} aria-label={`${t("Mover a…", "Move to…")} ${title}`}>
                      <option value="">{t("Mover a… (sin carpeta)", "Move to… (no folder)")}</option>
                      {lib.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                    </select>
                    {isStatic && <button type="button" className="history-delete-button" onClick={() => removeStatic(item)} aria-label={`${t("Eliminar", "Delete")} ${title}`}><Trash2 size={15} /> {t("Eliminar", "Delete")}</button>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {lib.hasMore && !lib.loading && (
        <div className="history-load-more"><button type="button" className="history-clear-button" onClick={lib.loadMore} disabled={lib.loadingMore}>{lib.loadingMore ? t("Cargando...", "Loading...") : t("Cargar más", "Load more")}</button></div>
      )}
    </>
  );
}
