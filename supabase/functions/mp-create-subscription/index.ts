import { readReactivateFlag, reactivationStart } from "../_shared/reactivation.ts";
import { alertDuplicateSubscription, findLiveSubscription } from "../_shared/subscriptions.ts";
import { reportError } from "../_shared/sentry.ts";
import { reserveCoupon } from "../_shared/coupons.ts";
import { releaseCouponByRef } from "../_shared/coupons-release.ts";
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

function originFor(req: Request) {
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
    MP_LIVE_ONLY: [503, "Las suscripciones de prueba requieren MP_ENVIRONMENTIRONMENT=test."],
    MP_NOT_CONFIGURED: [503, "Mercado Pago no está configurado para producción."],
    PAYER_EMAIL_REQUIRED: [400, "Tu cuenta FastQR necesita un correo válido para crear la suscripción de Mercado Pago."],
    MP_PAYER_SITE_MISMATCH: [400, "Mercado Pago rechazó el correo del pagador para esta suscripción."],
    RATE_UNAVAILABLE: [503, "No pudimos obtener una cotización actualizada."],
    SUBSCRIPTION_RECORD_FAILED: [500, "No se pudo registrar la suscripción."],
    PROMOTION_LOOKUP_FAILED: [500, "No se pudo validar el beneficio promocional."],
    SUBSCRIPTION_ALREADY_ACTIVE: [409, "Ya tenés una suscripción activa. Cancelá la renovación actual antes de crear otra."],
    MP_SUBSCRIPTION_FAILED: [502, "Mercado Pago no pudo crear la suscripción."],
  };
  const [status, message] = messages[code] ?? [500, "No se pudo iniciar la suscripción con Mercado Pago."];
  if (status >= 500) console.error("Mercado Pago create subscription error:", code, error);
  return json(req, { success: false, code, error: message }, status);
}

Deno.serve(async (req: Request) => {
  const couponRef = crypto.randomUUID();
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: cors(req) });
  if (req.method !== "POST") return json(req, { success: false, error: "Método no permitido." }, 405);
  try {
    if (MP_ENVIRONMENT !== "live") throw new Error("MP_LIVE_ONLY");
    const accessToken = Deno.env.get("MP_ACCESS_TOKEN");
    if (!accessToken) throw new Error("MP_NOT_CONFIGURED");
    const { user, admin } = await authenticate(req);
    const payerEmail = typeof user.email === "string" ? user.email.trim() : "";
    if (!payerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) throw new Error("PAYER_EMAIL_REQUIRED");
    
    const origin = originFor(req);
    const reactivating = await readReactivateFlag(req);
    const startDate = reactivating ? await reactivationStart(admin, user.id, "mercadopago", "production") : null;

    const { data: existing, error: lookupError } = await admin.from("premium_subscriptions")
      .select("id,provider_subscription_id,status")
      .eq("user_id", user.id).eq("provider", "mercadopago").eq("provider_environment", "production")
      .in("status", ["pending", "authorized", "active", "past_due", "paused"])
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (lookupError) throw new Error("SUBSCRIPTION_RECORD_FAILED");

    if (existing?.provider_subscription_id) {
      const currentResponse = await fetch(`${MP_API}/preapproval/${encodeURIComponent(existing.provider_subscription_id)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      const current = await currentResponse.json().catch(() => ({}));
      if (currentResponse.ok && current.status === "pending" && typeof current.init_point === "string") {
        return json(req, { success: true, alreadyExists: true, subscriptionId: existing.provider_subscription_id, initPoint: current.init_point });
      }
      if (currentResponse.ok && ["authorized", "active"].includes(String(current.status))) {
        return json(req, { success: true, alreadyExists: true, subscriptionId: existing.provider_subscription_id, status: current.status });
      }
      if (currentResponse.status !== 404 && !currentResponse.ok) throw new Error("MP_SUBSCRIPTION_FAILED");
      const { error } = await admin.from("premium_subscriptions").update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", existing.id).eq("status", "pending");
      if (error) throw new Error("SUBSCRIPTION_RECORD_FAILED");
    }

    const liveElsewhere = await findLiveSubscription(admin, user.id, "production");
    if (liveElsewhere) {
      // Misma cuenta con su propia suscripción (por ejemplo past_due): se bloquea con mensaje claro, sin alertar al admin.
      if (liveElsewhere.provider !== "mercadopago") await alertDuplicateSubscription(admin, { userId: user.id, provider: "mercadopago", subscriptionId: String(liveElsewhere.provider_subscription_id ?? liveElsewhere.id), stage: "create-subscription" }, { report: reportError });
      throw new Error("SUBSCRIPTION_ALREADY_ACTIVE");
    }

    const rateResponse = await fetch("https://dolarapi.com/v1/dolares/bolsa", {
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000),
    });
    const rateData = await rateResponse.json().catch(() => ({}));
    const rate = Number(rateData?.venta), updated = rateData?.fechaActualizacion;
    if (!rateResponse.ok || !Number.isFinite(rate) || rate <= 0 || typeof updated !== "string" ||
        Number.isNaN(Date.parse(updated)) || Date.now() - Date.parse(updated) > 96 * 3600000 ||
        Date.parse(updated) - Date.now() > 300000) throw new Error("RATE_UNAVAILABLE");

    const coupon = reactivating ? null : await reserveCoupon(admin, user.id, couponRef);
    const standardAmountArs = Math.round(3.99 * rate * 100) / 100;
    const amountArs = Math.round((coupon ? 3.99 * (1 - coupon.percent / 100) : 3.99) * rate * 100) / 100;
    const { data: row, error: insertError } = await admin.from("premium_subscriptions").insert({
      user_id: user.id, provider: "mercadopago", status: "pending", provider_environment: "production",
      reference_amount_usd: 3.99, exchange_rate_ars: rate,
      exchange_rate_source: "DolarAPI · Dólar Bolsa · punta vendedora",
      exchange_rate_at: updated, current_amount_ars: amountArs,
      standard_amount_ars: standardAmountArs, promotion_coupon_id: coupon?.id ?? null,
      promo_first_payment_pending: Boolean(coupon),
      plan_code: "premium_monthly", billing_interval: "monthly",
    }).select("id").single();
    if (insertError || !row?.id) throw new Error("SUBSCRIPTION_RECORD_FAILED");

    const response = await fetch(`${MP_API}/preapproval`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": row.id },
      body: JSON.stringify({
        reason: coupon ? "fastqr Pro mensual · primer mes promocional" : "fastqr Pro mensual",
        external_reference: row.id,
        payer_email: payerEmail,
        back_url: `${origin}/pagos/mercadopago/suscripcion/resultado`,
        auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: amountArs, currency_id: "ARS", ...(startDate ? { start_date: startDate } : {}) },
        status: "pending",
      }),
      signal: AbortSignal.timeout(20000),
    });
    const preapproval = await response.json().catch(() => ({}));
    if (!response.ok || typeof preapproval.id !== "string" || typeof preapproval.init_point !== "string") {
      console.error("Mercado Pago preapproval error:", response.status, preapproval?.message);
      await admin.from("premium_subscriptions").update({ status: "cancelled" }).eq("id", row.id);
      if (response.status === 400 && /payer is associated with a different site/i.test(String(preapproval?.message ?? ""))) {
        throw new Error("MP_PAYER_SITE_MISMATCH");
      }
      throw new Error("MP_SUBSCRIPTION_FAILED");
    }
    const { error: updateError } = await admin.from("premium_subscriptions")
      .update({ provider_subscription_id: preapproval.id }).eq("id", row.id);
    if (updateError) throw new Error("SUBSCRIPTION_RECORD_FAILED");

    return json(req, { success: true, subscriptionId: preapproval.id, recordId: row.id, initPoint: preapproval.init_point, amountArs, standardAmountArs, discountPercent: coupon?.percent ?? 0, currency: "ARS" });
  } catch (error) {
    await releaseCouponByRef(couponRef);
    return fail(req, error);
  }
});
