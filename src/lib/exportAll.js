// Exportar todo: CSV con todos los QR del usuario y ZIP con un PNG por QR. Todo ocurre en el navegador.
// Se importa bajo demanda desde la página del historial. Los dinámicos y enlaces exportan la URL pública
// (/d/:slug, /s/:slug): el destino nunca se pide ni se exporta.
import { supabase } from "./supabase";
import { tx } from "../i18n";
import { csvRow } from "./csvEscape";
import { KINDS, listFolders, publicUrl } from "./folders";

export const EXPORT_PAGE_SIZE = 500;
export const MAX_EXPORT_ROWS = 2000;
// Por encima de esto un QR deja de ser legible o directamente no se puede generar.
const MAX_QR_CHARS = 1200;
const BOM = "﻿";
const EOL = "\r\n";
const ORDER = ["static", "dynamic", "link"];
const ZIP_PREFIX = { static: "estatico", dynamic: "dinamico", link: "enlace" };

const abortError = () => new DOMException("Cancelado", "AbortError");

function toRow(kind, item, folderNames) {
  const isStatic = kind === "static";
  return {
    kind,
    name: (isStatic ? item.name : item.title) || (isStatic ? "" : item.slug) || "",
    value: isStatic ? item.content : publicUrl(kind, item.slug),
    folder: folderNames.get(item.folder_id) || "",
    createdAt: item.created_at,
    clicks: isStatic ? null : item.click_count ?? 0,
    active: kind === "dynamic" ? item.is_active !== false : null,
  };
}

/**
 * Lee todas las filas del usuario de a 500 por pedido, hasta `maxRows` en total.
 * @returns {Promise<{ rows: object[], truncated: boolean }>} `truncated` es true si quedaban filas sin leer.
 */
export async function collectRows({ userId, maxRows = MAX_EXPORT_ROWS, onProgress, signal } = {}) {
  const folderNames = new Map((await listFolders(userId)).map((folder) => [folder.id, folder.name]));
  const rows = [];
  let truncated = false;

  for (const kind of ORDER) {
    const { table, columns } = KINDS[kind];
    let offset = 0;
    for (;;) {
      if (signal?.aborted) throw abortError();
      // Se pide una fila de más que lo que falta para saber si el tope dejó datos afuera.
      const want = Math.min(EXPORT_PAGE_SIZE, maxRows - rows.length + 1);
      const { data, error } = await supabase
        .from(table).select(columns).eq("user_id", userId)
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(offset, offset + want - 1);
      if (error) throw error;
      const page = data || [];
      const room = maxRows - rows.length;
      page.slice(0, room).forEach((item) => rows.push(toRow(kind, item, folderNames)));
      onProgress?.({ phase: "fetch", done: rows.length });
      if (page.length > room) { truncated = true; break; }
      if (page.length < want) break;
      offset += page.length;
    }
    if (truncated) break;
  }
  return { rows, truncated };
}

export function buildExportCsv(rows, { language = "es" } = {}) {
  const t = (es, en) => tx(language, es, en);
  const label = { static: t("Estático", "Static"), dynamic: t("Dinámico", "Dynamic"), link: t("Enlace corto", "Short link") };
  const header = [t("Tipo", "Type"), t("Nombre", "Name"), t("Contenido o enlace", "Content or link"), t("Carpeta", "Folder"), t("Creado", "Created"), t("Escaneos o clics", "Scans or clicks"), t("Activo", "Active")];
  const lines = [csvRow(header)];
  for (const r of rows) {
    const active = r.active === null ? "" : r.active ? t("Sí", "Yes") : "No";
    lines.push(csvRow([label[r.kind], r.name, r.value, r.folder, r.createdAt, r.clicks, active]));
  }
  return BOM + lines.join(EOL) + EOL;
}

function fileSlug(text) {
  const base = String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base.slice(0, 40).replace(/-+$/, "") || "qr";
}

/** ZIP con un PNG por fila. Se omiten (y se cuentan) los contenidos demasiado largos para un QR. */
export async function buildExportZip(rows, { onProgress, signal } = {}) {
  const entries = [];
  let skipped = 0;
  rows.forEach((r, i) => {
    if (!r.value || String(r.value).length > MAX_QR_CHARS) { skipped += 1; return; }
    entries.push({ name: `${ZIP_PREFIX[r.kind]}-${String(i + 1).padStart(4, "0")}-${fileSlug(r.name)}`, url: String(r.value) });
  });
  const { generateBulkZip } = await import("./bulkQr");
  const blob = await generateBulkZip(entries, { signal, onProgress: (done, total) => onProgress?.({ phase: "zip", done, total }) });
  return { blob, skipped };
}

/**
 * Hace todo el trabajo y devuelve los archivos listos para descargar.
 * @returns {Promise<{ count: number, truncated: boolean, skipped: number, csvBlob: Blob|null, zipBlob: Blob|null }>}
 */
export async function exportAll({ userId, language = "es", onProgress, signal, maxRows = MAX_EXPORT_ROWS } = {}) {
  const { rows, truncated } = await collectRows({ userId, maxRows, onProgress, signal });
  if (rows.length === 0) return { count: 0, truncated, skipped: 0, csvBlob: null, zipBlob: null };
  const csvBlob = new Blob([buildExportCsv(rows, { language })], { type: "text/csv;charset=utf-8" });
  const { blob: zipBlob, skipped } = await buildExportZip(rows, { onProgress, signal });
  return { count: rows.length, truncated, skipped, csvBlob, zipBlob };
}

/** Descarga el CSV y el ZIP que devolvió exportAll. */
export async function downloadExport({ csvBlob, zipBlob }) {
  const { downloadBlob } = await import("./bulkQr");
  const day = new Date().toISOString().slice(0, 10);
  if (csvBlob) downloadBlob(csvBlob, `fastqr-todo-${day}.csv`);
  if (zipBlob) downloadBlob(zipBlob, `fastqr-todo-${day}.zip`);
}
