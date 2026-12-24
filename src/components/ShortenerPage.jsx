import { useCallback, useEffect, useState } from "react";
import { tx, translateText } from "../i18n";
import { Copy, ExternalLink, Link2, LoaderCircle, QrCode, Trash2, WandSparkles } from "lucide-react";
import { supabase } from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
import { fetchPlanUsage, functionErrorMessage, notifyUsageChanged } from "../lib/planUsage";

const PUBLIC_BASE_URL = "https://www.fastqr.com.ar";
function normalizeUrl(value) {
  const raw = value.trim();
  if (!raw) throw new Error("Ingresá una dirección web.");
  let parsed;
  try { parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); }
  catch { throw new Error("La dirección ingresada no es válida."); }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Solo se permiten direcciones HTTP o HTTPS.");
  if (!parsed.hostname || parsed.hostname.includes(" ")) throw new Error("Ingresá un dominio válido.");
  if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(parsed.hostname.toLowerCase())) {
    throw new Error("No se permiten direcciones locales.");
  }
  return parsed.toString();
}

export default function ShortenerPage({language = "es",  user, onRequireAuth, onCreateQr, notify }) {
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
  const [destination, setDestination] = useState("");
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creditBalance, setCreditBalance] = useState(null);
  const [unlimitedAccess, setUnlimitedAccess] = useState(false);
  
  const [editingId, setEditingId] = useState("");
  const [editingDestination, setEditingDestination] = useState("");

  const loadLinks = useCallback(async () => {
    if (!user) { setLinks([]); setLoading(false); return; }
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from("short_links")
      .select("id, slug, destination_url, title, click_count, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (queryError) { const message=friendlyError(queryError,"No pudimos cargar tus enlaces."); setError(message); notify?.(message,"error"); }
    else { setLinks(data || []); setError(""); }
    setLoading(false);
  }, [user, notify]);

  const loadCredits = useCallback(async () => {
    if (!user) { setCreditBalance(null); setUnlimitedAccess(false); return; }
    try {
      const usage = await fetchPlanUsage();
      setCreditBalance({ used: Number(usage.linkUsed || 0), limit: usage.linkLimit });
      setUnlimitedAccess(usage.unlimited === true);
    } catch { setCreditBalance(null); }
  }, [user]);

  useEffect(() => { loadLinks(); loadCredits(); }, [loadLinks, loadCredits]);

  const createLink = async (event) => {
    event.preventDefault();
    if (!user) { onRequireAuth?.(); return; }
    setError(""); setNotice("");
    let normalized;
    try { normalized = normalizeUrl(destination); }
    catch (validationError) { setError(translateText(language, validationError.message)); notify?.(validationError.message, "warning"); return; }
    setCreating(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("credits-create-short-link", {
        body: {
          destinationUrl: normalized,
          title: new URL(normalized).hostname,
          requestId: crypto.randomUUID(),
        },
      });
      if (invokeError) throw new Error(await functionErrorMessage(invokeError, data, "No pudimos crear el enlace."));
      if (!data?.success || !data.link) throw new Error(friendlyError(data?.error,"No pudimos crear el enlace."));
      setLinks((current) => [data.link, ...current]);
      setDestination("");
      setNotice(tr("¡Enlace corto creado correctamente!", "Short link created successfully!"));
      notify?.(T("¡Enlace corto creado correctamente!"), "success");
      await loadCredits();
      notifyUsageChanged();
    } catch (createError) {
      const message = translateText(language, createError?.message || "No pudimos crear el enlace. Intentá nuevamente.");
      setError(message);
      notify?.(message, "error");
    } finally {
      setCreating(false);
    }
  };

  const saveDestination = async (item) => {
    let normalized;
    try { normalized = normalizeUrl(editingDestination); }
    catch (validationError) { setError(translateText(language, validationError.message)); return; }
    setDeleting(item.id); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("credits-update-resource", {
        body: { resourceType: "short_link", resourceId: item.id, destinationUrl: normalized },
      });
      if (invokeError) throw new Error(friendlyError(data?.error || invokeError,"No pudimos actualizar el destino."));
      if (!data?.success) throw new Error(friendlyError(data?.error,"No pudimos actualizar el destino."));
      setEditingId(""); setEditingDestination("");
      setLinks((current) => current.map((link) => link.id === item.id ? { ...link, destination_url: normalized } : link));
      setNotice(tr("Destino actualizado. No se consumió ningún crédito.", "Destination updated. No credits were used."));
    } catch (updateError) {
      const message=friendlyError(updateError,"No pudimos actualizar el destino."); setError(message); notify?.(message,"error");
    } finally { setDeleting(""); }
  };

  const copyLink = async (slug) => {
    const shortUrl = `${PUBLIC_BASE_URL}/s/${slug}`;
    try { await navigator.clipboard.writeText(shortUrl); setNotice(tr("Enlace copiado al portapapeles.", "Link copied to clipboard.")); notify?.(T("Enlace copiado al portapapeles."), "success"); }
    catch { setError(T("El navegador no permitió copiar el enlace. Seleccionalo manualmente.")); notify?.(T("No se pudo copiar el enlace. Seleccionalo manualmente."), "warning"); }
  };

  const deleteLink = async (id) => {
    if (!window.confirm(T("¿Querés eliminar este enlace corto? Las visitas futuras dejarán de redirigir y se liberará su cupo."))) return;
    setDeleting(id); setError(""); setNotice("");
    const { error: deleteError } = await supabase.from("short_links").delete().eq("id", id).eq("user_id", user.id);
    if (deleteError) { const message=friendlyError(deleteError,"No pudimos eliminar el enlace."); setError(message); notify?.(message,"error"); }
    else { setLinks((current) => current.filter((item) => item.id !== id)); setNotice(tr("Enlace eliminado. Se liberó un cupo.", "Link deleted. A slot was freed up.")); notify?.(T("Enlace eliminado."), "success"); loadCredits(); notifyUsageChanged(); }
    setDeleting("");
  };

  return (
    <div className="shortener-page">
      <section className="shortener-intro">
        <span className="eyebrow">{tr("HERRAMIENTA fastqr", "fastqr TOOL")}</span>
        <h1>{tr("Acortador de enlaces.", "Link shortener.")}</h1>
        <p>{tr("Convertí direcciones largas en enlaces simples, fáciles de compartir y listos para convertir en un código QR.", "Turn long URLs into simple, easy-to-share links that are ready to become QR codes.")}</p>
      </section>

      <section className="shortener-panel">
        <div className="shortener-panel-heading"><span className="shortener-icon"><Link2 size={22} /></span><div><h2>{tr("Crear enlace corto", "Create short link")}</h2><p>{tr("El destino debe ser una dirección web pública. Cada enlace usa un cupo de tu plan; si lo borrás, el cupo se libera.", "The destination must be a public web address. Each link uses one slot of your plan; deleting it frees the slot.")}</p></div></div>
        {!user ? (
          <div className="shortener-login"><p>{tr("Iniciá sesión o creá una cuenta para administrar tus enlaces. Los enlaces creados podrán abrirse sin iniciar sesión.", "Sign in or create an account to manage your links. Created links can be opened without signing in.")}</p><button type="button" className="shortener-primary" onClick={onRequireAuth}>{tr("Ingresar o registrarme", "Sign in or create an account")}</button></div>
        ) : (
          <form className="shortener-form" onSubmit={createLink}>
            <label htmlFor="shortener-destination">{tr("URL de destino", "Destination URL")}</label>
            <div className="shortener-input-row"><input id="shortener-destination" type="text" inputMode="url" placeholder="https://ejemplo.com/una-direccion-muy-larga" value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={2048} required /><button type="submit" className="shortener-primary" disabled={creating}>{creating ? <LoaderCircle className="loading-spinner" size={17} /> : <WandSparkles size={17} />}{creating ? "Creando..." : T("Acortar enlace")}</button></div>
            <small>{tr("Podés pegar la dirección con o sin https://", "You can paste the address with or without https://")}</small>
            {creditBalance !== null && <small>{unlimitedAccess ? T("Acceso ilimitado habilitado para tu cuenta CEO.") : tr(`Usás ${creditBalance.used} de ${creditBalance.limit} enlaces cortos de tu plan.`, `You're using ${creditBalance.used} of ${creditBalance.limit} short links in your plan.`)}</small>}
          </form>
        )}

        {error && <p className="shortener-feedback error" role="alert">{error}</p>}
        {notice && <p className="shortener-feedback success" role="status">{notice}</p>}
      </section>

      <section className="shortener-list-section">
        <div className="shortener-list-heading"><div><h2>{tr("Mis enlaces", "My links")}</h2><p>{user ? tr(`${links.length} enlace${links.length === 1 ? "" : "s"} creado${links.length === 1 ? "" : "s"}`, `${links.length} link${links.length === 1 ? "" : "s"} created`) : T("Tus enlaces aparecerán acá cuando inicies sesión.")}</p></div>{user && <button type="button" className="shortener-refresh" onClick={loadLinks}>{tr("Actualizar", "Refresh")}</button>}</div>
        {!user ? <div className="shortener-empty"><Link2 size={34} /><p>{tr("Iniciá sesión para consultar y administrar tus enlaces cortos.", "Sign in to view and manage your short links.")}</p></div> : loading ? <div className="shortener-empty"><LoaderCircle className="loading-spinner" size={28} /><p>{tr("Cargando tus enlaces...", "Loading your links...")}</p></div> : links.length === 0 ? <div className="shortener-empty"><Link2 size={36} /><h3>{tr("Todavía no creaste enlaces", "You haven't created any links yet")}</h3><p>{tr("Cuando acortes tu primera dirección, aparecerá en esta lista.", "Your first shortened link will appear here.")}</p></div> : (
          <div className="shortener-links">{links.map((item) => {
            const shortUrl = `${PUBLIC_BASE_URL}/s/${item.slug}`;
            return <article className="shortener-link-card" key={item.id}>
              <div className="shortener-link-main"><a href={shortUrl} target="_blank" rel="noreferrer">{shortUrl} <ExternalLink size={13} /></a><p title={item.destination_url}>{item.destination_url}</p><div className="shortener-link-meta"><span>{Number(item.click_count || 0)} visitas</span><span>{new Date(item.created_at).toLocaleDateString("es-AR")}</span></div></div>
              {editingId === item.id ? (
                <div className="shortener-form">
                  <label htmlFor={`short-edit-${item.id}`}>{tr("Nuevo destino", "New destination")}</label>
                  <input id={`short-edit-${item.id}`} value={editingDestination} onChange={(event) => setEditingDestination(event.target.value)} maxLength={2048} />
                  <div className="shortener-link-actions">
                    <button type="button" onClick={() => saveDestination(item)} disabled={deleting === item.id}>{tr("Guardar destino", "Save destination")}</button>
                    <button type="button" onClick={() => { setEditingId(""); setEditingDestination(""); }}>{tr("Cancelar", "Cancel")}</button>
                  </div>
                </div>
              ) : (
                <div className="shortener-link-actions">
                  <button type="button" onClick={() => copyLink(item.slug)}><Copy size={15} /> {T("Copiar")}</button>
                  <button type="button" onClick={() => onCreateQr?.(shortUrl)}><QrCode size={15} /> {T("Crear QR")}</button>
                  <button type="button" onClick={() => { setEditingId(item.id); setEditingDestination(item.destination_url); }}>{tr("Cambiar destino", "Change destination")}</button>
                  <button type="button" className="danger" onClick={() => deleteLink(item.id)} disabled={deleting === item.id}>{deleting === item.id ? <LoaderCircle className="loading-spinner" size={15} /> : <Trash2 size={15} />} Eliminar</button>
                </div>
              )}
            </article>;
          })}</div>
        )}
      </section>
      <p className="shortener-disclaimer">{tr("Compartí únicamente enlaces de sitios confiables. fastqr no controla el contenido de las páginas de destino.", "Only share links to trusted websites. fastqr does not control the content of destination pages.")}</p>
    </div>
  );
}
