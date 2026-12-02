import {useCallback,useEffect,useState} from "react";
import { tx, translateText } from "../i18n";
import {CheckCircle2,LoaderCircle,RefreshCw,XCircle} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
// Compras actuales: slots_qr_* / slots_links_*. Compras viejas: dynamic_qr_10 / short_link_20 / unified_*.
const orderKindLabel=(productCode)=>{
  const code=String(productCode||"");
  if(code.startsWith("slots_links")||code.startsWith("short_link"))return "Enlaces cortos";
  if(code.startsWith("slots_qr")||code.startsWith("dynamic_qr"))return "QR dinámicos";
  return "Créditos";
};
export default function CreditsAdminPage({language = "es", user,onRequireAuth,notify}){
  const tr = (es, en) => tx(language, es, en);
 const [requests,setRequests]=useState([]),[loading,setLoading]=useState(true),[busyId,setBusyId]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  if(!user){setRequests([]);setLoading(false);return;}setLoading(true);setError("");
  const {data,error:invokeError}=await supabase.functions.invoke("credits-admin",{body:{action:"list_refund_requests",status:"pending"}});
  if(invokeError||!data?.success){const message=translateText(language, friendlyError(data?.error||invokeError,"No se pudieron cargar las solicitudes."));setError(message);notify?.(message,"error");setRequests([]);}
  else setRequests(data.requests||[]);
  setLoading(false);
 },[user]);
 useEffect(()=>{load();},[load]);
 const review=async(item,decision)=>{
  const label=decision==="approved"?"aprobar":"rechazar";
  const message=decision==="approved"
   ?"¿Aprobar administrativamente esta solicitud? Esto NO ejecuta la devolución del dinero en Mercado Pago; ese paso se hará cuando conectemos el proveedor."
   :"¿Rechazar esta solicitud de devolución?";
  if(!window.confirm(message))return;
  setBusyId(item.id);setError("");setNotice("");
  const {data,error:invokeError}=await supabase.functions.invoke("credits-admin",{body:{action:"review_refund_request",requestId:item.id,decision}});
  if(invokeError||!data?.success){const message=translateText(language, friendlyError(data?.error||invokeError,`No se pudo ${label} la solicitud.`));setError(message);notify?.(message,"error");}
  else{setNotice(data.message||"Solicitud revisada.");notify?.("Solicitud revisada.","success");await load();}
  setBusyId("");
 };
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">ADMINISTRACIÓN fastqr</span><h1>{tr("Solicitudes de devolución.", "Refund requests.")}</h1><p>{tr("Revisá las solicitudes de los usuarios. La aprobación administrativa no ejecuta automáticamente una devolución monetaria.", "Review user requests. Administrative approval does not automatically issue a monetary refund.")}</p></section>
  {error&&<p className="shortener-feedback error" role="alert">{error}</p>}{notice&&<p className="shortener-feedback success" role="status">{notice}</p>}
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>{tr("Pendientes de revisión", "Pending review")}</h2><p>{requests.length} solicitud{requests.length===1?"":"es"}</p></div><button type="button" className="shortener-refresh" onClick={load}><RefreshCw size={14}/> Actualizar</button></div>
   {loading?<div className="shortener-empty"><LoaderCircle className="loading-spinner" size={28}/><p>{tr("Cargando solicitudes...", "Loading requests...")}</p></div>:requests.length===0?<div className="shortener-empty"><CheckCircle2 size={34}/><h3>{tr("No hay solicitudes pendientes", "There are no pending requests")}</h3><p>{tr("Las nuevas solicitudes aparecerán acá.", "New requests will appear here.")}</p></div>:
   <div className="shortener-links">{requests.map(item=><article className="shortener-link-card" key={item.id}>
    <div className="shortener-link-main"><strong>{item.user?.full_name||item.user?.email||"Usuario fastqr"}</strong><p>{item.user?.email||""}</p><p>{item.reason}</p><div className="shortener-link-meta"><span>{orderKindLabel(item.order?.product_code)}</span><span>{item.order?.credits_granted??0} {String(item.order?.product_code).startsWith("slots_")?"cupos":"créditos"}</span><span>ARS {Number(item.order?.amount_ars??0).toLocaleString("es-AR",{minimumFractionDigits:2})}</span></div></div>
    <div className="shortener-link-actions"><button type="button" onClick={()=>review(item,"approved")} disabled={busyId===item.id}>{busyId===item.id?<LoaderCircle className="loading-spinner" size={15}/>:<CheckCircle2 size={15}/>} Aprobar revisión</button><button type="button" className="danger" onClick={()=>review(item,"rejected")} disabled={busyId===item.id}><XCircle size={15}/> Rechazar</button></div>
   </article>)}</div>}
  </section>
  <p className="shortener-disclaimer">{tr("Las decisiones quedan registradas en la auditoría administrativa. Los reembolsos de dinero se procesarán por el proveedor de pago una vez conectada la integración.", "Decisions are recorded in the administrative audit log. Monetary refunds will be processed by the payment provider once the integration is connected.")}</p>
 </main>;
}