
import { withSupabase } from "npm:@supabase/server@1";

const MP_API = "https://api.mercadopago.com";

function getProviderEnvironment(accessToken: string): "test" | "production" {
  if (accessToken.startsWith("TEST-")) return "test";
  if (accessToken.startsWith("APP_USR-")) return "production";
  throw new Error("El token de Mercado Pago no permite identificar de forma segura el entorno.");
}

type JsonRecord = Record<string, any>;

type Candidate = {
  invoice: JsonRecord;
  payment: JsonRecord;
  paidAt: string;
  paidTimestamp: number;
};

const jsonResponse = (body: JsonRecord, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function mpGet(
  path: string,
  accessToken: string,
): Promise<JsonRecord> {
  const response = await fetch(`${MP_API}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });

  const responseText = await response.text();

  let data: JsonRecord = {};

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    data = { raw_response: responseText.slice(0, 1000) };
  }

  if (!response.ok) {
    // Registramos el error de Mercado Pago sin exponer credenciales.
    console.error("Mercado Pago rechazó la solicitud:", {
      path,
      status: response.status,
      response: data,
    });

    throw new Error(
      `Mercado Pago respondió HTTP ${response.status}.`,
    );
  }

  if (!data || typeof data !== "object") {
    throw new Error("Respuesta inválida de Mercado Pago.");
  }

  return data;
}

async function reconcileSubscription(
  subscription: JsonRecord,
  accessToken: string,
  supabaseAdmin: any,
): Promise<string> {
  const subscriptionId = String(
    subscription.provider_subscription_id,
  );

  const expectedAmount = Number(
    subscription.current_amount_ars,
  );

  const lastPaymentAt = new Date(
    subscription.last_payment_at,
  ).getTime();

  const lastAuthorizedPaymentId = String(
    subscription.last_authorized_payment_id ?? "",
  );

  if (
    !subscription.last_payment_at ||
    !Number.isFinite(lastPaymentAt) ||
    !Number.isFinite(expectedAmount) ||
    expectedAmount <= 0 ||
    !lastAuthorizedPaymentId
  ) {
    return "invalid_reference";
  }

  // Consultar facturas autorizadas de esta suscripción.
  // Se omiten limit y offset para evitar el HTTP 400 observado.
  const search = await mpGet(
    `/authorized_payments/search?preapproval_id=${encodeURIComponent(subscriptionId)}`,
    accessToken,
  );

  const invoices = Array.isArray(search.results)
    ? search.results
    : [];

  const eligible: Candidate[] = [];

  for (const invoice of invoices) {
    if (!invoice?.id) continue;

    const invoiceId = String(invoice.id);

    // No volver a procesar el último pago registrado.
    if (invoiceId === lastAuthorizedPaymentId) continue;

    if (
      String(invoice.preapproval_id ?? "") !== subscriptionId
    ) {
      continue;
    }

    const paymentId = invoice.payment?.id;

    if (!paymentId) continue;

    // Consultar el pago directamente en Mercado Pago.
    const payment = await mpGet(
      `/v1/payments/${encodeURIComponent(String(paymentId))}`,
      accessToken,
    );

    if (
      payment.status !== "approved" ||
      payment.currency_id !== "ARS" ||
      invoice.currency_id !== "ARS"
    ) {
      continue;
    }

    const invoiceAmount = Number(
      invoice.transaction_amount,
    );

    const paymentAmount = Number(
      payment.transaction_amount,
    );

    if (
      !Number.isFinite(invoiceAmount) ||
      !Number.isFinite(paymentAmount) ||
      Math.abs(invoiceAmount - paymentAmount) >= 0.01 ||
      Math.abs(invoiceAmount - expectedAmount) >= 0.01
    ) {
      console.error(
        "Importe o moneda no coinciden:",
        invoiceId,
      );

      continue;
    }

    // No utilizar date_created como fecha de aprobación.
    if (typeof payment.date_approved !== "string") {
      continue;
    }

    const paidTimestamp = new Date(
      payment.date_approved,
    ).getTime();

    // Rechazar pagos históricos o con fecha inválida.
    if (
      !Number.isFinite(paidTimestamp) ||
      paidTimestamp <= lastPaymentAt
    ) {
      continue;
    }

    eligible.push({
      invoice,
      payment,
      paidAt: payment.date_approved,
      paidTimestamp,
    });
  }

  if (eligible.length === 0) {
    return "no_new_payment";
  }

  // Procesar primero el pago aprobado más antiguo pendiente.
  eligible.sort(
    (a, b) => a.paidTimestamp - b.paidTimestamp,
  );

  const selected = eligible[0];

  const invoice = selected.invoice;
  const payment = selected.payment;

  // Preservar la fecha existente si Mercado Pago no devuelve otra.
  let nextPaymentDate =
    subscription.next_payment_date ?? null;

  try {
    const preapproval = await mpGet(
      `/preapproval/${encodeURIComponent(subscriptionId)}`,
      accessToken,
    );

    if (
      typeof preapproval.next_payment_date === "string" &&
      preapproval.next_payment_date.length > 0
    ) {
      nextPaymentDate = preapproval.next_payment_date;
    }
  } catch (error) {
    console.error(
      "No se pudo consultar la próxima fecha. Se conserva la anterior.",
      error,
    );
  }

  // Registrar y activar Premium mediante nuestra RPC existente.
  const { data, error } = await supabaseAdmin.rpc(
    "activate_premium_from_subscription_payment",
    {
      p_provider_subscription_id: subscriptionId,
      p_authorized_payment_id: String(invoice.id),
      p_provider_payment_id: String(payment.id),
      p_amount: Number(invoice.transaction_amount),
      p_currency: String(invoice.currency_id),
      p_paid_at: selected.paidAt,
      p_next_payment_date: nextPaymentDate,
    },
  );

  if (error) {
    console.error("Error ejecutando RPC:", error);
    throw new Error("No se pudo registrar el pago en FastQR.");
  }

  if (data !== true) {
    return "activation_rejected";
  }

  return "processed";
}

export default {
  fetch: withSupabase(
    { auth: "secret" },
    async (req, ctx) => {
      if (req.method !== "POST") {
        return jsonResponse(
          {
            success: false,
            error: "Método no permitido.",
          },
          405,
        );
      }

      const accessToken = Deno.env.get("MP_ACCESS_TOKEN");

      if (!accessToken) {
        console.error("Falta MP_ACCESS_TOKEN.");

        return jsonResponse(
          {
            success: false,
            error: "Servicio no configurado.",
          },
          500,
        );
      }

      try {
        const providerEnvironment = getProviderEnvironment(accessToken);
        const { data: subscriptions, error } =
          await ctx.supabaseAdmin
            .from("premium_subscriptions")
            .select(`
              id,
              provider_subscription_id,
              current_amount_ars,
              status,
              last_payment_at,
              last_authorized_payment_id,
              next_payment_date
            `)
            .eq("provider", "mercadopago")
            .eq("provider_environment", providerEnvironment)
            .eq("status", "active")
            .not("provider_subscription_id", "is", null)
            .not("last_payment_at", "is", null)
            .not("last_authorized_payment_id", "is", null)
            .order("updated_at", { ascending: true })
            .limit(100);

        if (error) {
          console.error(
            "Error consultando suscripciones:",
            error,
          );

          return jsonResponse(
            {
              success: false,
              error: "No se pudieron consultar las suscripciones.",
            },
            500,
          );
        }

        const summary = {
          success: true,
          subscriptions_checked: subscriptions?.length ?? 0,
          payments_processed: 0,
          no_new_payment: 0,
          invalid_reference: 0,
          activation_rejected: 0,
          errors: 0,
        };

        for (const subscription of subscriptions ?? []) {
          try {
            const result = await reconcileSubscription(
              subscription,
              accessToken,
              ctx.supabaseAdmin,
            );

            if (result === "processed") {
              summary.payments_processed++;
            } else if (result === "no_new_payment") {
              summary.no_new_payment++;
            } else if (result === "invalid_reference") {
              summary.invalid_reference++;
            } else if (result === "activation_rejected") {
              summary.activation_rejected++;
            }
          } catch (error) {
            summary.errors++;

            console.error(
              "Error reconciliando suscripción:",
              subscription.id,
              error,
            );
          }
        }

        return jsonResponse(summary);
      } catch (error) {
        console.error(
          "Error general de reconciliación:",
          error,
        );

        return jsonResponse(
          {
            success: false,
            error: "Error interno de reconciliación.",
          },
          500,
        );
      }
    },
  ),
};
