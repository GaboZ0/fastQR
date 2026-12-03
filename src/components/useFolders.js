// Estado de la biblioteca de QR del historial: carpetas, pestaña (estáticos / dinámicos / enlaces),
// filtro por carpeta y paginación con «Cargar más». La lógica de datos vive en src/lib/folders.js.
import { useCallback, useEffect, useRef, useState } from "react";
import { createFolder, deleteFolder, fetchItemsPage, folderErrorMessage, listFolders, moveItem, NO_FOLDER, renameFolder } from "../lib/folders";

export function useFolders({ userId, language = "es" }) {
  const [folders, setFolders] = useState([]);
  const [kind, setKind] = useState("static");
  const [folderFilter, setFolderFilter] = useState(null);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const requestId = useRef(0);
  const queryKey = `${userId}|${kind}|${folderFilter}|${reloadTick}`;
  const loading = loadedKey !== queryKey;

  // El idioma va en una ref para que cambiarlo no recree `fail` ni dispare una recarga de la primera página.
  const languageRef = useRef(language);
  languageRef.current = language;
  const fail = useCallback((err) => { setError(folderErrorMessage(err, languageRef.current)); return false; }, []);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    listFolders(userId).then((list) => { if (active) setFolders(list); }).catch((err) => { if (active) fail(err); });
    return () => { active = false; };
  }, [userId, fail]);

  useEffect(() => {
    if (!userId) return undefined;
    const id = ++requestId.current;
    fetchItemsPage({ kind, userId, folderId: folderFilter, page: 0 })
      .then((result) => { if (id === requestId.current) { setError(""); setItems(result.items); setHasMore(result.hasMore); setPage(0); } })
      .catch((err) => { if (id === requestId.current) { setItems([]); setHasMore(false); fail(err); } })
      .finally(() => { if (id === requestId.current) setLoadedKey(queryKey); });
    return () => { requestId.current += 1; };
  }, [userId, kind, folderFilter, reloadTick, queryKey, fail]);

  const loadMore = useCallback(async () => {
    if (!userId || loadingMore || !hasMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const result = await fetchItemsPage({ kind, userId, folderId: folderFilter, page: page + 1 });
      if (id !== requestId.current) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.items.filter((item) => !seen.has(item.id))];
      });
      setHasMore(result.hasMore);
      setPage(page + 1);
    } catch (err) { fail(err); } finally { setLoadingMore(false); }
  }, [userId, kind, folderFilter, page, hasMore, loadingMore, fail]);

  const create = useCallback(async (name) => {
    setError("");
    try {
      const folder = await createFolder(userId, name);
      setFolders((list) => [...list, folder].sort((a, b) => a.name.localeCompare(b.name)));
      return folder;
    } catch (err) { fail(err); return null; }
  }, [userId, fail]);

  const rename = useCallback(async (folderId, name) => {
    setError("");
    try {
      const folder = await renameFolder(userId, folderId, name);
      setFolders((list) => list.map((f) => (f.id === folderId ? folder : f)).sort((a, b) => a.name.localeCompare(b.name)));
      return true;
    } catch (err) { return fail(err); }
  }, [userId, fail]);

  const remove = useCallback(async (folderId) => {
    setError("");
    try {
      await deleteFolder(userId, folderId);
      setFolders((list) => list.filter((f) => f.id !== folderId));
      if (folderFilter === folderId) setFolderFilter(null);
      else setReloadTick((n) => n + 1);
      return true;
    } catch (err) { return fail(err); }
  }, [userId, folderFilter, fail]);

  const move = useCallback(async (item, folderId) => {
    setError("");
    try {
      await moveItem(kind, userId, item.id, folderId);
      const stays = folderFilter === null || (folderFilter === NO_FOLDER ? !folderId : folderFilter === folderId);
      setItems((list) => (stays ? list.map((it) => (it.id === item.id ? { ...it, folder_id: folderId || null } : it)) : list.filter((it) => it.id !== item.id)));
      return true;
    } catch (err) { return fail(err); }
  }, [kind, userId, folderFilter, fail]);

  const removeLocal = useCallback((itemId) => setItems((list) => list.filter((it) => it.id !== itemId)), []);
  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  return { folders, kind, setKind, folderFilter, setFolderFilter, items, hasMore, loading, loadingMore, error, setError, loadMore, create, rename, remove, move, removeLocal, reload };
}
