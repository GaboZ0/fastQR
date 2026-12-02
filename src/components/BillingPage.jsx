import { useCallback, useEffect, useState } from "react";
import { fetchPlanUsage, PLAN_LIMITS } from "../lib/planUsage";
import { tx, translateText } from "../i18n";
import {
  ArrowLeft, Check, CheckCircle2, Coins, Crown, CreditCard, QrCode, Link2,
  LoaderCircle, LockKeyhole, ShieldCheck, Sparkles, Zap, Info
} from "lucide-react";
import { supabase } from "../lib/supabase";
import friendlyError from "../utils/friendlyError";

// Cupos extra permanentes que se suman a cualquier plan (deben coincidir con las edge functions).
const SLOT_PACKS = [
  { code: "slots_qr_5", amount: 5, kind: "dynamic", price: 2.99 },
  { code: "slots_qr_15", amount: 15, kind: "dynamic", price: 7.99, featured: true },
  { code: "slots_links_50", amount: 50, kind: "links", price: 1.99 }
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

export default function BillingPage({language = "es",  user, notify, onBack, onRequireAuth }) {
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
  const [busy, setBusy] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [checkoutSelection, setCheckoutSelection] = useState(null);
  const [promotion, setPromotion] = useState(null);

  const [usage, setUsage] = useState(null);
  useEffect(() => {
    if (!user) { setUsage(null); return; }
    fetchPlanUsage().then(setUsage).catch(() => setUsage(null));
  }, [user]);
  const [promoCode, setPromoCode] = useState(() => {
    try { return sessionStorage.getItem("fastqr_pending_promo") || ""; } catch { return ""; }
  });
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState(null);

  const loadPromotion = useCallback(async () => {
    if (!user) { setPromotion(null); return; }
    try {
      const { data, error: promoError } = await supabase.functions.invoke("get-active-promotion", { body: {} });
      setPromotion(!promoError && data?.success && data.active ? data : null);
    } catch { /* The plans stay visible at their regular price. */ }
  }, [user]);

  useEffect(() => { loadPromotion(); }, [loadPromotion]);

  const readFunctionError = async (invokeError, data, fallback) => {
    let detail = data?.error || invokeError?.message || fallback;
    try {
      const response = invokeError?.context;
      if (response && typeof response.clone === "function") {
        const payload = await response.clone().json();
        detail = payload?.error || payload?.message || detail;
      }
    } catch { /* Keep the safe fallback when the response has no JSON body. */ }
    return detail;
  };

  const applyPromoCode = async (event) => {
    event.preventDefault();
    if (promoBusy) return;
    const code = promoCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
      setPromoFeedback({ type: "error", text: tr("Ingresá un código promocional válido.", "Enter a valid promo code.") });
      return;
    }
    if (!user) {
      try { sessionStorage.setItem("fastqr_pending_promo", code); } catch { /* Storage may be unavailable. */ }
      setPromoFeedback({ type: "info", text: tr("Guardamos tu código. Iniciá sesión o creá tu cuenta gratis para activarlo.", "We saved your code. Sign in or create a free account to activate it.") });
      onRequireAuth?.();
      return;
    }
    setPromoBusy(true);
    setPromoFeedback(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("claim-promotion", { body: { code } });
      if (invokeError || !data?.success) {
        const detail = await readFunctionError(invokeError, data, "No pudimos activar el código. Intentá nuevamente.");
        setPromoFeedback({ type: "error", text: translateText(language, detail) });
        return;
      }
      try { sessionStorage.removeItem("fastqr_pending_promo"); } catch { /* Ignore unavailable storage. */ }
      const expiry = data.expiresAt ? new Date(data.expiresAt).toLocaleDateString(language === "en" ? "en-US" : "es-AR") : "";
      const text = data.alreadyClaimed
        ? tr(`Este código ya está activo en tu cuenta hasta el ${expiry}.`, `This code is already active on your account until ${expiry}.`)
        : tr(`¡Código activado! Tenés ${data.discountPercent}% de descuento en tu próxima compra hasta el ${expiry}.`, `Code activated! You get ${data.discountPercent}% off your next purchase until ${expiry}.`);
      setPromoFeedback({ type: "success", text });
      notify?.(text, "success", 7000);
      setPromoCode("");
      await loadPromotion();
    } catch {
      setPromoFeedback({ type: "error", text: tr("No pudimos activar el código. Intentá nuevamente.", "We couldn't activate the code. Please try again.") });
    } finally {
      setPromoBusy(false);
    }
  };

  const discountedPrice = (price, quantity = 1) => Number((price * quantity * (promotion?.active ? 1 - promotion.discountPercent / 100 : 1)).toFixed(2));
  const formatUsd = (price) => `USD ${price.toFixed(2).replace(".", ",")}`;

  const choosePayment = (action) => {
    if (!user) {
      notify?.(T("Iniciá sesión para continuar."), "warning");
      onRequireAuth?.();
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
        <p>{tr("Empezá gratis y pasate a fastqr Pro o fastqr Premium cuando necesites más QR dinámicos y enlaces cortos.", "Start for free and move up to fastqr Pro or fastqr Premium when you need more dynamic QR codes and short links.")}</p>
        <div className="fq-billing-trust"><span><ShieldCheck size={15}/> {T("Pago verificado")}</span><span><LockKeyhole size={15}/> {tr("Conexión segura", "Secure connection")}</span><span><CreditCard size={15}/> {T("PayPal y Mercado Pago")}</span></div>
      </header>

      {error && <div className="fq-billing-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")}>Cerrar</button></div>}

      {promotion?.active ? <div className="fq-promo-banner" role="status">
        <span>🎉 {promotion.code ? tr(`Código ${promotion.code} activo`, `Code ${promotion.code} active`) : tr("Beneficio de lanzamiento activo", "Launch offer active")}</span>
        <strong>{promotion.discountPercent}% OFF</strong>
        <small>{tr("Se aplica a tu próxima compra. Válido hasta", "Applies to your next purchase. Valid until")} {new Date(promotion.expiresAt).toLocaleDateString(language === "en" ? "en-US" : "es-AR")}</small>
      </div> : <section className="fq-promo-code" aria-labelledby="promo-code-title">
        <div className="fq-promo-code-copy">
          <span className="fq-promo-code-icon" aria-hidden="true"><Sparkles size={20} /></span>
          <div>
            <h2 id="promo-code-title">{tr("¿Tenés un código promocional?", "Have a promo code?")}</h2>
            <p>{tr("Ingresalo y obtené tu descuento en fastqr Pro, fastqr Premium o cupos extra. Cada código se puede usar una sola vez por cuenta.", "Enter it to get your discount on fastqr Pro, fastqr Premium or extra slots. Each code can be used only once per account.")}</p>
          </div>
        </div>
        <form className="fq-promo-code-form" onSubmit={applyPromoCode} noValidate>
          <label className="sr-only" htmlFor="promo-code-input">{tr("Código promocional", "Promo code")}</label>
          <input id="promo-code-input" value={promoCode} onChange={(event) => { setPromoCode(event.target.value.toUpperCase().replace(/\s+/g, "")); setPromoFeedback(null); }} placeholder={tr("Ej. LANZAMIENTO50", "e.g. LANZAMIENTO50")} maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <button type="submit" disabled={promoBusy || !promoCode.trim()}>{promoBusy ? <LoaderCircle className="loading-spinner" size={16} /> : <Check size={16} />} {user ? tr("Aplicar código", "Apply code") : tr("Aplicar e ingresar", "Apply and sign in")}</button>
        </form>
        {!user && !promoFeedback && <p className="fq-promo-code-note"><Info size={14} /> {tr("Para activarlo vas a necesitar una cuenta gratuita.", "You'll need a free account to activate it.")}</p>}
        {promoFeedback && <p className={`fq-promo-code-feedback is-${promoFeedback.type}`} role={promoFeedback.type === "error" ? "alert" : "status"}>{promoFeedback.text}</p>}
      </section>}

      <section className="fq-billing-section" aria-labelledby="premium-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Crown size={15}/> {tr("PLANES", "PLANS")}</span><h2 id="premium-title">{tr("Elegí tu plan", "Choose your plan")}</h2><p>{tr("El generador de QR es 100% gratis. Los planes suman más QR dinámicos y enlaces cortos activos. Si borrás uno, el cupo se libera para crear otro.", "The QR generator is 100% free. Plans add more active dynamic QR codes and short links. Deleting one frees its slot for a new one.")}</p></div>
        </div>
        <div className="fq-premium-plans fq-tier-grid">
          <article className={`fq-plan-card fq-tier-card ${usage?.tier === "free" ? "is-current" : ""}`}>
            {usage?.tier === "free" && <span className="fq-tier-current">{tr("TU PLAN", "YOUR PLAN")}</span>}
            <span className="fq-plan-period">{tr("PARA EMPEZAR", "TO GET STARTED")}</span><h3>{tr("Gratis", "Free")}</h3>
            <div className="fq-plan-price"><strong>USD 0</strong><span>{tr("/ siempre", "/ forever")}</span></div>
            <ul className="fq-tier-limits"><li><QrCode size={15}/> <b>{PLAN_LIMITS.free.dynamic}</b> {tr("QR dinámicos activos", "active dynamic QR codes")}</li><li><Link2 size={15}/> <b>{PLAN_LIMITS.free.links}</b> {tr("enlaces cortos activos", "active short links")}</li></ul>
            <FeatureList items={[tr("Generador de QR completo y gratis", "Full free QR generator"), tr("Plantillas, logos, colores y formas", "Templates, logos, colors and shapes"), tr("Descargas PNG, SVG, PDF y WEBP", "PNG, SVG, PDF and WEBP downloads")]} language={language} />
            {!user && <button type="button" className="fq-plan-button fq-plan-button-secondary" onClick={() => onRequireAuth?.()}>{tr("Crear cuenta gratis", "Create a free account")}</button>}
          </article>

          <article className={`fq-plan-card fq-tier-card ${usage?.tier === "premium" ? "is-current" : ""}`}>
            {usage?.tier === "premium" && <span className="fq-tier-current">{tr("TU PLAN", "YOUR PLAN")}</span>}
            <span className="fq-plan-period">{tr("PARA EMPRENDEDORES", "FOR SMALL BUSINESSES")}</span><h3>fastqr Pro</h3>
            <div className="fq-plan-price">{promotion?.active && <del>{formatUsd(3.99)}</del>}<strong>{formatUsd(discountedPrice(3.99))}</strong><span>{tr("/ mes", "/ month")}</span></div>
            <ul className="fq-tier-limits"><li><QrCode size={15}/> <b>{PLAN_LIMITS.premium.dynamic}</b> {tr("QR dinámicos activos", "active dynamic QR codes")}</li><li><Link2 size={15}/> <b>{PLAN_LIMITS.premium.links}</b> {tr("enlaces cortos activos", "active short links")}</li><li className="fq-tier-unit">{tr("≈ USD 0,16 por QR al mes", "≈ USD 0.16 per QR per month")}</li></ul>
            <FeatureList items={[tr("Estadísticas de escaneos", "Scan statistics"), tr("Cambiá el destino cuando quieras", "Change destinations anytime"), tr("Cupos reutilizables al borrar", "Reusable slots when you delete")]} language={language} />
            <div className="fq-tier-options">
              <button type="button" className="fq-tier-option" disabled={!!busy} onClick={subscribe}><span><b>{tr("Mensual", "Monthly")}</b><small>{promotion?.active ? tr("Primer mes con descuento, después USD 3,99", "First month discounted, then USD 3.99") : tr("Renovación automática, cancelás cuando quieras", "Auto-renews, cancel anytime")}</small></span><strong>{formatUsd(discountedPrice(3.99))}</strong></button>
              <button type="button" className="fq-tier-option" disabled={!!busy} onClick={() => buyPremium("premium_6m")}><span><b>{tr("6 meses", "6 months")}</b><small>{tr("Pago único · ahorrás 16%", "One-time payment · save 16%")}</small></span><strong>{formatUsd(discountedPrice(19.99))}</strong></button>
              <button type="button" className="fq-tier-option" disabled={!!busy} onClick={() => buyPremium("premium_12m")}><span><b>{tr("12 meses", "12 months")}</b><small>{tr("Pago único · ahorrás 27%", "One-time payment · save 27%")}</small></span><strong>{formatUsd(discountedPrice(34.99))}</strong></button>
            </div>
          </article>

          <article className={`fq-plan-card fq-tier-card fq-plan-card-featured ${usage?.tier === "pro" ? "is-current" : ""}`}>
            <span className="fq-plan-ribbon">{usage?.tier === "pro" ? tr("TU PLAN", "YOUR PLAN") : tr("PARA NEGOCIOS Y AGENCIAS", "FOR BUSINESSES & AGENCIES")}</span>
            <span className="fq-plan-period">{tr("SIN LÍMITES PARA CRECER", "ROOM TO GROW")}</span><h3>fastqr Premium</h3>
            <div className="fq-plan-price">{promotion?.active && <del>{formatUsd(9.99)}</del>}<strong>{formatUsd(discountedPrice(9.99))}</strong><span>{tr("/ mes", "/ month")}</span></div>
            <ul className="fq-tier-limits"><li><QrCode size={15}/> <b>{PLAN_LIMITS.pro.dynamic}</b> {tr("QR dinámicos activos", "active dynamic QR codes")}</li><li><Link2 size={15}/> <b>{PLAN_LIMITS.pro.links}</b> {tr("enlaces cortos activos", "active short links")}</li><li className="fq-tier-unit">{tr("≈ USD 0,10 por QR al mes", "≈ USD 0.10 per QR per month")}</li></ul>
            <FeatureList items={[tr("Todo lo de fastqr Pro", "Everything in fastqr Pro"), tr("Ideal para varios locales o clientes", "Great for multiple stores or clients"), tr("Cupos reutilizables al borrar", "Reusable slots when you delete")]} language={language} />
            <div className="fq-tier-options">
              <button type="button" className="fq-tier-option" disabled={!!busy} onClick={() => buyPremium("pro_1m")}><span><b>{tr("1 mes", "1 month")}</b><small>{tr("Pago único, sin renovación", "One-time payment, no renewal")}</small></span><strong>{formatUsd(discountedPrice(9.99))}</strong></button>
              <button type="button" className="fq-tier-option" disabled={!!busy} onClick={() => buyPremium("pro_6m")}><span><b>{tr("6 meses", "6 months")}</b><small>{tr("Pago único · ahorrás 17%", "One-time payment · save 17%")}</small></span><strong>{formatUsd(discountedPrice(49.99))}</strong></button>
              <button type="button" className="fq-tier-option is-best" disabled={!!busy} onClick={() => buyPremium("pro_12m")}><span><b>{tr("12 meses", "12 months")}</b><small>{tr("Pago único · ahorrás 25%", "One-time payment · save 25%")}</small></span><strong>{formatUsd(discountedPrice(89.99))}</strong></button>
            </div>
          </article>
        </div>
        <p className="fq-billing-free-note">{tr("Si tu plan vence, tus QR dinámicos y enlaces siguen funcionando. Solo no vas a poder crear nuevos hasta quedar dentro del cupo del plan.", "If your plan expires, your dynamic QR codes and links keep working. You just won't be able to create new ones until you're within your plan's limit.")}</p>
      </section>

      <section className="fq-billing-section fq-credit-section" aria-labelledby="credits-title">
        <div className="fq-billing-section-heading">
          <div><span className="fq-billing-kicker"><Coins size={15}/> {tr("A TU MEDIDA", "TAILORED TO YOU")}</span><h2 id="credits-title">{tr("Cupos extra", "Extra slots")}</h2><p>{tr("¿Te faltan unos pocos? Sumá cupos permanentes a cualquier plan, incluso al gratis. Si necesitás muchos, te conviene más subir de plan.", "Just need a few more? Add permanent slots to any plan, even the free one. If you need many, upgrading your plan is better value.")}</p></div>
          <label className="fq-quantity-control">{tr("Cantidad", "Quantity")}
            <input type="number" min="1" max="100" value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}/>
          </label>
        </div>
        <div className="fq-credit-grid">
          {SLOT_PACKS.map((pack) => (
            <article className={`fq-credit-card ${pack.featured ? "is-featured" : ""}`} key={pack.code}>
              {pack.featured && <span className="fq-credit-ribbon">{tr("MEJOR PRECIO POR QR", "BEST PRICE PER QR")}</span>}
              <span className="fq-credit-icon">{pack.kind === "links" ? <Link2 size={20}/> : <QrCode size={20}/>}</span>
              <strong className="fq-credit-amount">+{(pack.amount * quantity).toLocaleString("es-AR")}</strong><span className="fq-credit-unit">{pack.kind === "links" ? tr("enlaces cortos", "short links") : tr("QR dinámicos", "dynamic QR codes")}</span>
              <div className="fq-credit-price">{promotion?.active && <del>{formatUsd(pack.price * quantity)}</del>} {formatUsd(discountedPrice(pack.price, quantity))}</div>
              <small>{tr(`Pago único · USD ${(pack.price / pack.amount).toFixed(2).replace(".", ",")} por cupo`, `One-time payment · USD ${(pack.price / pack.amount).toFixed(2)} per slot`)}</small>
              <button type="button" className="fq-credit-button" disabled={!!busy} onClick={() => buyCredits(pack.code)}>{tr("Sumar cupos", "Add slots")}<ArrowLeft className="fq-arrow-right" size={15}/></button>
            </article>
          ))}
        </div>
        <div className="fq-credit-notes"><span><CheckCircle2 size={17}/> {tr("Los cupos extra no vencen.", "Extra slots never expire.")}</span><span><CheckCircle2 size={17}/> {tr("Se suman a cualquier plan.", "They add to any plan.")}</span><span><CheckCircle2 size={17}/> {tr("Si borrás un QR, el cupo se libera.", "Deleting a QR code frees its slot.")}</span></div>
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
