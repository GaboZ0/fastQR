// Carpetas para organizar QR estáticos, dinámicos y enlaces cortos (tabla qr_folders, ver la migración
// 20261203003000_carpetas_qr.sql). Todo lo que importa lo vuelve a validar la base con RLS.
import { supabase } from "./supabase";
import { tx } from "../i18n";

export const FOLDER_LIMIT = 50;
export const MAX_FOLDER_NAME = 60;
export const PAGE_SIZE = 20;
export const NO_FOLDER = "__none__";
export const PUBLIC_BASE_URL = "https://www.fastqr.com.ar";

// Nunca se pide destination_url: ni la lista ni la exportación lo necesitan.
export const KINDS = {
  static: { table: "qr_history", columns: "id, name, qr_type, content, design, created_at, folder_id" },
  dynamic: { table: "dynamic_qrs", columns: "id, slug, title, click_count, is_active, created_at, folder_id" },
  link: { table: "short_links", columns: "id, slug, title, click_count, created_at, folder_id" },
};

const FOLDER_COLUMNS = "id, name, color, created_at";

export class FolderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export const publicUrl = (kind, slug) => `${PUBLIC_BASE_URL}/${kind === "dynamic" ? "d" : "s"}/${encodeURIComponent(slug)}`;

export function folderErrorMessage(error, language = "es") {
  const code = error?.code;
  const message = String(error?.message || "");
  if (message.includes("FOLDER_LIMIT_REACHED")) {
    return tx(language, `Llegaste al máximo de ${FOLDER_LIMIT} carpetas. Borrá alguna para crear otra.`, `You reached the limit of ${FOLDER_LIMIT} folders. Delete one to create another.`);
  }
  if (code === "23505" || /duplicate key|qr_folders_user_name_uidx/i.test(message)) {
    return tx(language, "Ya tenés una carpeta con ese nombre.", "You already have a folder with that name.");
  }
  if (code === "EMPTY_NAME") return tx(language, "Escribí un nombre para la carpeta.", "Enter a name for the folder.");
  if (code === "NAME_TOO_LONG") return tx(language, `El nombre puede tener hasta ${MAX_FOLDER_NAME} caracteres.`, `The name can have up to ${MAX_FOLDER_NAME} characters.`);
  return tx(language, "No pudimos completar la acción. Intentá nuevamente.", "We couldn't complete the action. Please try again.");
}

function cleanName(name) {
  const clean = String(name ?? "").trim();
  if (!clean) throw new FolderError("EMPTY_NAME");
  if (clean.length > MAX_FOLDER_NAME) throw new FolderError("NAME_TOO_LONG");
  return clean;
}

export async function listFolders(userId) {
  const { data, error } = await supabase.from("qr_folders").select(FOLDER_COLUMNS).eq("user_id", userId).order("name", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function createFolder(userId, name) {
  const { data, error } = await supabase.from("qr_folders").insert({ user_id: userId, name: cleanName(name) }).select(FOLDER_COLUMNS).single();
  if (error) throw error;
  return data;
}

export async function renameFolder(userId, folderId, name) {
  const { data, error } = await supabase.from("qr_folders").update({ name: cleanName(name) }).eq("id", folderId).eq("user_id", userId).select(FOLDER_COLUMNS).single();
  if (error) throw error;
  return data;
}

// La base deja los QR de esa carpeta sin carpeta (ON DELETE SET NULL).
export async function deleteFolder(userId, folderId) {
  const { error } = await supabase.from("qr_folders").delete().eq("id", folderId).eq("user_id", userId);
  if (error) throw error;
}

// Mover = UPDATE de la única columna folder_id.
export async function moveItem(kind, userId, itemId, folderId) {
  const { error } = await supabase.from(KINDS[kind].table).update({ folder_id: folderId || null }).eq("id", itemId).eq("user_id", userId);
  if (error) throw error;
}

/**
 * Una página de ítems, del más nuevo al más viejo. Pide una fila de más para saber si hay otra página.
 * @param {{ kind: "static"|"dynamic"|"link", userId: string, folderId?: string|null, page?: number, pageSize?: number }} options
 */
export async function fetchItemsPage({ kind, userId, folderId = null, page = 0, pageSize = PAGE_SIZE }) {
  const { table, columns } = KINDS[kind];
  let query = supabase.from(table).select(columns).eq("user_id", userId);
  if (folderId === NO_FOLDER) query = query.is("folder_id", null);
  else if (folderId) query = query.eq("folder_id", folderId);
  const start = page * pageSize;
  const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(start, start + pageSize);
  if (error) throw error;
  const rows = data || [];
  return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}
