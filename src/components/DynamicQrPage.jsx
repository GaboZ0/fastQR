import {useCallback,useEffect,useRef,useState} from "react";
import QRCodeStyling from "qr-code-styling";
import {createPortal} from "react-dom";
import {tx,translateText} from "../i18n";
import {BarChart3,CalendarDays,Copy,Download,ExternalLink,Globe2,LoaderCircle,Monitor,RefreshCw,Smartphone,Tablet,Bot,Trash2,WandSparkles,X} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
import {buildAnalyticsCsv,csvFileName} from "../lib/statsCsv";
import {fetchPlanUsage,functionErrorMessage,notifyUsageChanged} from "../lib/planUsage";
const BASE="https://www.fastqr.com.ar";
const number=(value)=>new Intl.NumberFormat("es-AR").format(Number(value||0));
const dateTime=(value)=>new Date(value).toLocaleString("es-AR",{dateStyle:"short",timeStyle:"short"});
function normalizeUrl(value){
 const raw=value.trim();if(!raw)throw new Error("Ingresá una dirección web.");
 let parsed;try{parsed=new URL(/^https?:\/\//i.test(raw)?raw:`https://${raw}`);}catch{throw new Error("La dirección ingresada no es válida.");}
 if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)throw new Error("Ingresá una URL HTTP o HTTPS válida.");
 if(["localhost","127.0.0.1","0.0.0.0","::1"].includes(parsed.hostname.toLowerCase()))throw new Error("No se permiten direcciones locales.");
 return parsed.toString();
}
function DynamicQrPreview({value}){
 const mountRef=useRef(null);
 useEffect(()=>{
  if(!mountRef.current||!value)return;
  const qr=new QRCodeStyling({width:184,height:184,type:"svg",data:value,margin:8,qrOptions:{errorCorrectionLevel:"M"},dotsOptions:{color:"#17191c",type:"rounded"},backgroundOptions:{color:"#ffffff"},cornersSquareOptions:{color:"#17191c",type:"extra-rounded"},cornersDotOptions:{color:"#17191c",type:"dot"}});
  mountRef.current.replaceChildren();
  qr.append(mountRef.current);
  return ()=>{if(mountRef.current)mountRef.current.replaceChildren();};
 },[value]);
 return <div className="dynamic-qr-preview-frame"><div ref={mountRef} className="dynamic-qr-preview-code" aria-label="Vista previa del código QR"/></div>;
}
function Breakdown({title,items,empty,language="es"}){
 const T=(v)=>translateText(language,v);
 empty=empty??T("Todavía no hay datos para este período.");
 const max=Math.max(1,...(items||[]).map(x=>Number(x.value||0)));
 return <section className="dynamic-analytics-breakdown"><h4>{title}</h4>{!items?.length?<p className="dynamic-analytics-muted">{empty}</p>:items.map((item,i)=><div className="dynamic-analytics-breakdown-row" key={item.name||i}><div><span>{item.name||"Desconocido"}</span><strong>{number(item.value)}</strong></div><div className="dynamic-analytics-track"><i style={{width:`${Math.max(2,Number(item.value||0)/max*100)}%`}}/></div></div>)}</section>;
}
function downloadCsv(text,fileName){
 const url=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),0);
}
function AnalyticsPanel({data,range,onRangeChange,loading,onClose,language="es",qrName="",period=null}){
 const T=(v)=>translateText(language,v);
 const canExport=!loading&&!!data&&!!period;
 const exportCsv=()=>{if(!canExport)return;downloadCsv(buildAnalyticsCsv(data,{qrName,from:period.from,to:period.to,language}),csvFileName(qrName,period.from,period.to));};
 const daily=data?.daily||[],max=Math.max(1,...daily.map(x=>Number(x.human||0)+Number(x.bots||0)));
 return <section className="dynamic-analytics-panel">
  <div className="dynamic-analytics-heading"><div><span className="eyebrow">{T("ANÁLISIS DE RENDIMIENTO")}</span><h3>{T("Estadísticas del QR")}</h3><p>{T("Escaneos registrados por el servidor en el período seleccionado")}</p></div><div className="dynamic-analytics-heading-actions"><button type="button" className="dynamic-analytics-export" onClick={exportCsv} disabled={!canExport}><Download size={15}/> {tx(language,"Exportar CSV","Export CSV")}</button><label className="dynamic-analytics-range"><CalendarDays size={15}/><select value={range} onChange={e=>onRangeChange(e.target.value)}><option value="7">{T("Últimos 7 días")}</option><option value="30">{T("Últimos 30 días")}</option><option value="90">{T("Últimos 90 días")}</option><option value="365">{T("Último año")}</option></select></label><button type="button" className="dynamic-analytics-close" onClick={onClose} aria-label={T("Cerrar estadísticas")} title={T("Cerrar")}><X size={18}/></button></div></div>
  {loading?<div className="dynamic-analytics-loading"><LoaderCircle className="loading-spinner" size={24}/> {T("Calculando estadísticas...")}</div>:!data?<div className="dynamic-analytics-empty">{T("No se pudieron cargar las estadísticas. Volvé a intentarlo.")}</div>:<>
   <div className="dynamic-analytics-kpis">
    <article><span>{T("Escaneos totales")}</span><strong>{number(data.total)}</strong><small>{T("Incluye personas y bots")}</small></article>
    <article><span>{T("Escaneos humanos estimados")}</span><strong>{number(data.human)}</strong><small>{T("Excluye bots detectados")}</small></article>
    <article><span>{T("Bots y previsualizadores")}</span><strong>{number(data.bots)}</strong><small>{T("Separados para no inflar visitas")}</small></article>
    <article><span>{T("Porcentaje humano")}</span><strong>{data.total?Math.round(data.human/data.total*100):0}%</strong><small>{T("Estimación según agente del navegador")}</small></article>
   </div>
   <section className="dynamic-analytics-chart"><div className="dynamic-analytics-section-title"><div><h4>{T("Evolución de escaneos")}</h4><p>{Number(range)<=2?T("Por hora"):T("Por día")} · {tx(language,"horario UTC","UTC time")}</p></div><div className="dynamic-analytics-legend"><span><i/>{T("Humanos")}</span><span><i/>Bots</span></div></div>
    {daily.length===0?<p className="dynamic-analytics-muted">{T("No hay escaneos registrados en este período.")}</p>:<div className="dynamic-analytics-bars">{daily.map((point,i)=>{const human=Number(point.human||0),bots=Number(point.bots||0),total=human+bots;return <div className="dynamic-analytics-bar-column" key={point.at||i} title={`${dateTime(point.at)} · ${total} ${tx(language,"escaneos","scans")}`}><div className="dynamic-analytics-bar-stack"><i className="human" style={{height:`${human/max*100}%`}}/><i className="bots" style={{height:`${bots/max*100}%`}}/></div><small>{new Date(point.at).toLocaleDateString("es-AR",{day:"2-digit",month:"2-digit"})}{Number(range)<=2?" "+new Date(point.at).toLocaleTimeString("es-AR",{hour:"2-digit"}):""}</small></div>})}</div>}
   </section>
   <div className="dynamic-analytics-grid"><Breakdown language={language} title={T("Dispositivos")} items={data.devices}/><Breakdown language={language} title={T("Navegadores")} items={data.browsers}/><Breakdown language={language} title={T("Sistemas operativos")} items={data.systems}/><Breakdown language={language} title={T("Países")} items={data.countries}/><Breakdown language={language} title={T("Sitios de referencia")} items={data.referrers}/></div>
   <section className="dynamic-analytics-recent"><h4>{T("Actividad reciente")}</h4>{!data.recent?.length?<p className="dynamic-analytics-muted">{T("Todavía no hay actividad registrada.")}</p>:<div className="dynamic-analytics-table-wrap"><table><thead><tr><th>{T("Fecha")}</th><th>{T("Tipo")}</th><th>{T("Dispositivo")}</th><th>{T("Navegador")}</th><th>{T("País")}</th><th>{T("Origen")}</th></tr></thead><tbody>{data.recent.map((event,i)=><tr key={i}><td>{dateTime(event.at)}</td><td>{event.bot?"Bot":T("Humano estimado")}</td><td>{event.device}</td><td>{event.browser}</td><td>{event.country||"—"}</td><td>{event.referrer||T("Directo / no informado")}</td></tr>)}</tbody></table></div>}</section>
   <p className="dynamic-analytics-disclaimer">{T("Las estadísticas comienzan a recopilarse desde la activación de esta función; los escaneos anteriores no pueden reconstruirse. Los bots se detectan mediante patrones del agente de usuario y algunos pueden no identificarse. No se almacenan direcciones IP ni URLs completas de referencia. La ubicación depende de que el proxy proporcione el código de país.")}</p>
  </>}
 </section>;
}
export default function DynamicQrPage({language="es",user,onRequireAuth,onCreateQr,notify}){
 const tr=(es,en)=>tx(language,es,en);
 const T = (value) => translateText(language, value);
 const [destination,setDestination]=useState(""),[title,setTitle]=useState(""),[items,setItems]=useState([]),[balance,setBalance]=useState(null),[unlimited,setUnlimited]=useState(false),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busyId,setBusyId]=useState(""),[editingId,setEditingId]=useState(""),[editingDestination,setEditingDestination]=useState("");
 const [analyticsId,setAnalyticsId]=useState(""),[analytics,setAnalytics]=useState(null),[analyticsLoading,setAnalyticsLoading]=useState(false),[range,setRange]=useState("30"),[analyticsPeriod,setAnalyticsPeriod]=useState(null);
 const analyticsCardRef=useRef(null);
 useEffect(()=>{if(!analyticsId)return;const handlePointerDown=event=>{if(analyticsCardRef.current&&!analyticsCardRef.current.contains(event.target))setAnalyticsId("");};const handleKeyDown=event=>{if(event.key==="Escape")setAnalyticsId("");};document.addEventListener("pointerdown",handlePointerDown);document.addEventListener("keydown",handleKeyDown);return()=>{document.removeEventListener("pointerdown",handlePointerDown);document.removeEventListener("keydown",handleKeyDown);};},[analyticsId]);
 const loadData=useCallback(async()=>{
  if(!user){setItems([]);setBalance(null);setUnlimited(false);setLoading(false);return;}setLoading(true);
  const [{data,error:listError},{data:credits,error:creditError}]=await Promise.all([
   supabase.from("dynamic_qrs").select("id,slug,destination_url,title,click_count,is_active,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
   fetchPlanUsage().then(data=>({data,error:null}),error=>({data:null,error}))
  ]);
  if(listError)setError(tr("No pudimos cargar tus QR dinámicos.","We couldn't load your dynamic QR codes."));else{setItems(data||[]);setError("");}
  if(!creditError&&credits){setBalance({used:Number(credits.dynamicUsed||0),limit:credits.dynamicLimit});setUnlimited(credits.unlimited===true);}setLoading(false);
 },[user]);
 useEffect(()=>{loadData();},[loadData]);
 const loadAnalytics=async(id,days=range)=>{
  setAnalyticsId(id);setAnalytics(null);setAnalyticsPeriod(null);setAnalyticsLoading(true);
  try{const to=new Date(),from=new Date(to.getTime()-Number(days)*86400000);const {data,error:invokeError}=await supabase.functions.invoke("credits-dynamic-qr-analytics",{body:{qrId:id,from:from.toISOString(),to:to.toISOString()}});
   if(invokeError||!data?.success)throw new Error(data?.error||invokeError?.message||"No se pudieron consultar las estadísticas.");setAnalytics(data.analytics);setAnalyticsPeriod({from:from.toISOString(),to:to.toISOString()});
  }catch(err){setAnalytics(null);notify?.(friendlyError(err,"No se pudieron cargar las estadísticas."),"error");}
  finally{setAnalyticsLoading(false);}
 };
 const createQr=async(e)=>{
  e.preventDefault();if(!user){onRequireAuth?.();return;}setError("");setNotice("");let normalized;
  try{normalized=normalizeUrl(destination);}catch(err){setError(translateText(language,err.message));return;}
  setCreating(true);
  try{const {data,error:invokeError}=await supabase.functions.invoke("credits-create-dynamic-qr",{body:{destinationUrl:normalized,title:title.trim(),requestId:crypto.randomUUID()}});
   if(invokeError)throw new Error(await functionErrorMessage(invokeError,data,"No pudimos crear el QR dinámico."));if(!data?.success||!data.qr)throw new Error(friendlyError(data?.error,"No pudimos crear el QR dinámico."));
   setDestination("");setTitle("");setNotice(tr("¡QR dinámico creado correctamente!","Dynamic QR code created successfully!"));notify?.(T("¡QR dinámico creado correctamente!"),"success");await loadData();notifyUsageChanged();
  }catch(err){const message=translateText(language,err?.message||"No pudimos crear el QR dinámico.");setError(message);notify?.(message,"error");}finally{setCreating(false);}
 };
 const updateDestination=async(item)=>{
  let normalized;try{normalized=normalizeUrl(editingDestination);}catch(err){setError(translateText(language,err.message));return;}
  setBusyId(item.id);setError("");setNotice("");
  try{const {data,error:invokeError}=await supabase.functions.invoke("credits-update-resource",{body:{resourceType:"dynamic_qr",resourceId:item.id,destinationUrl:normalized}});
   if(invokeError)throw new Error(friendlyError(data?.error||invokeError,"No pudimos actualizar el destino."));if(!data?.success)throw new Error(friendlyError(data?.error,"No pudimos actualizar el destino."));
   setEditingId("");setEditingDestination("");setNotice(tr("Destino actualizado. El QR sigue siendo el mismo.","Destination updated. The QR code remains the same."));await loadData();
  }catch(err){const message=translateText(language,friendlyError(err,"No pudimos actualizar el destino."));setError(message);notify?.(message,"error");}finally{setBusyId("");}
 };
 const deleteQr=async(item)=>{
  if(!window.confirm(T("¿Eliminar este QR dinámico? Dejará de redirigir y se liberará su cupo.")))return;
  setBusyId(item.id);setError("");const {error:deleteError}=await supabase.from("dynamic_qrs").delete().eq("id",item.id).eq("user_id",user.id);
  if(deleteError){const message=translateText(language,friendlyError(deleteError,"No pudimos eliminar el QR dinámico."));setError(message);notify?.(message,"error");}
  else{setItems(cur=>cur.filter(x=>x.id!==item.id));if(analyticsId===item.id){setAnalyticsId("");setAnalytics(null);}notify?.(T("QR dinámico eliminado. Se liberó un cupo."),"success");setBalance(b=>b?{...b,used:Math.max(0,b.used-1)}:b);notifyUsageChanged();}setBusyId("");
 };
 const copyUrl=async(slug)=>{try{await navigator.clipboard.writeText(`${BASE}/d/${slug}`);setNotice(tr("Enlace del QR copiado.","QR link copied."));}catch{const message="No se pudo copiar el enlace. Seleccionalo manualmente.";setError(message);notify?.(message,"warning");}};
 return <div className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">{tr("HERRAMIENTA fastqr","fastqr TOOL")}</span><h1>{tr("QR dinámicos.","Dynamic QR codes.")}</h1><p>{tr("Creá un QR cuyo destino podés cambiar cuando quieras, sin modificar el código que ya compartiste o imprimiste.","Create a QR code whose destination you can change at any time, without modifying the code you've already shared or printed.")}</p></section>
  <section className="shortener-panel"><div className="shortener-panel-heading"><span className="shortener-icon"><BarChart3 size={22}/></span><div><h2>{tr("Crear QR dinámico","Create dynamic QR code")}</h2><p>{tr("Cada QR dinámico usa un cupo de tu plan. Cambiar el destino es gratis y si lo borrás, el cupo se libera.","Each dynamic QR code uses one slot of your plan. Changing its destination is free, and deleting it frees the slot.")}</p></div></div>
   {!user?<div className="shortener-login"><p>{tr("Iniciá sesión para crear y administrar tus QR dinámicos.","Sign in to create and manage your dynamic QR codes.")}</p><button type="button" className="shortener-primary" onClick={onRequireAuth}>{tr("Ingresar o registrarme","Sign in or create an account")}</button></div>:
   <form className="shortener-form" onSubmit={createQr}><label htmlFor="dynamic-qr-title">{tr("Nombre (opcional)","Name (optional)")}</label><input id="dynamic-qr-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} placeholder={tr("Ej. Menú del local","e.g. Store menu")}/><label htmlFor="dynamic-qr-destination">{tr("URL de destino","Destination URL")}</label><div className="shortener-input-row"><input id="dynamic-qr-destination" inputMode="url" value={destination} onChange={e=>setDestination(e.target.value)} maxLength={2048} placeholder="https://ejemplo.com" required/><button type="submit" className="shortener-primary" disabled={creating}>{creating?<LoaderCircle className="loading-spinner" size={17}/>:<WandSparkles size={17}/>} {creating?"Creando...":T("Crear QR")}</button></div><small>{balance===null?tr("Consultando tu plan...","Checking your plan..."):(unlimited?T("Acceso ilimitado habilitado para tu cuenta CEO."):tr(`Usás ${balance.used} de ${balance.limit} QR dinámicos de tu plan.`,`You're using ${balance.used} of ${balance.limit} dynamic QR codes in your plan.`))}</small></form>}
   {error&&<p className="shortener-feedback error" role="alert">{error}</p>}{notice&&<p className="shortener-feedback success" role="status">{notice}</p>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>{tr("Mis QR dinámicos","My dynamic QR codes")}</h2><p>{user?tr(`${items.length} QR dinámico${items.length===1?"":"s"}`,`${items.length} dynamic QR code${items.length===1?"":"s"}`):T("Tus QR aparecerán acá cuando inicies sesión.")}</p></div>{user&&<button type="button" className="shortener-refresh" onClick={loadData}><RefreshCw size={14}/> {tr("Actualizar","Refresh")}</button>}</div>
   {!user?<div className="shortener-empty"><BarChart3 size={34}/><p>{tr("Iniciá sesión para consultar tus QR dinámicos.","Sign in to view your dynamic QR codes.")}</p></div>:loading?<div className="shortener-empty"><LoaderCircle className="loading-spinner" size={28}/><p>{tr("Cargando tus QR...","Loading your QR codes...")}</p></div>:items.length===0?<div className="shortener-empty"><BarChart3 size={36}/><h3>{tr("Todavía no creaste QR dinámicos","You haven't created any dynamic QR codes yet")}</h3><p>{tr("Cuando crees tu primer QR, aparecerá acá.","Your first QR code will appear here once you create it.")}</p></div>:
   <div className="shortener-links dynamic-qr-cards">{items.map(item=>{const url=`${BASE}/d/${item.slug}`;const card=<article ref={analyticsId===item.id?analyticsCardRef:null} className={`shortener-link-card dynamic-qr-card${analyticsId===item.id?" has-analytics":""}` } key={item.id}>
    <aside className="dynamic-qr-identity"><div className="dynamic-qr-identity-heading"><span className="dynamic-qr-status-dot"/><span>{T("QR DINÁMICO")}</span></div><DynamicQrPreview value={url}/><strong className="dynamic-qr-card-title">{item.title||T("QR dinámico")}</strong><div className="dynamic-qr-short-link"><a href={url} target="_blank" rel="noreferrer" title={url}>{url}</a><button type="button" onClick={()=>copyUrl(item.slug)} aria-label={T("Copiar enlace")}><Copy size={15}/></button></div><div className="dynamic-qr-identity-meta"><span>{number(item.click_count)} {T("escaneos acumulados")}</span><span>{T("Creado el")} {new Date(item.created_at).toLocaleDateString("es-AR")}</span></div></aside>
    <div className="dynamic-qr-content">{editingId===item.id?<div className="shortener-form dynamic-qr-edit"><label htmlFor={`edit-${item.id}`}>{tr("Nuevo destino","New destination")}</label><input id={`edit-${item.id}`} value={editingDestination} onChange={e=>setEditingDestination(e.target.value)} maxLength={2048}/><div className="shortener-link-actions"><button type="button" onClick={()=>updateDestination(item)} disabled={busyId===item.id}>{tr("Guardar destino","Save destination")}</button><button type="button" onClick={()=>{setEditingId("");setEditingDestination("");}}>{tr("Cancelar","Cancel")}</button></div></div>:<>
     <div className="dynamic-qr-destination"><span>{T("DESTINO ACTUAL")}</span><a href={item.destination_url} target="_blank" rel="noreferrer" title={item.destination_url}>{item.destination_url}<ExternalLink size={13}/></a></div>
     <div className="shortener-link-actions dynamic-qr-actions"><button type="button" onClick={()=>onCreateQr?.(url)}><Download size={15}/> {tr("Descargar QR","Download QR")}</button><button type="button" className="dynamic-qr-change-button" onClick={()=>{setEditingId(item.id);setEditingDestination(item.destination_url);}}>{tr("Cambiar destino","Change destination")}</button><button type="button" className={analyticsId===item.id?"active":""} onClick={()=>analyticsId===item.id?setAnalyticsId(""):loadAnalytics(item.id)}><BarChart3 size={15}/> {analyticsId===item.id?T("Ocultar estadísticas"):T("Estadísticas")}</button><button type="button" className="danger" onClick={()=>deleteQr(item)} disabled={busyId===item.id}>{busyId===item.id?<LoaderCircle className="loading-spinner" size={15}/>:<Trash2 size={15}/>} Eliminar</button></div>
    </>}
    {analyticsId===item.id&&<AnalyticsPanel data={analytics} range={range} onRangeChange={v=>{setRange(v);loadAnalytics(item.id,v);}} loading={analyticsLoading} onClose={()=>setAnalyticsId("")} language={language} qrName={item.title||""} period={analyticsPeriod}/>}</div>
   </article>;return analyticsId===item.id?createPortal(card,document.body,item.id):card;})}</div>}
  </section><p className="shortener-disclaimer">{tr("Tus QR dinámicos siguen funcionando aunque tu plan venza. El cupo se usa al crearlos y se libera al borrarlos.","Your dynamic QR codes keep working even if your plan expires. A slot is used when you create one and freed when you delete it.")}</p>
 </div>;
}
