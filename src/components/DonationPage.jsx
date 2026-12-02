import { useEffect, useMemo, useState } from "react";
import { tx, translateText } from "../i18n";
import { Heart, ShieldCheck, Sparkles, CreditCard, Wallet, LoaderCircle, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "../lib/supabase";

const MIN_AMOUNT = 1000;
const MAX_AMOUNT = 1000000;
const money = (value) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export default function DonationPage({ language = "es" }) {
  const tr = (es, en) => tx(language, es, en);
  const T = (value) => translateText(language, value);
  const [amount, setAmount] = useState("3000");
  const [email, setEmail] = useState("");
  const [provider, setProvider] = useState("mercadopago");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [success, setSuccess] = useState(false);
  const numericAmount = Number(amount);
  const validAmount = Number.isInteger(numericAmount) && numericAmount >= MIN_AMOUNT && numericAmount <= MAX_AMOUNT;
  const formattedAmount = useMemo(() => validAmount ? money(numericAmount) : "", [numericAmount, validAmount]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("paypal") !== "return") {
      const state = params.get("estado");
      if (state === "recibida" || state === "pendiente") setNotice(T("Gracias por tu aporte. Estamos esperando la confirmación de Mercado Pago; puede demorar unos instantes."));
      if (state === "cancelada" || state === "fallida") setNotice(T("El pago no se completó. Si querés, podés intentarlo nuevamente."));
      return;
    }
    const recordId = params.get("recordId");
    const paypalOrderId = params.get("token");
    if (!recordId || !paypalOrderId) {
      setError(T("No pudimos identificar la orden de PayPal. Si se realizó un cobro, contactanos para verificarlo."));
      return;
    }
    let active = true;
    setBusy(true);
    supabase.functions.invoke("donation-capture-order", { body: { recordId, paypalOrderId } })
      .then(({ data, error: invokeError }) => {
        if (!active) return;
        if (invokeError || !data?.success) throw new Error(data?.error || invokeError?.message || "No se pudo confirmar el pago.");
        setSuccess(true);
        setNotice(T("¡Muchas gracias! PayPal confirmó tu donación a fastqr."));
      })
      .catch((e) => { if (active) setError(e.message || "No se pudo confirmar la donación."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  const startDonation = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!validAmount) {
      setError(T("Elegí un monto entre $1.000 y $1.000.000 ARS."));
      return;
    }
    if (provider === "paypal" && numericAmount < 1500) {
      setError(T("Para PayPal, el monto mínimo es $1.500 ARS por la conversión a dólares."));
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(T("Revisá el correo electrónico ingresado."));
      return;
    }
    setBusy(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("donation-create-checkout", {
        body: { provider, amountArs: numericAmount, email: email.trim() }
      });
      if (invokeError || !data?.success || !data?.checkoutUrl) throw new Error(data?.error || invokeError?.message || "No se pudo iniciar el pago.");
      window.location.assign(data.checkoutUrl);
    } catch (e) {
      setError(e.message || "No se pudo iniciar la donación.");
      setBusy(false);
    }
  };

  return <main className="shortener-page donation-page">
    <section className="shortener-intro">
      <span className="eyebrow">{tr("APOYO VOLUNTARIO", "VOLUNTARY SUPPORT")}</span>
      <h1>{tr("Apoyá el proyecto fastqr.", "Support the fastqr project.")}</h1>
      <p>{tr("Si fastqr te resulta útil y querés ayudar a que siga creciendo, podés colaborar con el monto que quieras. Tu aporte es voluntario y no necesitás donar para utilizar el generador gratuito.", "If you find fastqr useful and would like to help it grow, you can contribute any amount. Your contribution is voluntary, and you do not need to donate to use the free QR generator.")}</p>
    </section>
    <section className="shortener-panel donation-panel">
      <div className="shortener-panel-heading"><span className="shortener-icon"><Heart size={22}/></span><div><h2>{tr("Elegí cuánto querés donar", "Choose how much you want to donate")}</h2><p>{tr("Una ayuda para mantener la infraestructura y desarrollar nuevas funciones.", "Your support helps maintain our infrastructure and develop new features.")}</p></div></div>
      {busy ? <div className="donation-status"><LoaderCircle className="loading-spinner" size={30}/><p>{tr("Estamos procesando tu donación…", "Processing your donation…")}</p></div> : success ? <div className="donation-status donation-success"><CheckCircle2 size={36}/><h3>{tr("¡Gracias por apoyar fastqr!", "Thank you for supporting fastqr!")}</h3><p>{notice}</p></div> : <form className="donation-form" onSubmit={startDonation}>
        <div className="donation-amount-presets" aria-label="Montos sugeridos">
          {[1500,3000,5000,10000].map((value) => <button key={value} type="button" className={numericAmount === value ? "active" : ""} onClick={() => setAmount(String(value))}>{money(value)}</button>)}
        </div>
        <label className="donation-field">{T("Tu aporte (ARS)")}
          <div className="donation-amount-input"><span>$</span><input type="number" min={MIN_AMOUNT} max={MAX_AMOUNT} step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required/><span>ARS</span></div>
          <small>{tr("Monto libre desde $1.000 hasta $1.000.000.", "Choose any amount from ARS 1,000 to ARS 1,000,000.")}</small>
        </label>
        <label className="donation-field">{tr("Correo electrónico (opcional)", "Email address (optional)")}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} placeholder={language === "en" ? "you@email.com" : "tu@email.com"}/>
          <small>{tr("Solo para poder identificar tu aporte si necesitamos ayudarte.", "Only used to identify your contribution if we need to assist you.")}</small>
        </label>
        <div className="donation-field"><span className="donation-field-title">{tr("Elegí el medio de pago", "Choose a payment method")}</span>
          <div className="donation-provider-options">
            <button type="button" className={provider === "mercadopago" ? "selected" : ""} onClick={() => setProvider("mercadopago")} aria-pressed={provider === "mercadopago"}><Wallet size={20}/><span>{T("Mercado Pago")}</span></button>
            <button type="button" className={provider === "paypal" ? "selected" : ""} onClick={() => setProvider("paypal")} aria-pressed={provider === "paypal"}><CreditCard size={20}/><span>PayPal</span></button>
          </div>
        </div>
        {provider === "paypal" && <p className="donation-conversion">{tr("PayPal procesa el aporte en USD. El sistema convierte el monto elegido usando la cotización MEP disponible al iniciar el pago.", "PayPal processes contributions in USD. The selected amount is converted using the MEP exchange rate available when payment begins.")}</p>}
        {error && <p className="donation-feedback error" role="alert"><AlertCircle size={16}/>{error}</p>}
        {notice && <p className="donation-feedback" role="status">{notice}</p>}
        <button type="submit" className="shortener-primary donation-submit" disabled={!validAmount || busy}><Heart size={17}/> {tr(`Donar ${formattedAmount || ""} con ${provider === "paypal" ? "PayPal" : "Mercado Pago"}`, `Donate ${formattedAmount || ""} with ${provider === "paypal" ? "PayPal" : "Mercado Pago"}`)}</button>
      </form>}
    </section>
    <p className="shortener-disclaimer"><ShieldCheck size={14}/> {tr("Donación voluntaria de pago único. No compra créditos, no activa Premium y no modifica los límites de fastqr. La confirmación se registra cuando el proveedor acredita el pago.", "Voluntary one-time donation. It does not purchase credits, activate Premium, or change fastqr limits. Confirmation is recorded when the provider settles the payment.")}</p>
    {notice && !success && <p className="donation-feedback" role="status">{notice}</p>}
    {error && !busy && <p className="donation-feedback error" role="alert">{error}</p>}
  </main>;
}
