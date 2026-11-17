
import { withSupabase } from "npm:@supabase/server@1";

const MP_API = "https://api.mercadopago.com";

const jsonResponse = (
  body: Record<string, unknown>,
  status = 200,
) => Response.json(body, { status });

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

async function validateSignature(
  secret: string,
  signature: string,
  requestId: string,
  dataId: string,
): Promise<boolean> {
  const parts = Object.fromEntries(
    signature.split(",").map((part) => {
      const separator = part.indexOf("=");
      return [
        part.slice(0, separator).trim(),
        part.slice(separator + 1).trim(),
      ];
    }),
  );

  const timestamp = parts.ts;
  const receivedHash = parts.v1;

  if (!timestamp || !receivedHash || !requestId || !dataId) {
    return false;
  }

  const manifest =
    `id:${dataId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(manifest),
  );

  const calculatedHash = toHex(
    new Uint8Array(signatureBuffer),
  );

  return safeEqual(
    calculatedHash.toLowerCase(),
    receivedHash.toLowerCase(),
  );
}

export default {
  fetch: withSupabase(
    { auth: "none" },
    async (req, ctx) => {
      try {
        if (req.method === "GET") {
          return jsonResponse({
            success: true,
            message: "FastQR Mercado Pago webhook activo.",
          });
        }

        if (req.method !== "POST") {
          return jsonResponse({
            success: false,
            error: "Método no permitido.",
          }, 405);
        }

        const webhookSecret = Deno.env.get(
          "MP_WEBHOOK_SECRET",
        );

        const accessToken = Deno.env.get(
          "MP_ACCESS_TOKEN",
        );

        if (!webhookSecret || !accessToken) {
          console.error("Faltan secretos de Mercado Pago.");

          return jsonResponse({
            success: false,
            error: "Servicio no configurado.",
          }, 500);
        }

        const url = new URL(req.url);

        let body: Record<string, any> = {};

        try {
          body = await req.json();
        } catch {
          body = {};
        }

        const dataId =
          url.searchParams.get("data.id") ??
          body.data?.id?.toString();

        const notificationType =
          url.searchParams.get("type") ??
          body.type;

        // Esta primera versión procesa pagos de Checkout Pro.
        if (notificationType !== "payment") {
          return jsonResponse({
            success: true,
            message: "Evento no procesado por este webhook.",
          });
        }

        if (!dataId) {
          return jsonResponse({
            success: false,
            error: "Falta el identificador del pago.",
          }, 400);
        }

        const signature = req.headers.get("x-signature");
        const requestId = req.headers.get("x-request-id");

        if (!signature || !requestId) {
          return jsonResponse({
            success: false,
            error: "Faltan los encabezados de validación.",
          }, 401);
        }

        const validSignature = await validateSignature(
          webhookSecret,
          signature,
          requestId,
          dataId,
        );

        if (!validSignature) {
          console.error("Firma de webhook inválida.");

          return jsonResponse({
            success: false,
            error: "Firma inválida.",
          }, 401);
        }

        // Consultar el pago directamente en Mercado Pago.
        const mpResponse = await fetch(
          `${MP_API}/v1/payments/${encodeURIComponent(dataId)}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(15000),
          },
        );

        if (!mpResponse.ok) {
          console.error(
            "No se pudo consultar el pago:",
            mpResponse.status,
          );

          return jsonResponse({
            success: false,
            error: "No se pudo verificar el pago.",
          }, 502);
        }

        const mpPayment = await mpResponse.json();

        // Solo se activará Premium ante un pago aprobado.
        if (mpPayment.status !== "approved") {
          return jsonResponse({
            success: true,
            message: "El pago todavía no está aprobado.",
          });
        }

        const paymentRecordId =
          mpPayment.external_reference;

        if (
          typeof paymentRecordId !== "string" ||
          !paymentRecordId
        ) {
          return jsonResponse({
            success: false,
            error: "El pago no tiene una referencia válida.",
          }, 400);
        }

        // Buscar el registro que creó mp-create-payment.
        const { data: paymentRecord, error: lookupError } =
          await ctx.supabaseAdmin
            .from("premium_payments")
            .select(
              "id, user_id, amount, currency, status, provider",
            )
            .eq("id", paymentRecordId)
            .maybeSingle();

        if (lookupError || !paymentRecord) {
          console.error(
            "No se encontró el registro del pago:",
            lookupError,
          );

          return jsonResponse({
            success: false,
            error: "No se encontró el pago registrado.",
          }, 404);
        }

        // Comprobar que el pago corresponde a FastQR.
        const amountMatches =
          Math.abs(
            Number(mpPayment.transaction_amount) -
            Number(paymentRecord.amount),
          ) < 0.01;

        if (
          paymentRecord.provider !== "mercadopago" ||
          paymentRecord.currency !== "ARS" ||
          mpPayment.currency_id !== "ARS" ||
          !amountMatches
        ) {
          console.error(
            "Los datos del pago no coinciden con el registro.",
          );

          return jsonResponse({
            success: false,
            error: "Los datos del pago no coinciden.",
          }, 400);
        }

        // La activación se realizará mediante una función SQL
        // transaccional que prepararemos en el siguiente paso.
        const { data: activationResult, error: activationError } =
          await ctx.supabaseAdmin.rpc(
            "activate_premium_from_payment",
            {
              p_payment_record_id: paymentRecord.id,
              p_provider_payment_id: String(mpPayment.id),
            },
          );

        if (activationError) {
          console.error(
            "Error activando Premium:",
            activationError,
          );

          return jsonResponse({
            success: false,
            error: "No se pudo activar Premium.",
          }, 500);
        }

        return jsonResponse({
          success: true,
          activated: activationResult === true,
        });
      } catch (error) {
        console.error("Error en mp-webhook:", error);

        return jsonResponse({
          success: false,
          error: "Error interno procesando la notificación.",
        }, 500);
      }
    },
  ),
};
