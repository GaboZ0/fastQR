import { useEffect, useState } from "react";
import { tx, translateText } from "../i18n";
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
  "QR dinámicos editables y enlaces cortos",
  "Créditos comprados separados y sin vencimiento",
  "Administración de tus creaciones desde tu cuenta"
];

function FeatureList({ items, language }) {
  return <ul className="fq-billing-features">{items.map((item) => <li key={item}><Check size={16} aria-hidden="true" /><span>{language === "en" ? ({
    "500 créditos diarios para crear QR dinámicos y enlaces cortos": "500 daily credits for creating dynamic QR codes and short links",
    "Hasta 5.000 créditos diarios acumulados": "Up to 5,000 accumulated daily credits",
    "Personalización avanzada y opciones Premium": "Advanced customization and Premium options",
    "QR dinámicos editables y enlaces cortos": "Editable dynamic QR codes and short links",
    "Créditos comprados separados y sin vencimiento": "Separate purchased credits that never expire",
    "Administración de tus creaciones desde tu cuenta": "Manage your creations from your account",
    "500 créditos diarios": "500 daily credits",
    "Hasta 5.000 acumulados": "Up to 5,000 accumulated",
    "Renovación automática": "Automatic renewal",
    "Cancelación de renovación disponible": "Renewal can be canceled",
    "Todas las ventajas Premium": "All Premium benefits",
    "6 meses de acceso": "6 months of access",
    "Pago único anticipado": "One-time upfront payment",
    "Sin cargos recurrentes": "No recurring charges",
    "12 meses de acceso": "12 months of access",
    "Sin renovación automática": "No automatic renewal"
  }[item] || item) : item}</span></li>)}</ul>;
}

export default function BillingPage({language = "es",  user, notify, onBack }) {
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
  const [busy, setBusy] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [checkoutSelection, setCheckoutSelection] = useState(null);
  const [promotion, setPromotion] = useState(null);

  useEffect(() => {
    let active = true;
    supabase.functions.invoke("get-active-promotion", { body: {} }).then(({ data, error }) => {
      if (active && !error && data?.success && data.active) setPromotion(data);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const discountedPrice = (price, quantity = 1) => Number((price * quantity * (promotion?.active ? 1 - promotion.discountPercent / 100 : 1)).toFixed(2));
  const formatUsd = (price) => `USD ${price.toFixed(2).replace(".", ",")}`;

  const choosePayment = (action) => {
    if (!user) {
      notify?.(T("Iniciá sesión para continuar."), "warning");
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
      ? (isSubscription ? "mp-create-subscription" : "mp-create-payment")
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
        notify?.(T("Ya existe una suscripción de prueba activa para esta cuenta. No se inició otro cobro."), "info");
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
        <span className="eyebrow">{T("fastqr · PLANES Y PAGOS")}</span>
        <h1>{tr("Elegí cómo querés potenciar fastqr.", "Choose how you want to get more out of fastqr.")}</h1>
        <p>{tr("Empezá gratis, sumá créditos cuando los necesites o desbloqueá todas las ventajas de Premium.", "Start for free, add credits when you need them, or unlock all Premium benefits.")}</p>
        <div className="fq-billing-trust"><span><ShieldCheck size={15}/> {T("Pago verificado")}</span><span><LockKeyhole size={15}/> {tr("Conexión segura", "Secure connection")}</span><span><CreditCard size={15}/> {T("PayPal y Mercado Pago")}</span></div>
      </header>

      {error && <div className="fq-billing-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")}>Cerrar</button></div>}

      {promotion?.active && <div className="fq-promo-banner" role="status">
        <span>🎉 {tr("Beneficio de lanzamiento activo", "Launch offer active")}</span>
        <strong>{promotion.discountPercent}% OFF</strong>
        <small>{tr("Válido hasta", "Valid until")} {new Date(promotion.expiresAt).toLocaleDateString(language === "en" ? "en-US" : "es-AR")}</small>
      </div>}

      <section className="fq-billing-section" aria-labelledby="premium-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Crown size={15}/> {T("MÁS POSIBILIDADES")}</span><h2 id="premium-title">fastqr Premium</h2><p>{tr("Más capacidad todos los días y herramientas avanzadas para trabajar sin límites de creatividad.", "More daily capacity and advanced tools to bring your ideas to life.")}</p></div>
        </div>
        <article className="fq-premium-highlight">
          <div className="fq-premium-copy">
            <span className="fq-premium-pill"><Sparkles size={14}/> EXPERIENCIA PREMIUM</span>
            <h3>{tr("Todo lo que necesitás para llevar tus QR al siguiente nivel.", "Everything you need to take your QR codes to the next level.")}</h3>
            <FeatureList items={PREMIUM_FEATURES} language={language} />
            <p className="fq-billing-free-note">{tr("El generador de QR principal es 100% gratis: colores, degradados, logos, plantillas, alta resolución y fondo transparente no requieren Premium.", "The main QR generator is 100% free: colors, gradients, logos, templates, high resolution and transparent backgrounds don't require Premium.")}</p>
          </div>
          <div className="fq-premium-plans">
            <article className="fq-plan-card">
              <span className="fq-plan-period">{tr("MENSUAL", "MONTHLY")}</span><h3>{tr("Flexibilidad total", "Total flexibility")}</h3>
              <div className="fq-plan-price">{promotion?.active && <del>{formatUsd(3.99)}</del>}<strong>{formatUsd(discountedPrice(3.99))}</strong><span>/ mes</span></div>
              <p>{promotion?.active ? tr("El primer mes tiene el descuento aplicado. Desde el segundo mes se renueva al precio estándar de USD 3,99.", "The first month is discounted. From the second month onward, it renews at the standard USD 3.99 price.") : tr("Renovación automática cada mes. Podés cancelar la renovación cuando quieras.", "Automatically renews every month. You can cancel renewal at any time.")}</p>
              <FeatureList items={["500 créditos diarios", "Hasta 5.000 acumulados", "Renovación automática", "Cancelación de renovación disponible"]} language={language} />
              <button type="button" className="fq-plan-button" disabled={!!busy} onClick={subscribe}>{T("Suscribirme al mensual")} <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
            <article className="fq-plan-card">
              <span className="fq-plan-period">{tr("6 MESES", "6 MONTHS")}</span><h3>{tr("Plan semestral", "6-month plan")}</h3>
              <div className="fq-plan-price">{promotion?.active && <del>{formatUsd(19.99)}</del>}<strong>{formatUsd(discountedPrice(19.99))}</strong><span>{tr("/ pago único", "/ one-time payment")}</span></div>
              <p>{tr("Seis meses de Premium. Sin renovación automática.", "Six months of Premium. No automatic renewal.")}</p>
              <FeatureList items={["Todas las ventajas Premium", "6 meses de acceso", "Pago único anticipado", "Sin cargos recurrentes"]} language={language} />
              <button type="button" className="fq-plan-button fq-plan-button-secondary" disabled={!!busy} onClick={() => buyPremium("premium_6m")}>Elegir semestre <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
            <article className="fq-plan-card fq-plan-card-featured">
              <span className="fq-plan-ribbon">{tr("MEJOR PARA TODO EL AÑO", "BEST VALUE FOR THE YEAR")}</span><span className="fq-plan-period">{tr("12 MESES", "12 MONTHS")}</span><h3>{tr("Plan anual", "Annual plan")}</h3>
              <div className="fq-plan-price">{promotion?.active && <del>{formatUsd(34.99)}</del>}<strong>{formatUsd(discountedPrice(34.99))}</strong><span>{tr("/ pago único", "/ one-time payment")}</span></div>
              <p>{tr("Un año completo de Premium con un solo pago.", "A full year of Premium with a single payment.")}</p>
              <FeatureList items={["Todas las ventajas Premium", "12 meses de acceso", "Pago único anticipado", "Sin renovación automática"]} language={language} />
              <button type="button" className="fq-plan-button" disabled={!!busy} onClick={() => buyPremium("premium_12m")}>{T("Elegir plan anual")} <ArrowLeft className="fq-arrow-right" size={16}/></button>
            </article>
          </div>
        </article>
      </section>

      <section className="fq-billing-section fq-credit-section" aria-labelledby="credits-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Coins size={15}/> {T("SALDO A TU MEDIDA")}</span><h2 id="credits-title">{tr("Paquetes de créditos", "Credit packages")}</h2><p>{tr("Un solo saldo para crear QR dinámicos y enlaces cortos. Compralos cuando quieras y acumulalos.", "One shared balance for dynamic QR codes and short links. Buy credits whenever you need them.")}</p></div>
          <label className="fq-quantity-control">{T("Cantidad de paquetes")}
            <input type="number" min="1" max="100" value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}/>
          </label>
        </div>
        <div className="fq-credit-grid">
          {CREDIT_PACKAGES.map((pack) => (
            <article className={`fq-credit-card ${pack.featured ? "is-featured" : ""}`} key={pack.code}>
              {pack.featured && <span className="fq-credit-ribbon">{tr("MÁS ELEGIDO", "MOST POPULAR")}</span>}
              <span className="fq-credit-icon"><Zap size={20}/></span><span className="fq-credit-detail">{pack.detail}</span>
              <strong className="fq-credit-amount">{(pack.credits * quantity).toLocaleString("es-AR")}</strong><span className="fq-credit-unit">{tr("créditos", "credits")}</span>
              <div className="fq-credit-price">{promotion?.active && <del>{formatUsd(pack.price * quantity)}</del>} {formatUsd(discountedPrice(pack.price, quantity))}</div>
              <small>{quantity} {quantity === 1 ? "paquete" : "paquetes"} · {pack.credits.toLocaleString("es-AR")} {T("créditos cada uno")}</small>
              <button type="button" className="fq-credit-button" disabled={!!busy} onClick={() => buyCredits(pack.code)}>{tr("Comprar créditos", "Buy credits")}<ArrowLeft className="fq-arrow-right" size={15}/></button>
            </article>
          ))}
        </div>
        <div className="fq-credit-notes"><span><CheckCircle2 size={17}/> {tr("Los créditos comprados no vencen.", "Purchased credits never expire.")}</span><span><CheckCircle2 size={17}/> {tr("Se acumulan sin límite.", "They accumulate without a limit.")}</span><span><CheckCircle2 size={17}/> {tr("Primero se usan tus créditos diarios.", "Your daily credits are used first.")}</span></div>
      </section>

      <section className="fq-billing-security">
        <span className="fq-security-icon"><ShieldCheck size={23}/></span><div><h2>{tr("Tu compra, protegida", "Your purchase is protected")}</h2><p>{tr("La orden y la acreditación se verifican del lado del servidor. Podés elegir entre PayPal y Mercado Pago; la acreditación se confirma desde nuestros servidores.", "Your order and credit allocation are verified server-side. You can choose PayPal or Mercado Pago; credits are confirmed by our servers.")}</p></div>
      </section>

      {checkoutSelection && <div className="fq-payment-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutSelection(null); }}>
        <section className="fq-payment-dialog fq-provider-dialog" role="dialog" aria-modal="true" aria-labelledby="fq-provider-title">
          <button type="button" className="fq-provider-close" onClick={() => setCheckoutSelection(null)} aria-label="Cerrar">×</button>
          <span className="fq-payment-loader"><CreditCard size={28}/></span>
          <h2 id="fq-provider-title">{tr("Elegí cómo querés pagar", "Choose how you want to pay")}</h2>
          <p>{tr("Seleccioná tu plataforma de pago. Vas a continuar en el sitio seguro del proveedor.", "Select your payment platform. You will continue on the provider's secure website.")}</p>
          <div className="fq-provider-options">
            <button type="button" className="fq-provider-option" onClick={() => startPayment("mercadopago")}>
              <span className="fq-provider-mark fq-provider-mp">MP</span><span><strong>{T("Mercado Pago")}</strong><small>{tr("Tarjetas y medios disponibles en tu cuenta", "Cards and payment methods available in your account")}</small></span><span aria-hidden="true">→</span>
            </button>
            <button type="button" className="fq-provider-option" onClick={() => startPayment("paypal")}>
              <span className="fq-provider-mark fq-provider-paypal">P</span><span><strong>PayPal</strong><small>{tr("Pagá con tu cuenta PayPal", "Pay with your PayPal account")}</small></span><span aria-hidden="true">→</span>
            </button>
          </div>
          <small className="fq-provider-note">{tr("La confirmación del pago se valida desde fastqr. No cierres la ventana durante la redirección.", "Payment confirmation is validated by fastqr. Do not close the window while you are being redirected.")}</small>
        </section>
      </div>}
      {busy && <div className="fq-payment-overlay" role="presentation">
        <section className="fq-payment-dialog" role="status" aria-live="polite" aria-label={T("Conectando con el proveedor de pago")}>
          <span className="fq-payment-loader"><LoaderCircle size={30}/></span>
          <h2>{tr("Un momento, por favor", "One moment, please")}</h2><p>{busy}</p><small>{tr("No cierres esta ventana. Te vamos a redirigir al proveedor de pago cuando esté listo.", "Do not close this window. We will redirect you to the payment provider when it is ready.")}</small>
        </section>
      </div>}
    </main>
  );
}
