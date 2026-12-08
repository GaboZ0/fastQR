import { useCallback, useEffect, useState } from "react";
import { tx } from "../i18n";
import { ArrowRight, Crown, LoaderCircle, QrCode, RefreshCw, Link2 } from "lucide-react";
import { track } from "@vercel/analytics";
import { fetchPlanUsage, planName, USAGE_CHANGED_EVENT } from "../lib/planUsage";

function Meter({ icon, label, used, limit, language }) {
  const unlimited = limit === null || limit === undefined;
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
  const full = !unlimited && used >= limit;
  return (
    <div className={`plan-usage-meter ${full ? "is-full" : ""}`}>
      <div className="plan-usage-meter-top">
        <span>{icon}{label}</span>
        <strong>{used}{unlimited ? "" : ` / ${limit}`}</strong>
      </div>
      {!unlimited && <span className="plan-usage-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>}
      {full && <small>{tx(language, "Llegaste al máximo. Borrá uno o sumá cupos.", "Limit reached. Delete one or add more slots.")}</small>}
    </div>
  );
}

// Resumen del plan y de los cupos usados (reemplaza al antiguo saldo de créditos).
export default function DashboardCredits({ language = "es", user, onOpenBilling, focus }) {
  const tr = (es, en) => tx(language, es, en);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true); setError("");
    try { setUsage(await fetchPlanUsage()); }
    catch { setError(tx(language, "No pudimos consultar tu plan.", "We couldn't load your plan.")); }
    finally { setLoading(false); }
  }, [user, language]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(USAGE_CHANGED_EVENT, load);
    return () => window.removeEventListener(USAGE_CHANGED_EVENT, load);
  }, [load]);

  const tier = usage?.tier || "free";
  const openBilling = (source) => {
    track("upgrade_intent", { source, tier });
    onOpenBilling?.();
  };
  const meters = [
    { key: "dynamic", icon: <QrCode size={15} />, label: tr("QR dinámicos", "Dynamic QR codes"), used: usage?.dynamicUsed ?? 0, limit: usage?.dynamicLimit },
    { key: "links", icon: <Link2 size={15} />, label: tr("Enlaces cortos", "Short links"), used: usage?.linkUsed ?? 0, limit: usage?.linkLimit },
  ];
  if (focus === "links") meters.reverse();

  return (
    <section className="dashboard-wallet plan-usage-card" aria-label={tr("Tu plan y cupos", "Your plan and slots")}>
      <div className="dashboard-wallet-main">
        <span className="dashboard-wallet-icon"><Crown size={22} /></span>
        <div className="dashboard-wallet-copy">
          <span className="dashboard-wallet-eyebrow">{tr("TU PLAN", "YOUR PLAN")}</span>
          <strong>{loading ? <LoaderCircle size={22} className="loading-spinner" /> : planName(tier, tr)}</strong>
          <small>{error || tr("Si borrás un QR o un enlace, el cupo se libera.", "Deleting a QR code or link frees up its slot.")}</small>
        </div>
      </div>
      <div className="plan-usage-meters">
        {meters.map(({ key, ...meter }) => <Meter key={key} {...meter} used={loading ? 0 : meter.used} language={language} />)}
      </div>
      {!loading && tier === "free" && (
        <div className="plan-upgrade-promo">
          <div>
            <span className="plan-upgrade-promo-label">{tr("MÁS POSIBILIDADES", "MORE POSSIBILITIES")}</span>
            <strong>{tr("Dale más espacio a tus ideas", "Make more room for your ideas")}</strong>
            <p>{tr("Compará los planes y encontrá más capacidad para tus QR dinámicos y enlaces.", "Compare plans and find more room for your dynamic QR codes and links.")}</p>
          </div>
          <button type="button" onClick={() => openBilling("free_plan_promo")}>
            {tr("Ver planes", "Explore plans")} <ArrowRight size={16} />
          </button>
        </div>
      )}
      <div className="dashboard-wallet-actions">
        {tier !== "pro" && tier !== "unlimited" && tier !== "free" && <button type="button" className="dashboard-wallet-buy" onClick={() => openBilling("plan_upgrade")}><Crown size={15} /> {tr("Pasar a Premium", "Upgrade to Premium")}</button>}
        <button type="button" onClick={() => openBilling("extra_slots")}>{tr("Cupos extra", "Extra slots")} <ArrowRight size={15} /></button>
        <button type="button" className="dashboard-wallet-refresh" onClick={load} disabled={loading} aria-label={tr("Actualizar", "Refresh")}><RefreshCw size={15} /></button>
      </div>
    </section>
  );
}
