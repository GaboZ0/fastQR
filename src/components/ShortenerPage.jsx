import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, Link2, LoaderCircle, QrCode, RefreshCw, Trash2, WandSparkles, Wallet } from "lucide-react";
import { supabase } from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
import "../styles/shortener.css";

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

export default function ShortenerPage({ user, onRequireAuth, onCreateQr, notify }) {
  const [destination, setDestination] = useState("");
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creditBalance, setCreditBalance] = useState(null);
  const [dailyBalance, setDailyBalance] = useState(0);
  const [purchasedBalance, setPurchasedBalance] = useState(0);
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
    if (!user) { setCreditBalance(null); setDailyBalance(0); setPurchasedBalance(0); setUnlimitedAccess(false); return; }
    const { data, error: balanceError } = await supabase.functions.invoke("credits-get-balance", { body: {} });
    if (balanceError || !data?.success) { setCreditBalance(null); return; }
    const daily = Number(data.dailyBalance ?? data.balance?.daily ?? 0);
    const purchased = Number(data.purchasedBalance ?? data.balance?.purchased ?? 0);
    setDailyBalance(daily);
    setPurchasedBalance(purchased);
    setCreditBalance(Number(data.totalBalance ?? data.balance?.unified ?? (daily + purchased)));
    setUnlimitedAccess(data.unlimited === true);
  }, [user]);

  useEffect(() => { loadLinks(); loadCredits(); }, [loadLinks, loadCredits]);

  const createLink = async (event) => {
    event.preventDefault();
    if (!user) { onRequireAuth?.(); return; }
    setError(""); setNotice("");
    let normalized;
    try { normalized = normalizeUrl(destination); }
    catch (validationError) { setError(validationError.message); notify?.(validationError.message, "warning"); return; }
    setCreating(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("credits-create-short-link", {
        body: {
          destinationUrl: normalized,
          title: new URL(normalized).hostname,
          requestId: crypto.randomUUID(),
        },
      });
      if (invokeError) throw new Error(friendlyError(data?.error || invokeError,"No pudimos crear el enlace."));
      if (!data?.success || !data.link) throw new Error(friendlyError(data?.error,"No pudimos crear el enlace."));
      setLinks((current) => [data.link, ...current]);
      setDestination("");
      setNotice("¡Enlace corto creado correctamente!");
      notify?.("¡Enlace corto creado correctamente!", "success");
      await loadCredits();
    } catch (createError) {
      const message = friendlyError(createError,"No pudimos crear el enlace. Intentá nuevamente.");
      setError(message);
      notify?.(message, "error");
    } finally {
      setCreating(false);
    }
  };

  const saveDestination = async (item) => {
    let normalized;
    try { normalized = normalizeUrl(editingDestination); }
    catch (validationError) { setError(validationError.message); return; }
    setDeleting(item.id); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("credits-update-resource", {
        body: { resourceType: "short_link", resourceId: item.id, destinationUrl: normalized },
      });
      if (invokeError) throw new Error(friendlyError(data?.error || invokeError,"No pudimos actualizar el destino."));
      if (!data?.success) throw new Error(friendlyError(data?.error,"No pudimos actualizar el destino."));
      setEditingId(""); setEditingDestination("");
      setLinks((current) => current.map((link) => link.id === item.id ? { ...link, destination_url: normalized } : link));
      setNotice("Destino actualizado. No se consumió ningún crédito.");
    } catch (updateError) {
      const message=friendlyError(updateError,"No pudimos actualizar el destino."); setError(message); notify?.(message,"error");
    } finally { setDeleting(""); }
  };

  const copyLink = async (slug) => {
    const shortUrl = `${PUBLIC_BASE_URL}/s/${slug}`;
    try { await navigator.clipboard.writeText(shortUrl); setNotice("Enlace copiado al portapapeles."); notify?.("Enlace copiado al portapapeles.", "success"); }
    catch { setError("El navegador no permitió copiar el enlace. Seleccionalo manualmente."); notify?.("No se pudo copiar el enlace. Seleccionalo manualmente.", "warning"); }
  };

  const deleteLink = async (id) => {
    if (!window.confirm("¿Querés eliminar este enlace corto? Las visitas futuras dejarán de redirigir. El crédito utilizado no se reintegra. El crédito utilizado no se reintegra.")) return;
    setDeleting(id); setError(""); setNotice("");
    const { error: deleteError } = await supabase.from("short_links").delete().eq("id", id).eq("user_id", user.id);
    if (deleteError) { const message=friendlyError(deleteError,"No pudimos eliminar el enlace."); setError(message); notify?.(message,"error"); }
    else { setLinks((current) => current.filter((item) => item.id !== id)); setNotice("Enlace eliminado."); notify?.("Enlace eliminado.", "success"); }
    setDeleting("");
  };

  return (
    <main className="shortener-page">
      <section className="shortener-intro">
        <span className="eyebrow">HERRAMIENTA FASTQR</span>
        <h1>Acortador de enlaces.</h1>
        <p>Convertí direcciones largas en enlaces simples, fáciles de compartir y listos para convertir en un código QR.</p>
      </section>

      {user && <section className="dashboard-wallet" aria-label="Saldo de créditos"><div className="dashboard-wallet-main"><span className="dashboard-wallet-icon"><Wallet size={22} /></span><div className="dashboard-wallet-copy"><span className="dashboard-wallet-eyebrow">TU SALDO DISPONIBLE</span><strong>{creditBalance === null ? <LoaderCircle size={22} className="loading-spinner" /> : unlimitedAccess ? "Ilimitado" : creditBalance.toLocaleString("es-AR")}</strong><small>Créditos totales para crear enlaces cortos</small></div></div><div className="dashboard-wallet-breakdown"><div><span>Diarios</span><strong>{creditBalance === null ? "—" : unlimitedAccess ? "—" : dailyBalance.toLocaleString("es-AR")}</strong></div><div><span>Comprados</span><strong>{creditBalance === null ? "—" : purchasedBalance.toLocaleString("es-AR")}</strong></div></div><div className="dashboard-wallet-actions"><button type="button" onClick={loadCredits} disabled={creditBalance === null}><RefreshCw size={15} /> Actualizar saldo</button></div></section>}
      <section className="shortener-panel">
        <div className="shortener-panel-heading"><span className="shortener-icon"><Link2 size={22} /></span><div><h2>Crear enlace corto</h2><p>El destino debe ser una dirección web pública. Cada enlace corto consume 15 créditos.</p></div></div>
        {!user ? (
          <div className="shortener-login"><p>Iniciá sesión o creá una cuenta para administrar tus enlaces. Los enlaces creados podrán abrirse sin iniciar sesión.</p><button type="button" className="shortener-primary" onClick={onRequireAuth}>Ingresar o registrarme</button></div>
        ) : (
          <form className="shortener-form" onSubmit={createLink}>
            <label htmlFor="shortener-destination">URL de destino</label>
            <div className="shortener-input-row"><input id="shortener-destination" type="text" inputMode="url" placeholder="https://ejemplo.com/una-direccion-muy-larga" value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={2048} required /><button type="submit" className="shortener-primary" disabled={creating}>{creating ? <LoaderCircle className="loading-spinner" size={17} /> : <WandSparkles size={17} />}{creating ? "Creando..." : "Acortar enlace"}</button></div>
            <small>Podés pegar la dirección con o sin https://</small>
            {creditBalance !== null && <small>{unlimitedAccess ? "Acceso ilimitado habilitado para tu cuenta CEO." : `Créditos unificados disponibles: ${creditBalance}`}</small>}
          </form>
        )}

        {error && <p className="shortener-feedback error" role="alert">{error}</p>}
        {notice && <p className="shortener-feedback success" role="status">{notice}</p>}
      </section>

      <section className="shortener-list-section">
        <div className="shortener-list-heading"><div><h2>Mis enlaces</h2><p>{user ? `${links.length} enlace${links.length === 1 ? "" : "s"} creado${links.length === 1 ? "" : "s"}` : "Tus enlaces aparecerán acá cuando inicies sesión."}</p></div>{user && <button type="button" className="shortener-refresh" onClick={loadLinks}>Actualizar</button>}</div>
        {!user ? <div className="shortener-empty"><Link2 size={34} /><p>Iniciá sesión para consultar y administrar tus enlaces cortos.</p></div> : loading ? <div className="shortener-empty"><LoaderCircle className="loading-spinner" size={28} /><p>Cargando tus enlaces...</p></div> : links.length === 0 ? <div className="shortener-empty"><Link2 size={36} /><h3>Todavía no creaste enlaces</h3><p>Cuando acortes tu primera dirección, aparecerá en esta lista.</p></div> : (
          <div className="shortener-links">{links.map((item) => {
            const shortUrl = `${PUBLIC_BASE_URL}/s/${item.slug}`;
            return <article className="shortener-link-card" key={item.id}>
              <div className="shortener-link-main"><a href={shortUrl} target="_blank" rel="noreferrer">{shortUrl} <ExternalLink size={13} /></a><p title={item.destination_url}>{item.destination_url}</p><div className="shortener-link-meta"><span>{Number(item.click_count || 0)} visitas</span><span>{new Date(item.created_at).toLocaleDateString("es-AR")}</span></div></div>
              {editingId === item.id ? (
                <div className="shortener-form">
                  <label htmlFor={`short-edit-${item.id}`}>Nuevo destino</label>
                  <input id={`short-edit-${item.id}`} value={editingDestination} onChange={(event) => setEditingDestination(event.target.value)} maxLength={2048} />
                  <div className="shortener-link-actions">
                    <button type="button" onClick={() => saveDestination(item)} disabled={deleting === item.id}>Guardar destino</button>
                    <button type="button" onClick={() => { setEditingId(""); setEditingDestination(""); }}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <div className="shortener-link-actions">
                  <button type="button" onClick={() => copyLink(item.slug)}><Copy size={15} /> Copiar</button>
                  <button type="button" onClick={() => onCreateQr?.(shortUrl)}><QrCode size={15} /> Crear QR</button>
                  <button type="button" onClick={() => { setEditingId(item.id); setEditingDestination(item.destination_url); }}>Cambiar destino</button>
                  <button type="button" className="danger" onClick={() => deleteLink(item.id)} disabled={deleting === item.id}>{deleting === item.id ? <LoaderCircle className="loading-spinner" size={15} /> : <Trash2 size={15} />} Eliminar</button>
                </div>
              )}
            </article>;
          })}</div>
        )}
      </section>
      <p className="shortener-disclaimer">Compartí únicamente enlaces de sitios confiables. FastQR no controla el contenido de las páginas de destino.</p>
    </main>
  );
}
