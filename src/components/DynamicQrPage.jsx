import {useCallback,useEffect,useState} from "react";
import {Copy,ExternalLink,LoaderCircle,QrCode,RefreshCw,Trash2,WandSparkles} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
const BASE="https://www.fastqr.com.ar";
function normalizeUrl(value){
 const raw=value.trim();if(!raw)throw new Error("Ingresá una dirección web.");
 let parsed;try{parsed=new URL(/^https?:\/\//i.test(raw)?raw:`https://${raw}`);}catch{throw new Error("La dirección ingresada no es válida.");}
 if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)throw new Error("Ingresá una URL HTTP o HTTPS válida.");
 if(["localhost","127.0.0.1","0.0.0.0","::1"].includes(parsed.hostname.toLowerCase()))throw new Error("No se permiten direcciones locales.");
 return parsed.toString();
}
export default function DynamicQrPage({user,onRequireAuth,onCreateQr,notify}){
 const [destination,setDestination]=useState(""),[title,setTitle]=useState(""),[items,setItems]=useState([]),[balance,setBalance]=useState(null),[unlimited,setUnlimited]=useState(false),[quote,setQuote]=useState(null),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busyId,setBusyId]=useState(""),[editingId,setEditingId]=useState(""),[editingDestination,setEditingDestination]=useState("");
 const loadData=useCallback(async()=>{
  if(!user){setItems([]);setBalance(null);setUnlimited(false);setLoading(false);return;}setLoading(true);
  const [{data,error:listError},{data:credits,error:creditError}]=await Promise.all([
   supabase.from("dynamic_qrs").select("id,slug,destination_url,title,click_count,is_active,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
   supabase.functions.invoke("credits-get-balance",{body:{}})
  ]);
  if(listError)setError("No pudimos cargar tus QR dinámicos.");else{setItems(data||[]);setError("");}
  if(!creditError&&credits?.success){setBalance(Number(credits.balance?.dynamic_qr??0));setUnlimited(credits.unlimited===true);}setLoading(false);
 },[user]);
 const loadQuote=useCallback(async()=>{
  if(!user){setQuote(null);return;}
  const {data,error}=await supabase.functions.invoke("credits-get-quote",{body:{creditType:"dynamic_qr",packageQuantity:1}});
  if(!error&&data?.success)setQuote(data);else setQuote(null);
 },[user]);
 useEffect(()=>{loadData();loadQuote();},[loadData,loadQuote]);
 const createQr=async(e)=>{
  e.preventDefault();if(!user){onRequireAuth?.();return;}setError("");setNotice("");let normalized;
  try{normalized=normalizeUrl(destination);}catch(err){setError(err.message);return;}
  setCreating(true);
  try{
   const {data,error:invokeError}=await supabase.functions.invoke("credits-create-dynamic-qr",{body:{destinationUrl:normalized,title:title.trim(),requestId:crypto.randomUUID()}});
   if(invokeError)throw new Error(friendlyError(data?.error||invokeError,"No pudimos crear el QR dinámico."));if(!data?.success||!data.qr)throw new Error(friendlyError(data?.error,"No pudimos crear el QR dinámico."));
   setDestination("");setTitle("");setNotice("¡QR dinámico creado correctamente!");notify?.("¡QR dinámico creado correctamente!","success");await loadData();
  }catch(err){const message=friendlyError(err,"No pudimos crear el QR dinámico.");setError(message);notify?.(message,"error");}finally{setCreating(false);}
 };
 const updateDestination=async(item)=>{
  let normalized;try{normalized=normalizeUrl(editingDestination);}catch(err){setError(err.message);return;}
  setBusyId(item.id);setError("");setNotice("");
  try{
   const {data,error:invokeError}=await supabase.functions.invoke("credits-update-resource",{body:{resourceType:"dynamic_qr",resourceId:item.id,destinationUrl:normalized}});
   if(invokeError)throw new Error(friendlyError(data?.error||invokeError,"No pudimos actualizar el destino."));if(!data?.success)throw new Error(friendlyError(data?.error,"No pudimos actualizar el destino."));
   setEditingId("");setEditingDestination("");setNotice("Destino actualizado. El QR sigue siendo el mismo.");await loadData();
  }catch(err){const message=friendlyError(err,"No pudimos actualizar el destino.");setError(message);notify?.(message,"error");}finally{setBusyId("");}
 };
 const deleteQr=async(item)=>{
  if(!window.confirm("¿Eliminar este QR dinámico? Dejará de redirigir y el crédito utilizado no se reintegra."))return;
  setBusyId(item.id);setError("");const {error:deleteError}=await supabase.from("dynamic_qrs").delete().eq("id",item.id).eq("user_id",user.id);
  if(deleteError){const message=friendlyError(deleteError,"No pudimos eliminar el QR dinámico.");setError(message);notify?.(message,"error");}else{setItems(cur=>cur.filter(x=>x.id!==item.id));notify?.("QR dinámico eliminado. El crédito no se reintegra.","success");}setBusyId("");
 };
 const copyUrl=async(slug)=>{try{await navigator.clipboard.writeText(`${BASE}/d/${slug}`);setNotice("Enlace del QR copiado.");}catch{const message="No se pudo copiar el enlace. Seleccionalo manualmente.";setError(message);notify?.(message,"warning");}};
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">HERRAMIENTA FASTQR</span><h1>QR dinámicos.</h1><p>Creá un QR cuyo destino podés cambiar cuando quieras, sin modificar el código que ya compartiste o imprimiste.</p></section>
  <section className="shortener-panel"><div className="shortener-panel-heading"><span className="shortener-icon"><QrCode size={22}/></span><div><h2>Crear QR dinámico</h2><p>Cada creación consume un crédito. El destino se puede modificar gratis.</p></div></div>
   {!user?<div className="shortener-login"><p>Iniciá sesión para crear y administrar tus QR dinámicos.</p><button type="button" className="shortener-primary" onClick={onRequireAuth}>Ingresar o registrarme</button></div>:
   <form className="shortener-form" onSubmit={createQr}><label htmlFor="dynamic-qr-title">Nombre (opcional)</label><input id="dynamic-qr-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} placeholder="Ej. Menú del local"/><label htmlFor="dynamic-qr-destination">URL de destino</label><div className="shortener-input-row"><input id="dynamic-qr-destination" inputMode="url" value={destination} onChange={e=>setDestination(e.target.value)} maxLength={2048} placeholder="https://ejemplo.com" required/><button type="submit" className="shortener-primary" disabled={creating}>{creating?<LoaderCircle className="loading-spinner" size={17}/>:<WandSparkles size={17}/>} {creating?"Creando...":"Crear QR"}</button></div><small>{balance===null?"Consultando créditos disponibles...":(unlimited?"Acceso ilimitado habilitado para tu cuenta CEO.":`Créditos de QR dinámicos disponibles: ${balance}`)}</small></form>}
   {quote&&<p className="shortener-disclaimer">Paquete de 10 QR dinámicos: USD 1 · Cotización MEP vendedora: ARS {Number(quote.exchangeRateArs).toLocaleString("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2})} · Total estimado: ARS {Number(quote.amountArs).toLocaleString("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2})}. La compra se habilitará al conectar Mercado Pago.</p>}{error&&<p className="shortener-feedback error" role="alert">{error}</p>}{notice&&<p className="shortener-feedback success" role="status">{notice}</p>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>Mis QR dinámicos</h2><p>{user?`${items.length} QR dinámico${items.length===1?"":"s"} `:"Tus QR aparecerán acá cuando inicies sesión."}</p></div>{user&&<button type="button" className="shortener-refresh" onClick={loadData}><RefreshCw size={14}/> Actualizar</button>}</div>
   {!user?<div className="shortener-empty"><QrCode size={34}/><p>Iniciá sesión para consultar tus QR dinámicos.</p></div>:loading?<div className="shortener-empty"><LoaderCircle className="loading-spinner" size={28}/><p>Cargando tus QR...</p></div>:items.length===0?<div className="shortener-empty"><QrCode size={36}/><h3>Todavía no creaste QR dinámicos</h3><p>Cuando crees tu primer QR, aparecerá en esta lista.</p></div>:
   <div className="shortener-links">{items.map(item=>{const url=`${BASE}/d/${item.slug}`;return <article className="shortener-link-card" key={item.id}><div className="shortener-link-main"><strong>{item.title||"QR dinámico"}</strong><a href={url} target="_blank" rel="noreferrer">{url} <ExternalLink size={13}/></a><p title={item.destination_url}>{item.destination_url}</p><div className="shortener-link-meta"><span>{Number(item.click_count||0)} visitas</span><span>{new Date(item.created_at).toLocaleDateString("es-AR")}</span></div></div>
    {editingId===item.id?<div className="shortener-form"><label htmlFor={`edit-${item.id}`}>Nuevo destino</label><input id={`edit-${item.id}`} value={editingDestination} onChange={e=>setEditingDestination(e.target.value)} maxLength={2048}/><div className="shortener-link-actions"><button type="button" onClick={()=>updateDestination(item)} disabled={busyId===item.id}>Guardar destino</button><button type="button" onClick={()=>{setEditingId("");setEditingDestination("");}}>Cancelar</button></div></div>:
    <div className="shortener-link-actions"><button type="button" onClick={()=>copyUrl(item.slug)}><Copy size={15}/> Copiar</button><button type="button" onClick={()=>onCreateQr?.(url)}><QrCode size={15}/> Diseñar y descargar QR</button><button type="button" onClick={()=>{setEditingId(item.id);setEditingDestination(item.destination_url);}}>Cambiar destino</button><button type="button" className="danger" onClick={()=>deleteQr(item)} disabled={busyId===item.id}>{busyId===item.id?<LoaderCircle className="loading-spinner" size={15}/>:<Trash2 size={15}/>} Eliminar</button></div>}</article>;})}</div>}
  </section><p className="shortener-disclaimer">Los QR dinámicos continúan funcionando aunque se agoten o venzan tus créditos. El crédito se consume únicamente al crearlos.</p>
 </main>;
}