import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const cors = (req: Request): HeadersInit => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ["https://fastqr.com.ar", "https://www.fastqr.com.ar", "http://localhost:5173", "http://127.0.0.1:5173"];
  const valid = allowed.includes(origin) || /^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin);
  return {
    "Access-Control-Allow-Origin": valid ? origin : "https://www.fastqr.com.ar",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};
const json = (req: Request, body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { ...cors(req), "Cache-Control": "no-store" } });

async function cancelMercadoPago(db: any, sub: any) {
  const production = sub.provider_environment === "production";
  if (!production) {
    // Suscripción de pruebas (sandbox): ya no hay credenciales de test; no mueve dinero real, solo se marca como cancelada.
    const { error: testError } = await db.from("premium_subscriptions").update({
      status: "cancelled", cancel_at_period_end: true, cancelled_at: new Date().toISOString(),
      next_payment_date: null, updated_at: new Date().toISOString(),
    }).eq("id", sub.id);
    if (testError) throw new Error("No se pudo registrar la cancelación de una suscripción de pruebas. La cuenta no fue eliminada.");
    return;
  }
  const env = Deno.env.get("MP_ENVIRONMENT")?.trim().toLowerCase();
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (env !== "live" || !token) {
    throw new Error("No están disponibles las credenciales del entorno de Mercado Pago de esta suscripción; la cuenta no fue eliminada.");
  }
  if (!sub.provider_subscription_id) throw new Error("Hay una suscripción de Mercado Pago sin identificador; contactá a soporte.");
  const url = "https://api.mercadopago.com/preapproval/" + encodeURIComponent(sub.provider_subscription_id);
  const current = await fetch(url, {
    method: "GET", headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(15000),
  });
  const currentData = await current.json().catch(() => null);
  if (!current.ok) throw new Error("No se pudo verificar el estado de la suscripción en Mercado Pago. La cuenta no fue eliminada.");
  const currentStatus = String(currentData?.status ?? "").toLowerCase();
  if (!["canceled", "cancelled"].includes(currentStatus)) {
    const response = await fetch(url, {
      method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "canceled" }), signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !["canceled", "cancelled"].includes(String(data?.status ?? "").toLowerCase())) {
      throw new Error("Mercado Pago no confirmó la cancelación. La cuenta no fue eliminada.");
    }
  }
  const { error } = await db.from("premium_subscriptions").update({
    status: "cancelled", cancel_at_period_end: true, cancelled_at: new Date().toISOString(),
    next_payment_date: null, updated_at: new Date().toISOString(),
  }).eq("id", sub.id);
  if (error) throw new Error("Mercado Pago canceló, pero no se pudo registrar el resultado. Contactá a soporte antes de eliminar la cuenta.");
}

async function cancelPayPal(db: any, sub: any) {
  const env = Deno.env.get("PAYPAL_ENVIRONMENT") ?? "";
  const live = sub.provider_environment === "production" && env === "live";
  const testClientId = Deno.env.get("PAYPAL_TEST_CLIENT_ID");
  const testSecret = Deno.env.get("PAYPAL_TEST_CLIENT_SECRET");
  const sandbox = sub.provider_environment === "test" && Boolean(testClientId && testSecret);
  const clientId = live ? Deno.env.get("PAYPAL_CLIENT_ID") : sandbox ? testClientId : undefined;
  const secret = live ? Deno.env.get("PAYPAL_CLIENT_SECRET") : sandbox ? testSecret : undefined;
  if ((!live && !sandbox) || !clientId || !secret) {
    throw new Error("Las credenciales de PayPal no corresponden al entorno de esta suscripción; la cuenta no fue eliminada.");
  }
  if (!clientId || !secret || !sub.provider_subscription_id) throw new Error("No se pudo verificar la suscripción de PayPal; la cuenta no fue eliminada.");
  const api = live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  const auth = await fetch(api + "/v1/oauth2/token", {
    method: "POST", headers: { Authorization: "Basic " + btoa(clientId + ":" + secret), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials", signal: AbortSignal.timeout(15000),
  });
  const authData = await auth.json().catch(() => ({}));
  if (!auth.ok || !authData.access_token) throw new Error("PayPal no pudo autenticar la cancelación. La cuenta no fue eliminada.");
  const subscriptionUrl = api + "/v1/billing/subscriptions/" + encodeURIComponent(sub.provider_subscription_id);
  const current = await fetch(subscriptionUrl, {
    method: "GET", headers: { Authorization: "Bearer " + authData.access_token },
    signal: AbortSignal.timeout(15000),
  });
  const currentData = await current.json().catch(() => null);
  if (!current.ok) throw new Error("No se pudo verificar el estado de la suscripción en PayPal. La cuenta no fue eliminada.");
  if (String(currentData?.status ?? "").toUpperCase() !== "CANCELLED") {
    const response = await fetch(subscriptionUrl + "/cancel", {
      method: "POST", headers: { Authorization: "Bearer " + authData.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "El usuario solicitó eliminar su cuenta FastQR." }), signal: AbortSignal.timeout(20000),
    });
    if (!response.ok && response.status !== 204) throw new Error("PayPal no confirmó la cancelación. La cuenta no fue eliminada.");
  }
  const { error } = await db.from("premium_subscriptions").update({
    status: "cancelled", cancel_at_period_end: true, cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", sub.id);
  if (error) throw new Error("PayPal canceló, pero no se pudo registrar el resultado. Contactá a soporte antes de eliminar la cuenta.");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: cors(req) });
  if (req.method !== "POST") return json(req, { success: false, error: "Método no permitido." }, 405);
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) return json(req, { success: false, error: "Servicio temporalmente no disponible." }, 503);
  try {
    const bearer = req.headers.get("authorization") ?? "";
    const token = bearer.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(req, { success: false, error: "Iniciá sesión nuevamente." }, 401);
    const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: userError } = await client.auth.getUser(token);
    if (userError || !user) return json(req, { success: false, error: "Sesión inválida. Iniciá sesión nuevamente." }, 401);

    const claims = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const authTime = Number(claims.auth_time ?? 0);
    if (!authTime || Date.now() / 1000 - authTime > 600) {
      return json(req, { success: false, error: "Por seguridad, volvé a autenticarte antes de eliminar tu cuenta." }, 401);
    }
    const body = await req.json().catch(() => null);
    if (body?.confirmation !== "DELETE") return json(req, { success: false, error: "La confirmación no es válida." }, 400);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: subscriptions, error: lookupError } = await admin.from("premium_subscriptions")
      .select("id,provider,provider_subscription_id,status,provider_environment,cancel_at_period_end")
      .eq("user_id", user.id)
      .in("status", ["authorized", "active", "past_due", "pending", "paused"]);
    if (lookupError) throw new Error("No se pudieron verificar las renovaciones. La cuenta no fue eliminada.");

    for (const sub of subscriptions ?? []) {
      if (sub.provider === "mercadopago") await cancelMercadoPago(admin, sub);
      else if (sub.provider === "paypal") await cancelPayPal(admin, sub);
      else throw new Error("Existe una suscripción de un proveedor no reconocido. Contactá a soporte; la cuenta no fue eliminada.");
    }

    const { error: anonymizeError } = await admin.rpc("delete_account_and_anonymize", { p_user_id: user.id });
    if (anonymizeError) {
      console.error("Account anonymization failed:", anonymizeError);
      throw new Error("No se pudo anonimizar toda la información económica. La cuenta no fue eliminada.");
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id, false);
    if (deleteError) {
      console.error("Auth deletion failed after anonymization:", deleteError);
      throw new Error("Los registros fueron anonimizados, pero no se pudo cerrar la cuenta. Contactá a soporte para completar el proceso.");
    }
    return json(req, { success: true, message: "La cuenta fue eliminada y los registros económicos quedaron anonimizados." });
  } catch (error) {
    console.error("delete-account:", error);
    return json(req, { success: false, error: error instanceof Error ? error.message : "No se pudo eliminar la cuenta." }, 500);
  }
});
