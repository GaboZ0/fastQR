import {useState} from "react";
import {ArrowRight,CheckCircle2,Coins,Heart,LoaderCircle,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";
import friendlyError from "../utils/friendlyError";

export default function BillingPage({user,notify,onBack}){
 const [busy,setBusy]=useState("");
 const [quantity,setQuantity]=useState(1);
 const [error,setError]=useState("");
 const start=async(key,body,storageKey)=>{
  if(!user){notify?.("Iniciá sesión para continuar.","warning");return;}
  setBusy(key);setError("");
  try{
   const {data,error:invokeError}=await supabase.functions.invoke(key,{body});
   if(invokeError||!data?.success)throw new Error(friendlyError(data?.error||invokeError,"No pudimos iniciar el pago."));
   if(!data.approvalUrl||!data.approvalUrl.startsWith("https://www.sandbox.paypal.com/"))throw new Error("PayPal no devolvió un enlace Sandbox válido.");
   sessionStorage.setItem(storageKey,JSON.stringify(data));
   window.location.assign(data.approvalUrl);
  }catch(e){setError(e.message||"No se pudo iniciar la compra.");setBusy("");}
 };
 const buyCredits=(creditType)=>start("paypal-create-order",{productType:"credits",creditType,packageQuantity:quantity},"fastqr_pending_order");
 const buyPremium=(planCode)=>start("paypal-create-order",{productType:"premium",planCode},"fastqr_pending_order");
 const subscribe=()=>start("paypal-create-subscription",{},"fastqr_pending_subscription");
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">FASTQR · PAGOS DE PRUEBA</span><h1>Planes y créditos.</h1><p>Elegí lo que necesitás. Los pagos se procesan en PayPal Sandbox: no se realizan cobros reales.</p></section>
  {error&&<p className="shortener-feedback error" role="alert">{error}</p>}
  <section className="shortener-panel"><div className="shortener-panel-heading"><span className="shortener-icon"><Coins size={22}/></span><div><h2>Paquetes de créditos</h2><p>USD 1 por paquete · cantidad de paquetes seleccionable</p></div></div>
   <label className="qr-quality-field">Cantidad de paquetes <input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(100,Number(e.target.value)||1)))}/></label>
   <div className="admin-stats-grid">
    <article className="admin-stat-card"><span className="admin-stat-label">QR dinámicos</span><strong>{quantity*10} créditos</strong><p>USD {quantity.toFixed(2)}</p><button type="button" className="generate-button" disabled={!!busy} onClick={()=>buyCredits("dynamic_qr")}>{busy==="paypal-create-order"?"Conectando...":"Comprar con PayPal"}</button></article>
    <article className="admin-stat-card"><span className="admin-stat-label">Enlaces cortos</span><strong>{quantity*20} créditos</strong><p>USD {quantity.toFixed(2)}</p><button type="button" className="generate-button" disabled={!!busy} onClick={()=>buyCredits("short_link")}>{busy==="paypal-create-order"?"Conectando...":"Comprar con PayPal"}</button></article>
   </div>
  </section>
  <section className="shortener-list-section"><div className="shortener-list-heading"><div><h2>FastQR Premium</h2><p>Más herramientas para personalizar y administrar tus códigos.</p></div></div>
   <div className="admin-stats-grid">
    <article className="admin-stat-card"><span className="admin-stat-label">Mensual · renovación automática</span><strong>USD 3</strong><p>Se renueva cada mes. Podés cancelar la renovación.</p><button type="button" className="generate-button" disabled={!!busy} onClick={subscribe}>{busy==="paypal-create-subscription"?"Conectando...":"Suscribirme con PayPal"}</button></article>
    <article className="admin-stat-card"><span className="admin-stat-label">Semestral · pago único</span><strong>USD 15</strong><p>Seis meses de Premium, sin renovación automática.</p><button type="button" className="generate-button" disabled={!!busy} onClick={()=>buyPremium("premium_6m")}>Elegir semestre</button></article>
    <article className="admin-stat-card"><span className="admin-stat-label">Anual · pago único</span><strong>USD 25</strong><p>Doce meses de Premium, sin renovación automática.</p><button type="button" className="generate-button" disabled={!!busy} onClick={()=>buyPremium("premium_12m")}>Elegir año</button></article>
   </div>
  </section>
  <section className="shortener-panel"><div className="shortener-panel-heading"><ShieldCheck size={22}/><div><h2>Pago protegido en modo de prueba</h2><p>La confirmación y acreditación se verifican en el servidor. Mercado Pago seguirá figurando como Próximamente.</p></div></div><button type="button" className="shortener-refresh" onClick={onBack}><ArrowRight size={15}/> Volver</button></section>
 </main>;
}
