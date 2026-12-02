import {useCallback,useEffect,useState} from "react";
import { tx, translateText } from "../i18n";
import {Coins,LoaderCircle,RefreshCw,Wallet,ArrowRight,ShoppingBag} from "lucide-react";
import {supabase} from "../lib/supabase";

export default function DashboardCredits({language = "es", user,onOpenCredits,onOpenBilling}){
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
 const [wallet,setWallet]=useState({total:0,daily:0,purchased:0,unlimited:false});
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!user){setLoading(false);return;}
  setLoading(true);setError("");
  const {data,error:invokeError}=await supabase.functions.invoke("credits-get-balance",{body:{}});
  if(invokeError||!data?.success){setError(T("No pudimos actualizar tu saldo."));setLoading(false);return;}
  setWallet({total:data.totalBalance??data.balance?.unified??0,daily:data.dailyBalance??0,purchased:data.purchasedBalance??0,unlimited:data.unlimited===true});
  setLoading(false);
 },[user]);
 useEffect(()=>{load();},[load]);
 return <section className="dashboard-wallet" aria-label={T("Resumen de créditos")}>
  <div className="dashboard-wallet-main">
   <span className="dashboard-wallet-icon"><Wallet size={22}/></span>
   <div className="dashboard-wallet-copy"><span className="dashboard-wallet-eyebrow">{tr("TU SALDO DISPONIBLE", "YOUR AVAILABLE BALANCE")}</span>
    <strong>{loading?<LoaderCircle size={22} className="loading-spinner"/>:wallet.unlimited?"Ilimitado":wallet.total.toLocaleString("es-AR")}</strong>
    <small>{error||T("Créditos para crear QR dinámicos y enlaces cortos")}</small>
   </div>
  </div>
  <div className="dashboard-wallet-breakdown">
   <div><span>{tr("Diarios", "Daily")}</span><strong>{loading?"—":wallet.unlimited?"—":wallet.daily.toLocaleString("es-AR")}</strong></div>
   <div><span>{tr("Comprados", "Purchased")}</span><strong>{loading?"—":wallet.purchased.toLocaleString("es-AR")}</strong></div>
  </div>
  <div className="dashboard-wallet-actions">
   <button type="button" onClick={onOpenCredits}>{T("Ver movimientos")} <ArrowRight size={15}/></button>
   <button type="button" className="dashboard-wallet-buy" onClick={onOpenBilling}><ShoppingBag size={15}/> {tr("Comprar créditos", "Buy credits")}</button>
   <button type="button" className="dashboard-wallet-refresh" onClick={load} disabled={loading} aria-label={tr("Actualizar saldo", "Refresh balance")}><RefreshCw size={15}/></button>
  </div>
 </section>;
}
