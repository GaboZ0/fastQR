import { withSupabase } from "npm:@supabase/server@1";

type JsonRecord = Record<string, unknown>;

const json = (body: JsonRecord, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

function paypalBase(environment: string): string {
  if (environment === "sandbox") return "https://api-m.sandbox.paypal.com";
  if (environment === "live") return "https://api-m.paypal.com";
  throw new Error("PAYPAL_ENVIRONMENT debe ser sandbox o live.");
}

async function getAccessToken(base: string, clientId: string, secret: string) {
  const credentials = btoa(`${clientId}:${secret}`);
  const response = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.access_token !== "string") {
    console.error("PayPal OAuth falló:", response.status);
    throw new Error("No se pudo autenticar con PayPal.");
  }
  return result.access_token as string;
}

async function verifyWebhook(
  base: string,
  accessToken: string,
  webhookId: string,
  headers: Headers,
  event: JsonRecord,
) {
  const transmissionId = headers.get("paypal-transmission-id");
  const transmissionTime = headers.get("paypal-transmission-time");
  const certUrl = headers.get("paypal-cert-url");
  const authAlgo = headers.get("paypal-auth-algo");
  const transmissionSig = headers.get("paypal-transmission-sig");

  if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
    return false;
  }

  // Prevent forwarding arbitrary URLs to PayPal's verification endpoint.
  let cert: URL;
  try {
    cert = new URL(certUrl);
  } catch {
    return false;
  }
  if (
    cert.protocol !== "https:" ||
    (cert.hostname !== "api.paypal.com" &&
      cert.hostname !== "api-m.paypal.com" &&
      cert.hostname !== "api.sandbox.paypal.com" &&
      cert.hostname !== "api-m.sandbox.paypal.com")
  ) return false;

  const response = await fetch(`${base}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: event,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("PayPal no pudo verificar la notificación:", response.status);
    throw new Error("Falló la verificación de la notificación en PayPal.");
  }
  return result.verification_status === "SUCCESS";
}

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    if (req.method === "GET") {
      return json({ ok: true, service: "FastQR PayPal webhook", mode: "receiver-only" });
    }
    if (req.method !== "POST") {
      return json({ ok: false, error: "Método no permitido." }, 405);
    }

    const clientId = Deno.env.get("PAYPAL_CLIENT_ID");
    const clientSecret = Deno.env.get("PAYPAL_CLIENT_SECRET");
    const environment = Deno.env.get("PAYPAL_ENVIRONMENT")?.trim().toLowerCase();
    const webhookId = Deno.env.get("PAYPAL_WEBHOOK_ID");

    if (!clientId || !clientSecret || !webhookId) {
      console.error("Falta configurar una o más credenciales del webhook PayPal.");
      return json({ ok: false, error: "Webhook todavía no configurado." }, 503);
    }

    try {
      const rawBody = await req.text();
      if (rawBody.length > 1024 * 1024) {
        return json({ ok: false, error: "Notificación demasiado grande." }, 413);
      }

      let event: JsonRecord;
      try {
        event = JSON.parse(rawBody);
      } catch {
        return json({ ok: false, error: "JSON inválido." }, 400);
      }

      const eventId = typeof event.id === "string" ? event.id : "";
      const eventType = typeof event.event_type === "string" ? event.event_type : "";
      if (!eventId || !eventType) {
        return json({ ok: false, error: "Notificación sin ID o tipo de evento." }, 400);
      }

      const base = paypalBase(environment ?? "");
      const accessToken = await getAccessToken(base, clientId, clientSecret);
      const valid = await verifyWebhook(base, accessToken, webhookId, req.headers, event);
      if (!valid) {
        return json({ ok: false, error: "Firma de PayPal inválida." }, 401);
      }

      const resource = event.resource && typeof event.resource === "object"
        ? event.resource as JsonRecord
        : {};
      // Store only operational identifiers/status, not payer names, emails, or addresses.
      const safePayload = {
        id: eventId,
        event_type: eventType,
        create_time: typeof event.create_time === "string" ? event.create_time : null,
        resource_type: typeof event.resource_type === "string" ? event.resource_type : null,
        resource: {
          id: typeof resource.id === "string" ? resource.id : null,
          status: typeof resource.status === "string" ? resource.status : null,
          billing_agreement_id: typeof resource.billing_agreement_id === "string"
            ? resource.billing_agreement_id
            : null,
          amount: resource.amount && typeof resource.amount === "object"
            ? resource.amount
            : null,
        },
      };

      const { error } = await ctx.supabaseAdmin
        .from("payment_webhook_events")
        .upsert({
          provider: "paypal",
          provider_event_id: eventId,
          event_type: eventType,
          payload: safePayload,
          processed: false,
        }, {
          onConflict: "provider,provider_event_id",
          ignoreDuplicates: true,
        });

      if (error) {
        console.error("No se pudo registrar el evento PayPal:", error);
        return json({ ok: false, error: "No se pudo registrar el evento." }, 500);
      }

      // Deliberately receiver-only: no Premium is granted until the PayPal
      // checkout, local pending-payment records, and provider-specific SQL
      // activation routines have been implemented and tested.
      return json({
        ok: true,
        received: true,
        event_type: eventType,
        recorded: true,
        processing: "pending-integration",
      });
    } catch (error) {
      console.error("Error en paypal-webhook:", error);
      return json({ ok: false, error: "Error interno procesando la notificación." }, 500);
    }
  }),
};
