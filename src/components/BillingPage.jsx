import { useState } from "react";
import {
  ArrowLeft, Check, CheckCircle2, Coins, Crown, CreditCard,
  LoaderCircle, LockKeyhole, ShieldCheck, Sparkles, Zap
} from "lucide-react";
import { supabase } from "../lib/supabase";
import friendlyError from "../utils/friendlyError";

const CREDIT_PACKAGES = [
  { code: "unified_1500", credits: 1500, price: 1.99, unit: "USD 1,99", detail: "Para empezar" },
  { code: "unified_2500", credits: 2500, price: 2.99, unit: "USD 2,99", detail: "Más elegido", featured: true },
  { code: "unified_3000", credits: 3000, price: 3.49, unit: "USD 3,49", detail: "Mejor valor" }
];

const PREMIUM_FEATURES = [
  "500 créditos diarios para crear QR dinámicos y enlaces cortos",
  "Hasta 5.000 créditos diarios acumulados",
  "Personalización avanzada y opciones Premium",
  "QR dinámicos editables y enlaces cortos",
  "Créditos comprados separados y sin vencimiento",
  "Administración de tus creaciones desde tu cuenta"
];

function FeatureList({ items }) {
  return <ul className="fq-billing-features">{items.map((item) => <li key={item}><Check size={16} aria-hidden="true" /><span>{item}</span></li>)}</ul>;
}

export default function BillingPage({ user, notify, onBack }) {
  const [busy, setBusy] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [checkoutSelection, setCheckoutSelection] = useState(null);

  const choosePayment = (action) => {
    if (!user) {
      notify?.("Iniciá sesión para continuar.", "warning");
      return;
    }
    if (!busy) setCheckoutSelection(action);
  };

  const startPayment = async (provider) => {
    const action = checkoutSelection;
    if (!action || busy) return;
    setCheckoutSelection(null);
    const isSubscription = action.kind === "subscription";
    const isMercadoPago = provider === "mercadopago";
    const key = isMercadoPago
      ? (isSubscription ? "mp-test-create-subscription" : "mp-test-create-payment")
      : (isSubscription ? "paypal-create-subscription" : "paypal-create-order");
    const body = isSubscription
      ? {}
      : action.kind === "credits"
        ? { productType: "credits", packageCode: action.code, packageQuantity: quantity }
        : { productType: "premium", planCode: action.code };
    const storageKey = isMercadoPago
      ? (isSubscription ? "fastqr_pending_mp_subscription" : "fastqr_pending_mp_payment")
      : (isSubscription ? "fastqr_pending_subscription" : "fastqr_pending_order");
    const label = isMercadoPago
      ? "Estamos conectando con Mercado Pago para preparar tu compra…"
      : "Estamos conectando con PayPal para preparar tu compra…";
    setBusy(label);
    setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(key, { body });
      if (invokeError) {
        let detail = invokeError.message || "No pudimos iniciar el pago.";
        try {
          const response = invokeError.context;
          if (response && typeof response.clone === "function") {
            const payload = await response.clone().json();
            detail = payload?.error || payload?.message || detail;
          }
        } catch { /* Keep the original safe error when the response has no JSON body. */ }
        throw new Error(friendlyError(detail, "No pudimos iniciar el pago."));
      }
      if (!data?.success) throw new Error(friendlyError(data?.error || data?.code, "No pudimos iniciar el pago."));
      if (isMercadoPago && isSubscription && data.alreadyExists && ["authorized", "active"].includes(String(data.status))) {
        notify?.("Ya existe una suscripción de prueba activa para esta cuenta. No se inició otro cobro.", "info");
        setBusy("");
        return;
      }
      const destination = isMercadoPago
        ? (data.initPoint || data.checkoutUrl || data.init_point)
        : data.approvalUrl;
      let valid = false;
      if (typeof destination === "string") {
        try {
          const host = new URL(destination).hostname.toLowerCase();
          valid = isMercadoPago
            ? (host === "mercadopago.com" || host.endsWith(".mercadopago.com") || host === "mercadopago.com.ar" || host.endsWith(".mercadopago.com.ar"))
            : (host === "www.paypal.com" || host === "www.sandbox.paypal.com");
        } catch { valid = false; }
      }
      if (!valid) throw new Error(isMercadoPago
        ? "Mercado Pago no devolvió un enlace de pago válido."
        : "PayPal no devolvió un enlace de aprobación válido.");
      sessionStorage.setItem(storageKey, JSON.stringify({ ...data, provider }));
      window.location.assign(destination);
    } catch (e) {
      setError(e.message || "No se pudo iniciar la compra.");
      setBusy("");
    }
  };

  const buyCredits = (packageCode) => choosePayment({ kind: "credits", code: packageCode });
  const buyPremium = (planCode) => choosePayment({ kind: "premium", code: planCode });
  const subscribe = () => choosePayment({ kind: "subscription" });

  return (
    <main className="shortener-page fq-billing-page">
      <header className="fq-billing-hero">
        <button type="button" className="fq-billing-back" onClick={onBack}><ArrowLeft size={16} /> Volver</button>
        <span className="eyebrow">FASTQR · PLANES Y PAGOS</span>
        <h1>Elegí cómo querés potenciar FastQR.</h1>
        <p>Empezá gratis, sumá créditos cuando los necesites o desbloqueá todas las ventajas de Premium.</p>
        <div className="fq-billing-trust"><span><ShieldCheck size={15}/> Pago verificado</span><span><LockKeyhole size={15}/> Conexión segura</span><span><CreditCard size={15}/> PayPal y Mercado Pago</span></div>
      </header>

      {error && <div className="fq-billing-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")}>Cerrar</button></div>}

      <section className="fq-billing-section" aria-labelledby="premium-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Crown size={15}/> MÁS POSIBILIDADES</span><h2 id="premium-title">FastQR Premium</h2><p>Más capacidad todos los días y herramientas avanzadas para trabajar sin límites de creatividad.</p></div>
        </div>
        <article className="fq-premium-highlight">
          <div className="fq-premium-copy">
            <span className="fq-premium-pill"><Sparkles size={14}/> EXPERIENCIA PREMIUM</span>
            <h3>Todo lo que necesitás para llevar tus QR al siguiente nivel.</h3>
            <FeatureList items={PREMIUM_FEATURES} />
          </div>
          <div className="fq-premium-plans">
            <article className="fq-plan-card">
              <span className="fq-plan-period">MENSUAL</span><h3>Flexibilidad total</h3>
              <div className="fq-plan-price"><strong>USD 3</strong><span>/ mes</span></div>
              <p>Renovación automática cada mes. Podés cancelar la renovación cuando quieras.</p>
              <FeatureList items={["500 créditos diarios", "Hasta 5.000 acumulados", "Renovación automática", "Cancelación de renovación disponible"]} />
              <button type="button" className="fq-plan-button" disabled={!!busy} onClick={subscribe}>Suscribirme al mensual <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
            <article className="fq-plan-card">
              <span className="fq-plan-period">6 MESES</span><h3>Plan semestral</h3>
              <div className="fq-plan-price"><strong>USD 15</strong><span>/ pago único</span></div>
              <p>Seis meses de Premium. Sin renovación automática.</p>
              <FeatureList items={["Todas las ventajas Premium", "6 meses de acceso", "Pago único anticipado", "Sin cargos recurrentes"]} />
              <button type="button" className="fq-plan-button fq-plan-button-secondary" disabled={!!busy} onClick={() => buyPremium("premium_6m")}>Elegir semestre <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
            <article className="fq-plan-card fq-plan-card-featured">
              <span className="fq-plan-ribbon">MEJOR PARA TODO EL AÑO</span><span className="fq-plan-period">12 MESES</span><h3>Plan anual</h3>
              <div className="fq-plan-price"><strong>USD 25</strong><span>/ pago único</span></div>
              <p>Un año completo de Premium con un solo pago.</p>
              <FeatureList items={["Todas las ventajas Premium", "12 meses de acceso", "Pago único anticipado", "Sin renovación automática"]} />
              <button type="button" className="fq-plan-button" disabled={!!busy} onClick={() => buyPremium("premium_12m")}>Elegir plan anual <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
          </div>
        </article>
      </section>

      <section className="fq-billing-section fq-credit-section" aria-labelledby="credits-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Coins size={15}/> SALDO A TU MEDIDA</span><h2 id="credits-title">Paquetes de créditos</h2><p>Un solo saldo para crear QR dinámicos y enlaces cortos. Compralos cuando quieras y acumulalos.</p></div>
          <label className="fq-quantity-control">Cantidad de paquetes
            <input type="number" min="1" max="100" value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}/>
          </label>
        </div>
        <div className="fq-credit-grid">
          {CREDIT_PACKAGES.map((pack) => (
            <article className={`fq-credit-card ${pack.featured ? "is-featured" : ""}`} key={pack.code}>
              {pack.featured && <span className="fq-credit-ribbon">MÁS ELEGIDO</span>}
              <span className="fq-credit-icon"><Zap size={20}/></span><span className="fq-credit-detail">{pack.detail}</span>
              <strong className="fq-credit-amount">{(pack.credits * quantity).toLocaleString("es-AR")}</strong><span className="fq-credit-unit">créditos</span>
              <div className="fq-credit-price">USD {(pack.price * quantity).toFixed(2).replace(".", ",")}</div>
              <small>{quantity} {quantity === 1 ? "paquete" : "paquetes"} · {pack.credits.toLocaleString("es-AR")} créditos cada uno</small>
              <button type="button" className="fq-credit-button" disabled={!!busy} onClick={() => buyCredits(pack.code)}>Comprar créditos <ArrowLeft className="fq-arrow-right" size={15}/></button>
            </article>
          ))}
        </div>
        <div className="fq-credit-notes"><span><CheckCircle2 size={17}/> Los créditos comprados no vencen.</span><span><CheckCircle2 size={17}/> Se acumulan sin límite.</span><span><CheckCircle2 size={17}/> Primero se usan tus créditos diarios.</span></div>
      </section>

      <section className="fq-billing-security">
        <span className="fq-security-icon"><ShieldCheck size={23}/></span><div><h2>Tu compra, protegida</h2><p>La orden y la acreditación se verifican del lado del servidor. Podés elegir entre PayPal y Mercado Pago; la acreditación se confirma desde nuestros servidores.</p></div>
      </section>

      {checkoutSelection && <div className="fq-payment-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutSelection(null); }}>
        <section className="fq-payment-dialog fq-provider-dialog" role="dialog" aria-modal="true" aria-labelledby="fq-provider-title">
          <button type="button" className="fq-provider-close" onClick={() => setCheckoutSelection(null)} aria-label="Cerrar">×</button>
          <span className="fq-payment-loader"><CreditCard size={28}/></span>
          <h2 id="fq-provider-title">Elegí cómo querés pagar</h2>
          <p>Seleccioná tu plataforma de pago. Vas a continuar en el sitio seguro del proveedor.</p>
          <div className="fq-provider-options">
            <button type="button" className="fq-provider-option" onClick={() => startPayment("mercadopago")}>
              <span className="fq-provider-mark fq-provider-mp">MP</span><span><strong>Mercado Pago</strong><small>Tarjetas y medios disponibles en tu cuenta</small></span><span aria-hidden="true">→</span>
            </button>
            <button type="button" className="fq-provider-option" onClick={() => startPayment("paypal")}>
              <span className="fq-provider-mark fq-provider-paypal">P</span><span><strong>PayPal</strong><small>Pagá con tu cuenta PayPal</small></span><span aria-hidden="true">→</span>
            </button>
          </div>
          <small className="fq-provider-note">La confirmación del pago se valida desde FastQR. No cierres la ventana durante la redirección.</small>
        </section>
      </div>}
      {busy && <div className="fq-payment-overlay" role="presentation">
        <section className="fq-payment-dialog" role="status" aria-live="polite" aria-label="Conectando con el proveedor de pago">
          <span className="fq-payment-loader"><LoaderCircle size={30}/></span>
          <h2>Un momento, por favor</h2><p>{busy}</p><small>No cierres esta ventana. Te vamos a redirigir al proveedor de pago cuando esté listo.</small>
        </section>
      </div>}
    </main>
  );
}
