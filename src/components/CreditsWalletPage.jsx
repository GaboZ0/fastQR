import {useCallback,useEffect,useState} from "react";
import {Clock3,Coins,LoaderCircle,RefreshCw,Wallet} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";
const money=value=>Number(value||0).toLocaleString("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2});
const date=value=>value?new Date(value).toLocaleDateString("es-AR",{day:"2-digit",month:"short",year:"numeric"}):"—";
export default function CreditsWalletPage({user,notify}){
 const [balance,setBalance]=useState({unified:0,daily:0,purchased:0}),[dailyCap,setDailyCap]=useState(500),[dailyAllowance,setDailyAllowance]=useState(50),[unlimited,setUnlimited]=useState(false),[lots,setLots]=useState([]),[transactions,setTransactions]=useState([]),[orders,setOrders]=useState([]),[refunds,setRefunds]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[refundOrderId,setRefundOrderId]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
  if(!user){setLoading(false);return;}setLoading(true);setError("");
  const [{data:wallet,error:walletError},{data:orderRows,error:ordersError},{data:refundRows,error:refundError}]=await Promise.all([
   supabase.functions.invoke("credits-get-balance",{body:{}}),
   supabase.from("credit_orders").select("id,product_code,credit_type,credits_granted,amount_usd,amount_ars,exchange_rate_ars,exchange_rate_at,status,created_at,approved_at").eq("user_id",user.id).order("created_at",{ascending:false}),
   supabase.from("credit_refund_requests").select("id,order_id,reason,status,admin_note,created_at,reviewed_at").eq("user_id",user.id).order("created_at",{ascending:false})
  ]);
  if(walletError||!wallet?.success){const message=friendlyError(wallet?.error||walletError,"No pudimos cargar tu saldo de créditos.");setError(message);notify?.(message,"error");}
  else{setBalance({unified:wallet.totalBalance??wallet.balance?.unified??0,daily:wallet.dailyBalance??0,purchased:wallet.purchasedBalance??0});setDailyCap(wallet.dailyCap??500);setDailyAllowance(wallet.dailyAllowance??50);setUnlimited(wallet.unlimited===true);setLots(wallet.lots||[]);setTransactions(wallet.transactions||[]);}
  if(ordersError||refundError){const message=friendlyError(ordersError||refundError,"No pudimos cargar todo el historial de compras y devoluciones.");setError(message);notify?.(message,"error");}
  setOrders(orderRows||[]);setRefunds(refundRows||[]);setLoading(false);
 },[user]);
 useEffect(()=>{load();},[load]);
 const requestRefund=async(orderId)=>{
  if(reason.trim().length<10){setError("Explicá el motivo con al menos 10 caracteres.");return;}
  if(!window.confirm("¿Enviar esta solicitud para revisión administrativa? No se realizará un reembolso automático."))return;
  setBusy(true);setError("");setNotice("");
  const {data,error:invokeError}=await supabase.functions.invoke("credits-request-refund",{body:{orderId,reason:reason.trim()}});
  if(invokeError||!data?.success){const message=friendlyError(data?.error||invokeError,"No se pudo enviar la solicitud.");setError(message);notify?.(message,"error");}
  else{setNotice(data.message);setReason("");setRefundOrderId("");notify?.("Solicitud enviada para revisión.","success");await load();}
  setBusy(false);
 };
 const pendingOrderIds=new Set(refunds.filter(x=>["pending","approved"].includes(x.status)).map(x=>x.order_id));
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">MI ESPACIO FASTQR</span><h1>Mis créditos.</h1><p>Consultá tu saldo unificado, compras y movimientos. Los QR estáticos no consumen créditos.</p></section>
  {error&&<p className="shortener-feedback error" role="alert">{error}</p>}{notice&&<p className="shortener-feedback success" role="status">{notice}</p>}
  <section className="shortener-panel"><div className="shortener-panel-heading"><span className="shortener-icon"><Wallet size={22}/></span><div><h2>Saldo disponible</h2><p>Un saldo compartido para QR dinámicos y enlaces cortos.</p></div></div>
   <div className="admin-stats-grid"><article className="admin-stat-card"><span className="admin-stat-icon"><Coins size={19}/></span><span className="admin-stat-label">Saldo total disponible</span><strong>{unlimited?"Ilimitado":balance.unified.toLocaleString("es-AR")}</strong></article><article className="admin-stat-card"><span className="admin-stat-label">Créditos diarios</span><strong>{unlimited?"—":balance.daily.toLocaleString("es-AR")+" / "+dailyCap.toLocaleString("es-AR")}</strong><p>{unlimited?"Cuenta CEO":`Recarga diaria: ${dailyAllowance} créditos`}</p></article><article className="admin-stat-card"><span className="admin-stat-label">Créditos comprados</span><strong>{balance.purchased.toLocaleString("es-AR")}</strong><p>No vencen · sin límite de acumulación</p></article></div>
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>Mis paquetes</h2><p>{orders.length} compra{orders.length===1?"":"s"} registrada{orders.length===1?"":"s"}</p></div><button type="button" className="shortener-refresh" onClick={load}><RefreshCw size={14}/> Actualizar</button></div>
   {loading?<div className="shortener-empty"><LoaderCircle className="loading-spinner" size={26}/> Cargando créditos...</div>:orders.length===0?<div className="shortener-empty"><Wallet size={32}/><h3>Todavía no tenés compras</h3><p>Cuando completes una compra, tus paquetes adquiridos aparecerán acá.</p></div>:
   <div className="shortener-links">{orders.map(order=><article className="shortener-link-card" key={order.id}><div className="shortener-link-main"><strong>{"Paquete de créditos unificados"}</strong><p>{order.credits_granted} créditos · USD {money(order.amount_usd)} · ARS {money(order.amount_ars)}</p><div className="shortener-link-meta"><span>Estado: {order.status}</span><span>Compra: {date(order.created_at)}</span><span>Créditos comprados · no vencen</span></div></div>
    {order.status==="approved"&&!pendingOrderIds.has(order.id)&&<div className="shortener-link-actions"><button type="button" onClick={()=>{setRefundOrderId(order.id);setReason("");}}>Solicitar devolución</button></div>}
    {refundOrderId===order.id&&<div className="shortener-form"><label htmlFor={`refund-${order.id}`}>Motivo de la solicitud</label><textarea id={`refund-${order.id}`} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000} rows={3} placeholder="Contanos qué ocurrió con esta compra..."/><div className="shortener-link-actions"><button type="button" onClick={()=>requestRefund(order.id)} disabled={busy}>{busy?<LoaderCircle className="loading-spinner" size={15}/>:null} Enviar solicitud</button><button type="button" onClick={()=>setRefundOrderId("")}>Cancelar</button></div></div>}
   </article>)}</div>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>Composición del saldo</h2><p>Los créditos diarios se consumen primero; los comprados quedan reservados para después.</p></div></div>
   {lots.length===0?<div className="shortener-empty"><Clock3 size={28}/><p>No tenés lotes de créditos activos.</p></div>:<div className="shortener-links">{lots.map(lot=><article className="shortener-link-card" key={lot.id}><div className="shortener-link-main"><strong>{lot.credit_bucket==="daily"?"Créditos diarios":"Créditos comprados"}</strong><p>{lot.credits_remaining} de {lot.credits_granted} créditos disponibles</p><div className="shortener-link-meta"><span>Acreditados: {date(lot.credited_at)}</span><span>{lot.credit_bucket==="purchased"?"Comprados · no vencen":`Diarios · ${lot.grant_date||"recarga diaria"}`}</span></div></div></article>)}</div>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>Movimientos recientes</h2><p>Registro de compras, consumos y vencimientos.</p></div></div>
   {transactions.length===0?<div className="shortener-empty"><p>Todavía no hay movimientos.</p></div>:<div className="shortener-links">{transactions.map(tx=><article className="shortener-link-card" key={tx.id}><div className="shortener-link-main"><strong>{tx.description||tx.transaction_type}</strong><p>{tx.credit_bucket==="daily"?"Saldo diario":tx.credit_bucket==="purchased"?"Saldo comprado":"Saldo"} · {tx.transaction_type==="unlimited_usage"?"Sin descuento de créditos":`${tx.credits_delta>0?"+":""}${tx.credits_delta} créditos`}</p><div className="shortener-link-meta"><span>{date(tx.created_at)}</span><span>{tx.transaction_type==="unlimited_usage"?"Acceso ilimitado CEO":tx.transaction_type}</span></div></div></article>)}</div>}
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>Solicitudes de devolución</h2><p>Las solicitudes son revisadas por el equipo administrativo.</p></div></div>
   {refunds.length===0?<div className="shortener-empty"><p>No tenés solicitudes de devolución.</p></div>:<div className="shortener-links">{refunds.map(item=><article className="shortener-link-card" key={item.id}><div className="shortener-link-main"><strong>Solicitud {item.status==="pending"?"pendiente":item.status==="approved"?"aprobada (reembolso monetario pendiente)":"rechazada"}</strong><p>{item.reason}</p><div className="shortener-link-meta"><span>Enviada: {date(item.created_at)}</span><span>{item.reviewed_at?"Revisada: "+date(item.reviewed_at):"En espera de revisión"}</span></div>{item.admin_note&&<p>{item.admin_note}</p>}</div></article>)}</div>}
  </section>
  <p className="shortener-disclaimer">Los créditos comprados no vencen. Los créditos diarios se recargan hasta el límite de tu plan; primero se consumen los diarios y luego los comprados.</p>
 </main>;
}