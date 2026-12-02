import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MP_API = "https://api.mercadopago.com";
const MP_ENVIRONMENT = Deno.env.get("MP_ENVIRONMENT") ?? "";

const cors = (req: Request): HeadersInit => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ["https://fastqr.com.ar", "https://www.fastqr.com.ar", "http://localhost:5173", "http://127.0.0.1:5173"];
  const preview = /^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) || preview ? origin : "https://www.fastqr.com.ar",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
const fmt = (value: number) => Number(value.toFixed(2));
async function getActiveCoupon(admin: any, userId: string) {
  const now = new Date();
  const { data: coupons, error } = await admin.from("user_promotion_coupons")
    .select("id, campaign_id, expires_at")
    .eq("user_id", userId).gt("expires_at", now.toISOString())
    .order("activated_at", { ascending: false }).limit(5);
  if (error) throw new Error("PROMOTION_LOOKUP_FAILED");
  for (const coupon of coupons ?? []) {
    const { data: campaign, error: campaignError } = await admin.from("promotion_campaigns")
      .select("discount_percent, active, starts_at, ends_at")
      .eq("id", coupon.campaign_id).maybeSingle();
    if (campaignError) throw new Error("PROMOTION_LOOKUP_FAILED");
    if (campaign?.active && (!campaign.starts_at || Date.parse(campaign.starts_at) <= now.getTime()) &&
        (!campaign.ends_at || Date.parse(campaign.ends_at) > now.getTime())) {
      return { id: coupon.id, percent: Number(campaign.discount_percent) };
    }
  }
  return null;
}


async function authenticate(req: Request) {
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) throw new Error("SERVER_CONFIGURATION_ERROR");
  const bearer = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) throw new Error("UNAUTHORIZED");
  const auth = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(bearer);
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error: profileError } = await admin.from("profiles").select("is_suspended").eq("id", data.user.id).maybeSingle();
  if (profileError) throw new Error("PROFILE_LOOKUP_FAILED");
  if (profile?.is_suspended) throw new Error("ACCOUNT_SUSPENDED");
  return { user: data.user, admin };
}

async function exchangeRate() {
  const response = await fetch("https://dolarapi.com/v1/dolares/bolsa", {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
  const data = await response.json();
  const rate = Number(data?.venta);
  const updated = data?.fechaActualizacion;
  if (!Number.isFinite(rate) || rate <= 0 || typeof updated !== "string" ||
      Number.isNaN(Date.parse(updated)) || Date.now() - Date.parse(updated) > 96 * 3600000 ||
      Date.parse(updated) - Date.now() > 300000) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
  return { rate, updated };
}

function trustedOrigin(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  if (origin === "https://fastqr.com.ar" || origin === "https://www.fastqr.com.ar" ||
      /^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin) ||
      origin === "http://localhost:5173" || origin === "http://127.0.0.1:5173") return origin;
  return "https://www.fastqr.com.ar";
}

function fail(req: Request, error: unknown) {
  const code = error instanceof Error ? error.message : "INTERNAL_ERROR";
  const messages: Record<string, [number, string]> = {
    UNAUTHORIZED: [401, "Iniciá sesión para continuar."],
    ACCOUNT_SUSPENDED: [403, "La cuenta está suspendida."],
    SERVER_CONFIGURATION_ERROR: [500, "Servicio sin configurar."],
    PROFILE_LOOKUP_FAILED: [500, "No se pudo validar la cuenta."],
    MP_LIVE_ONLY: [503, "El checkout productivo de Mercado Pago no está habilitado. Verificá MP_ENVIRONMENT=live."],
    MP_NOT_CONFIGURED: [503, "Mercado Pago no está configurado para producción."],
    INVALID_REQUEST: [400, "La compra solicitada no es válida."],
    EXCHANGE_RATE_UNAVAILABLE: [503, "No pudimos obtener una cotización actualizada. Intentá más tarde."],
    ORDER_RECORD_FAILED: [500, "No se pudo registrar la compra."],
    MP_PREFERENCE_FAILED: [502, "Mercado Pago no pudo crear la preferencia de pago."],
    ORDER_UPDATE_FAILED: [500, "No se pudo guardar la referencia del pago."],
  };
  const [status, message] = messages[code] ?? [500, "No se pudo iniciar el pago con Mercado Pago."];
  if (status >= 500) console.error("Mercado Pago create payment error:", code, error);
  return json(req, { success: false, code, error: message }, status);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: cors(req) });
  if (req.method !== "POST") return json(req, { success: false, error: "Método no permitido." }, 405);
  try {
    // This endpoint is deliberately sandbox-only. The public checkout remains PayPal-only
    // until the Mercado Pago test flow is validated and explicitly promoted.
    if (MP_ENVIRONMENT !== "live") throw new Error("MP_LIVE_ONLY");
    const accessToken = Deno.env.get("MP_ACCESS_TOKEN");
    if (!accessToken) throw new Error("MP_NOT_CONFIGURED");
    const { user, admin } = await authenticate(req);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_REQUEST");

    const productType = body.productType;
    const origin = trustedOrigin(req);
    const rateInfo = await exchangeRate();
    let recordId = "";
    let amountArs = 0;
    let description = "";
    let metadata: Record<string, unknown> = {};

    if (productType === "credits") {
      // Packs de cupos extra permanentes (credits = cantidad de cupos por pack).
      const packages: Record<string, { credits: number; priceUsd: number; type: "dynamic_qr" | "short_link"; label: string }> = {
        slots_qr_5: { credits: 5, priceUsd: 2.99, type: "dynamic_qr", label: "QR dinámicos extra" },
        slots_qr_15: { credits: 15, priceUsd: 7.99, type: "dynamic_qr", label: "QR dinámicos extra" },
        slots_links_50: { credits: 50, priceUsd: 1.99, type: "short_link", label: "enlaces cortos extra" },
      };
      const code = typeof body.packageCode === "string" ? body.packageCode : "";
      const selected = packages[code];
      const quantity = Number(body.packageQuantity ?? 1);
      if (!selected || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) throw new Error("INVALID_REQUEST");
      const coupon = await getActiveCoupon(admin, user.id);
      const discountFactor = coupon ? 1 - coupon.percent / 100 : 1;
      const originalAmountUsd = fmt(selected.priceUsd * quantity);
      const amountUsd = fmt(originalAmountUsd * discountFactor);
      amountArs = fmt(amountUsd * rateInfo.rate);
      const { data, error } = await admin.from("credit_orders").insert({
        user_id: user.id, product_code: code, credit_type: selected.type,
        package_quantity: quantity, credits_granted: selected.credits * quantity,
        unit_price_usd: fmt(selected.priceUsd * discountFactor), amount_usd: amountUsd, currency: "ARS",
        amount_ars: amountArs, exchange_rate_ars: rateInfo.rate,
        exchange_rate_source: "DolarAPI · Dólar Bolsa · punta vendedora",
        exchange_rate_at: rateInfo.updated, provider: "mercadopago", status: "pending",
        provider_environment: "production",
        metadata: { environment: "production", payment_currency: "ARS", wallet: "slots", package_code: code, original_amount_usd: originalAmountUsd, promotion_coupon_id: coupon?.id ?? null, discount_percent: coupon?.percent ?? 0 },
      }).select("id").single();
      if (error || !data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId = data.id;
      description = `fastqr · +${selected.credits * quantity} ${selected.label}`;
      metadata = { productType: "credits", packageCode: code, packageQuantity: quantity, credits: selected.credits * quantity, discountPercent: coupon?.percent ?? 0 };
    } else if (productType === "premium") {
      const plans: Record<string, { usd: number; months: number; label: string }> = {
        premium_6m: { usd: 19.99, months: 6, label: "fastqr Pro · 6 meses" },
        premium_12m: { usd: 34.99, months: 12, label: "fastqr Pro · 12 meses" },
        pro_1m: { usd: 9.99, months: 1, label: "fastqr Premium · 1 mes" },
        pro_6m: { usd: 49.99, months: 6, label: "fastqr Premium · 6 meses" },
        pro_12m: { usd: 89.99, months: 12, label: "fastqr Premium · 12 meses" },
      };
      const code = typeof body.planCode === "string" ? body.planCode : "";
      const plan = plans[code];
      if (!plan) throw new Error("INVALID_REQUEST");
      const coupon = await getActiveCoupon(admin, user.id);
      const discountFactor = coupon ? 1 - coupon.percent / 100 : 1;
      const discountedUsd = fmt(plan.usd * discountFactor);
      amountArs = fmt(discountedUsd * rateInfo.rate);
      const { data, error } = await admin.from("premium_payments").insert({
        user_id: user.id, provider: "mercadopago", payment_type: "one_time", status: "pending",
        amount: amountArs, currency: "ARS", reference_amount_usd: discountedUsd,
        exchange_rate_ars: rateInfo.rate, exchange_rate_source: "DolarAPI · Dólar Bolsa · punta vendedora",
        exchange_rate_at: rateInfo.updated, plan_code: code, duration_months: plan.months,
        metadata: { environment: "production", product: code.startsWith("pro_") ? "pro" : "premium", payment_currency: "ARS", original_amount_usd: plan.usd, promotion_coupon_id: coupon?.id ?? null, discount_percent: coupon?.percent ?? 0 },
      }).select("id").single();
      if (error || !data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId = data.id;
      description = plan.label;
      metadata = { productType: "premium", planCode: code, durationMonths: plan.months, discountPercent: coupon?.percent ?? 0 };
    } else {
      throw new Error("INVALID_REQUEST");
    }

    const preferenceResponse = await fetch(`${MP_API}/checkout/preferences`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": recordId },
      body: JSON.stringify({
        items: [{ id: recordId, title: description, quantity: 1, currency_id: "ARS", unit_price: amountArs }],
        external_reference: recordId,
        notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook`,
        back_urls: {
          success: `${origin}/pagos/mercadopago/resultado`,
          pending: `${origin}/pagos/mercadopago/pendiente`,
          failure: `${origin}/pagos/mercadopago/fallido`,
        },
        auto_return: "approved",
        statement_descriptor: "FASTQR",
        metadata: { fastqr_environment: "production", ...metadata },
      }),
      signal: AbortSignal.timeout(20000),
    });
    const preference = await preferenceResponse.json().catch(() => ({}));
    if (!preferenceResponse.ok || typeof preference.id !== "string" || typeof preference.init_point !== "string") {
      console.error("Mercado Pago preference error:", preferenceResponse.status, preference?.message);
      if (productType === "credits") await admin.from("credit_orders").update({ status: "cancelled" }).eq("id", recordId);
      else await admin.from("premium_payments").update({ status: "cancelled" }).eq("id", recordId);
      throw new Error("MP_PREFERENCE_FAILED");
    }
    const table = productType === "credits" ? "credit_orders" : "premium_payments";
    const { error: updateError } = await admin.from(table).update({ provider_preference_id: preference.id }).eq("id", recordId);
    if (updateError) throw new Error("ORDER_UPDATE_FAILED");
    return json(req, { success: true, recordId, preferenceId: preference.id, initPoint: preference.init_point, amountArs, currency: "ARS", ...metadata });
  } catch (error) {
    return fail(req, error);
  }
});
