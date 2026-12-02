import {useCallback,useEffect,useState} from "react";
import { tx, translateText } from "../i18n";
import {Clock3,Coins,LoaderCircle,RefreshCw,Wallet} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
const money=value=>Number(value||0).toLocaleString("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2});
const date=value=>value?new Date(value).toLocaleDateString("es-AR",{day:"2-digit",month:"short",year:"numeric"}):"—";
export default function CreditsWalletPage({language = "es", user,notify}){
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
 const [balance,setBalance]=useState({unified:0,daily:0,purchased:0}),[dailyCap,setDailyCap]=useState(500),[dailyAllowance,setDailyAllowance]=useState(50),[unlimited,setUnlimited]=useState(false),[lots,setLots]=useState([]),[transactions,setTransactions]=useState([]),[orders,setOrders]=useState([]),[refunds,setRefunds]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[refundOrderId,setRefundOrderId]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
  if(!user){setLoading(false);return;}setLoading(true);setError("");
  const [{data:wallet,error:walletError},{data:orderRows,error:ordersError},{data:refundRows,error:refundError}]=await Promise.all([
   supabase.functions.invoke("credits-get-balance",{body:{}}),
   supabase.from("credit_orders").select("id,product_code,credit_type,credits_granted,amount_usd,amount_ars,exchange_rate_ars,exchange_rate_at,status,created_at,approved_at").eq("user_id",user.id).order("created_at",{ascending:false}),
   supabase.from("credit_refund_requests").select("id,order_id,reason,status,admin_note,created_at,reviewed_at").eq("user_id",user.id).order("created_at",{ascending:false})
  ]);
  if(walletError||!wallet?.success){const message=translateText(language, friendlyError(wallet?.error||walletError,"No pudimos cargar tu saldo de créditos."));setError(message);notify?.(message,"error");}
  else{setBalance({unified:wallet.totalBalance??wallet.balance?.unified??0,daily:wallet.dailyBalance??0,purchased:wallet.purchasedBalance??0});setDailyCap(wallet.dailyCap??500);setDailyAllowance(wallet.dailyAllowance??50);setUnlimited(wallet.unlimited===true);setLots(wallet.lots||[]);setTransactions(wallet.transactions||[]);}
  if(ordersError||refundError){const message=translateText(language, friendlyError(ordersError||refundError,"No pudimos cargar todo el historial de compras y devoluciones."));setError(message);notify?.(message,"error");}
  setOrders(orderRows||[]);setRefunds(refundRows||[]);setLoading(false);
 },[user]);
 useEffect(()=>{load();},[load]);
 const requestRefund=async(orderId)=>{
  if(reason.trim().length<10){setError(T("Explicá el motivo con al menos 10 caracteres."));return;}
  if(!window.confirm(T("¿Enviar esta solicitud para revisión administrativa? No se realizará un reembolso automático.")))return;
  setBusy(true);setError("");setNotice("");
  const {data,error:invokeError}=await supabase.functions.invoke("credits-request-refund",{body:{orderId,reason:reason.trim()}});
  if(invokeError||!data?.success){const message=translateText(language, friendlyError(data?.error||invokeError,"No se pudo enviar la solicitud."));setError(message);notify?.(message,"error");}
  else{setNotice(data.message);setReason("");setRefundOrderId("");notify?.(T("Solicitud enviada para revisión."),"success");await load();}
  setBusy(false);
 };
 const pendingOrderIds=new Set(refunds.filter(x=>["pending","approved"].includes(x.status)).map(x=>x.order_id));
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">{T("MI ESPACIO fastqr")}</span><h1>{tr("Mis compras.", "My purchases.")}</h1><p>{tr("Tus compras de cupos extra y solicitudes de devolución. El generador de QR es 100% gratis.", "Your extra slot purchases and refund requests. The QR generator is 100% free.")}</p></section>
  {error&&<p className="shortener-feedback error" role="alert">{error}</p>}{notice&&<p className="shortener-feedback success" role="status">{notice}</p>}
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>{tr("Mis compras", "My purchases")}</h2><p>{orders.length} compra{orders.length===1?"":"s"} registrada{orders.length===1?"":"s"}</p></div><button type="button" className="shortener-refresh" onClick={load}><RefreshCw size={14}/> Actualizar</button></div>
   {loading?<div className="shortener-empty"><LoaderCircle className="loading-spinner" size={26}/> {tr("Cargando compras...", "Loading purchases...")}</div>:orders.length===0?<div className="shortener-empty"><Wallet size={32}/><h3>{tr("Todavía no tenés compras", "You have no purchases yet")}</h3><p>{tr("Cuando completes una compra, tus paquetes adquiridos aparecerán acá.", "Your purchased packages will appear here once you complete a purchase.")}</p></div>:
   <div className="shortener-links">{orders.map(order=><article className="shortener-link-card" key={order.id}><div className="shortener-link-main"><strong>{String(order.product_code).startsWith("slots_")?(order.credit_type==="short_link"?tr(`+${order.credits_granted} enlaces cortos extra`,`+${order.credits_granted} extra short links`):tr(`+${order.credits_granted} QR dinámicos extra`,`+${order.credits_granted} extra dynamic QR codes`)):tr(`Paquete de ${order.credits_granted} créditos (convertidos en cupos)`,`${order.credits_granted}-credit package (converted to slots)`)}</strong><p>USD {money(order.amount_usd)} · ARS {money(order.amount_ars)}</p><div className="shortener-link-meta"><span>Estado: {order.status}</span><span>Compra: {date(order.created_at)}</span><span>{tr("Cupos permanentes", "Permanent slots")}</span></div></div>
    {order.status==="approved"&&!pendingOrderIds.has(order.id)&&<div className="shortener-link-actions"><button type="button" onClick={()=>{setRefundOrderId(order.id);setReason("");}}>{tr("Solicitar devolución", "Request a refund")}</button></div>}
    {refundOrderId===order.id&&<div className="shortener-form"><label htmlFor={`refund-${order.id}`}>{tr("Motivo de la solicitud", "Reason for request")}</label><textarea id={`refund-${order.id}`} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000} rows={3} placeholder={tr("Contanos qué ocurrió con esta compra...", "Tell us what happened with this purchase...")}/><div className="shortener-link-actions"><button type="button" onClick={()=>requestRefund(order.id)} disabled={busy}>{busy?<LoaderCircle className="loading-spinner" size={15}/>:null} {T("Enviar solicitud")}</button><button type="button" onClick={()=>setRefundOrderId("")}>{tr("Cancelar", "Cancel")}</button></div></div>}
   </article>)}</div>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>{tr("Solicitudes de devolución", "Refund requests")}</h2><p>{tr("Las solicitudes son revisadas por el equipo administrativo.", "Requests are reviewed by the administrative team.")}</p></div></div>
   {refunds.length===0?<div className="shortener-empty"><p>{tr("No tenés solicitudes de devolución.", "You have no refund requests.")}</p></div>:<div className="shortener-links">{refunds.map(item=><article className="shortener-link-card" key={item.id}><div className="shortener-link-main"><strong>Solicitud {item.status==="pending"?"pendiente":item.status==="approved"?"aprobada (reembolso monetario pendiente)":"rechazada"}</strong><p>{item.reason}</p><div className="shortener-link-meta"><span>Enviada: {date(item.created_at)}</span><span>{item.reviewed_at?"Revisada: "+date(item.reviewed_at):T("En espera de revisión")}</span></div>{item.admin_note&&<p>{item.admin_note}</p>}</div></article>)}</div>}
  </section>
  <p className="shortener-disclaimer">{tr("Los cupos extra comprados son permanentes y se suman a cualquier plan. Los créditos de compras anteriores se convirtieron en cupos de QR dinámico.", "Purchased extra slots are permanent and add to any plan. Credits from earlier purchases were converted into dynamic QR slots.")}</p>
 </main>;
}