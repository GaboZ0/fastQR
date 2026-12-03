import { withSupabase } from "npm:@supabase/server@1";
import { reportError } from "../_shared/sentry.ts";
import { alertDuplicateSubscription, isDuplicateSubscriptionError } from "../_shared/subscriptions.ts";

const MP_API = "https://api.mercadopago.com";

function getProviderEnvironment(): "production" {
  if (Deno.env.get("MP_ENVIRONMENT")?.trim().toLowerCase() !== "live") {
    throw new Error("MP_ENVIRONMENT debe configurarse como live.");
  }
  return "production";
}

type JsonRecord = Record<string, any>;

const jsonResponse = (body: JsonRecord, status = 200) =>
  Response.json(body, { status });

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
      if (separator < 0) return ["", ""];
      return [
        part.slice(0, separator).trim(),
        part.slice(separator + 1).trim(),
      ];
    }),
  );

  const timestamp = parts.ts;
  const receivedHash = parts.v1;
  if (!timestamp || !receivedHash || !requestId || !dataId) return false;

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
  const calculatedHash = toHex(new Uint8Array(signatureBuffer));
  return safeEqual(calculatedHash.toLowerCase(), receivedHash.toLowerCase());
}

async function mpGet(path: string, accessToken: string): Promise<JsonRecord> {
  const response = await fetch(`${MP_API}${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object") {
    console.error("Error consultando recurso de Mercado Pago:", {
      path,
      status: response.status,
    });
    throw new Error("No se pudo verificar el recurso en Mercado Pago.");
  }
  return data as JsonRecord;
}

function getNotification(reqUrl: URL, body: JsonRecord) {
  const dataId =
    reqUrl.searchParams.get("data.id") ??
    body?.data?.id?.toString() ??
    reqUrl.searchParams.get("id");
  const type =
    reqUrl.searchParams.get("type") ??
    body?.type ??
    reqUrl.searchParams.get("topic") ??
    body?.topic;
  return {
    dataId: typeof dataId === "string" ? dataId : null,
    type: typeof type === "string" ? type : null,
  };
}

async function processCheckoutPayment(
  dataId: string,
  accessToken: string,
  ctx: any,
) {
  const mpPayment = await mpGet(
    `/v1/payments/${encodeURIComponent(dataId)}`,
    accessToken,
  );

  if (mpPayment.status !== "approved") {
    return jsonResponse({
      success: true,
      message: "El pago todavía no está aprobado.",
    });
  }

  const paymentRecordId = mpPayment.external_reference;
  if (typeof paymentRecordId !== "string" || !paymentRecordId) {
    return jsonResponse({
      success: false,
      error: "El pago no tiene una referencia válida.",
    }, 400);
  }

  // Credit package checkouts use credit_orders and their dedicated atomic fulfillment RPC.
  const { data: creditOrder, error: creditLookupError } = await ctx.supabaseAdmin
    .from("credit_orders")
    .select("id, provider, provider_environment, status, currency, amount_ars")
    .eq("id", paymentRecordId)
    .maybeSingle();

  if (creditLookupError) {
    console.error("Error buscando orden de créditos:", creditLookupError);
    return jsonResponse({ success: false, error: "No se pudo verificar la orden de créditos." }, 500);
  }

  if (creditOrder) {
    const amountMatches = Math.abs(Number(mpPayment.transaction_amount) - Number(creditOrder.amount_ars)) < 0.01;
    if (
      creditOrder.provider !== "mercadopago" ||
      creditOrder.provider_environment !== getProviderEnvironment() ||
      creditOrder.currency !== "ARS" ||
      mpPayment.currency_id !== "ARS" ||
      !amountMatches
    ) {
      console.error("Los datos del pago no coinciden con la orden de créditos.");
      return jsonResponse({ success: false, error: "Los datos del pago no coinciden." }, 400);
    }
    if (typeof mpPayment.date_approved !== "string" || Number.isNaN(Date.parse(mpPayment.date_approved))) {
      return jsonResponse({ success: false, error: "Mercado Pago no devolvió una fecha de aprobación válida." }, 409);
    }
    const { data: creditResult, error: creditError } = await ctx.supabaseAdmin.rpc("approve_credit_order_and_grant", {
      p_order_id: creditOrder.id,
      p_provider_payment_id: String(mpPayment.id),
      p_approved_at: mpPayment.date_approved,
      p_provider_metadata: { provider: "mercadopago", environment: getProviderEnvironment(), payment_status: "approved" },
    });
    if (creditError) {
      console.error("Error acreditando créditos:", creditError);
      return jsonResponse({ success: false, error: "No se pudieron acreditar los créditos." }, 500);
    }
    return jsonResponse({ success: true, credited: true, result: creditResult, payment_type: "credits" });
  }

  const { data: donation, error: donationLookupError } = await ctx.supabaseAdmin
    .from("donation_orders")
    .select("id, provider, provider_environment, amount_ars, currency, status")
    .eq("id", paymentRecordId)
    .maybeSingle();

  if (donationLookupError) {
    console.error("Error buscando donación:", donationLookupError);
    return jsonResponse({ success: false, error: "No se pudo verificar la donación." }, 500);
  }
  if (donation) {
    const amountMatches = Math.abs(Number(mpPayment.transaction_amount) - Number(donation.amount_ars)) < 0.01;
    if (donation.provider !== "mercadopago" || donation.provider_environment !== getProviderEnvironment() ||
        donation.currency !== "ARS" || mpPayment.currency_id !== "ARS" || !amountMatches) {
      console.error("Los datos del pago no coinciden con la donación.");
      return jsonResponse({ success: false, error: "Los datos del pago no coinciden." }, 400);
    }
    if (typeof mpPayment.date_approved !== "string" || Number.isNaN(Date.parse(mpPayment.date_approved))) {
      return jsonResponse({ success: false, error: "Mercado Pago no devolvió una fecha válida." }, 409);
    }
    const { error: donationUpdateError } = await ctx.supabaseAdmin
      .from("donation_orders")
      .update({ status: "approved", provider_payment_id: String(mpPayment.id), approved_at: mpPayment.date_approved, updated_at: new Date().toISOString() })
      .eq("id", donation.id)
      .eq("status", "pending");
    if (donationUpdateError) {
      console.error("No se pudo confirmar la donación:", donationUpdateError);
      return jsonResponse({ success: false, error: "No se pudo registrar la donación aprobada." }, 500);
    }
    return jsonResponse({ success: true, donation: true, payment_type: "donation" });
  }

  const { data: paymentRecord, error: lookupError } =
    await ctx.supabaseAdmin
      .from("premium_payments")
      .select("id, user_id, amount, currency, status, provider, payment_type, metadata")
      .eq("id", paymentRecordId)
      .maybeSingle();

  if (lookupError || !paymentRecord) {
    console.error("No se encontró el registro del pago:", lookupError);
    return jsonResponse({
      success: false,
      error: "No se encontró el pago registrado.",
    }, 404);
  }

  const amountMatches = Math.abs(
    Number(mpPayment.transaction_amount) - Number(paymentRecord.amount),
  ) < 0.01;

  if (
    paymentRecord.provider !== "mercadopago" ||
    paymentRecord.metadata?.environment !== getProviderEnvironment() ||
    paymentRecord.payment_type !== "one_time" ||
    paymentRecord.currency !== "ARS" ||
    mpPayment.currency_id !== "ARS" ||
    !amountMatches
  ) {
    console.error("Los datos del pago no coinciden con el registro.");
    return jsonResponse({
      success: false,
      error: "Los datos del pago no coinciden.",
    }, 400);
  }

  const { data: activationResult, error: activationError } =
    await ctx.supabaseAdmin.rpc("activate_premium_from_payment", {
      p_payment_record_id: paymentRecord.id,
      p_provider_payment_id: String(mpPayment.id),
    });

  if (activationError) {
    console.error("Error activando Premium:", activationError);
    return jsonResponse({
      success: false,
      error: "No se pudo activar Premium.",
    }, 500);
  }

  return jsonResponse({
    success: true,
    activated: activationResult === true,
    payment_type: "one_time",
  });
}

async function processSubscriptionPaymentByPaymentId(
  dataId: string,
  accessToken: string,
  ctx: any,
) {
  // Los pagos de suscripción también llegan como eventos "payment".
  // Primero verificamos el pago directamente con Mercado Pago.
  const providerEnvironment = getProviderEnvironment();
  const payment = await mpGet(
    `/v1/payments/${encodeURIComponent(dataId)}`,
    accessToken,
  );

  if (payment.status !== "approved") {
    return jsonResponse({
      success: true,
      message: "El pago todavía no está aprobado.",
    });
  }

  if (payment.currency_id !== "ARS") {
    return jsonResponse({ success: false, error: "La moneda del pago no es válida." }, 400);
  }

  const externalReference = String(payment.external_reference ?? "");
  if (!externalReference) {
    return await processCheckoutPayment(dataId, accessToken, ctx);
  }

  // La referencia externa de la suscripción es el UUID local de FastQR.
  const { data: subscription, error: subscriptionError } =
    await ctx.supabaseAdmin
      .from("premium_subscriptions")
      .select("id, user_id, provider_subscription_id, current_amount_ars")
      .eq("id", externalReference)
      .eq("provider", "mercadopago")
      .eq("provider_environment", providerEnvironment)
      .maybeSingle();

  if (subscriptionError) {
    console.error("Error buscando suscripción por referencia externa:", subscriptionError);
    return jsonResponse({ success: false, error: "No se pudo verificar la suscripción." }, 500);
  }

  // Si no corresponde a una suscripción local, sigue el flujo original de pago único.
  if (!subscription) {
    return await processCheckoutPayment(dataId, accessToken, ctx);
  }

  if (!subscription.provider_subscription_id) {
    console.error("El pago corresponde a una suscripción sin ID de preapproval:", subscription.id);
    return jsonResponse({ success: false, error: "La suscripción todavía no tiene una referencia válida en Mercado Pago." }, 409);
  }

  const expectedAmount = Number(subscription.current_amount_ars);
  if (
    !Number.isFinite(expectedAmount) ||
    Math.abs(Number(payment.transaction_amount) - expectedAmount) >= 0.01
  ) {
    console.error("El importe del pago no coincide con la suscripción:", subscription.id);
    return jsonResponse({ success: false, error: "El importe del pago no coincide con la suscripción registrada." }, 400);
  }

  // Encontramos la factura recurrente asociada al pago aprobado.
  const invoiceSearch = await mpGet(
    `/authorized_payments/search?payment_id=${encodeURIComponent(String(payment.id))}`,
    accessToken,
  );
  const invoices = Array.isArray(invoiceSearch.results) ? invoiceSearch.results : [];
  const invoice = invoices.find((item: JsonRecord) =>
    String(item?.payment?.id ?? "") === String(payment.id) &&
    String(item?.preapproval_id ?? "") === String(subscription.provider_subscription_id)
  );

  if (!invoice?.id) {
    console.error("No se encontró factura recurrente para el pago aprobado:", {
      paymentId: String(payment.id),
      subscriptionId: subscription.id,
    });
    return jsonResponse({
      success: false,
      error: "El pago está aprobado, pero Mercado Pago todavía no devuelve su factura de suscripción. No se realizó otro cobro; se puede volver a verificar.",
    }, 409);
  }

  return await processAuthorizedSubscriptionPayment(String(invoice.id), accessToken, ctx);
}

async function processSubscriptionPreapproval(
  dataId: string,
  accessToken: string,
  ctx: any,
) {
  const preapproval = await mpGet(
    `/preapproval/${encodeURIComponent(dataId)}`,
    accessToken,
  );
  const providerEnvironment = getProviderEnvironment();

  const localId = preapproval.external_reference;
  let query = ctx.supabaseAdmin
    .from("premium_subscriptions")
    .select("id, user_id, status, cancel_at_period_end")
    .eq("provider", "mercadopago")
    .eq("provider_environment", providerEnvironment);

  if (typeof localId === "string" && localId) {
    query = query.eq("id", localId);
  } else {
    query = query.eq("provider_subscription_id", String(preapproval.id));
  }

  const { data: subscription, error: lookupError } = await query.maybeSingle();
  if (lookupError || !subscription) {
    console.error("No se encontró la suscripción local:", lookupError);
    return jsonResponse({
      success: false,
      error: "No se encontró la suscripción registrada.",
    }, 404);
  }

  const providerStatus = String(preapproval.status ?? "").toLowerCase();
  const statusMap: Record<string, string> = {
    pending: "pending",
    authorized: "authorized",
    active: "active",
    paused: "paused",
    cancelled: "cancelled",
    canceled: "cancelled",
  };
  const mappedStatus = statusMap[providerStatus];
  if (!mappedStatus) {
    return jsonResponse({
      success: true,
      message: "Estado de suscripción recibido; no requiere cambios locales.",
    });
  }

  const now = new Date().toISOString();
  const update: JsonRecord = {
    provider_subscription_id: String(preapproval.id),
    status: mappedStatus,
    updated_at: now,
  };

  if (mappedStatus === "cancelled") {
    update.cancel_at_period_end = true;
    update.cancelled_at = now;
  }

  if (typeof preapproval.next_payment_date === "string") {
    update.next_payment_date = preapproval.next_payment_date;
  }

  const { error: updateError } = await ctx.supabaseAdmin
    .from("premium_subscriptions")
    .update(update)
    .eq("id", subscription.id);

  if (updateError) {
    console.error("No se pudo actualizar el estado de suscripción:", updateError);
    return jsonResponse({
      success: false,
      error: "No se pudo actualizar la suscripción en FastQR.",
    }, 500);
  }

  return jsonResponse({
    success: true,
    subscription_updated: true,
    status: mappedStatus,
  });
}

async function processAuthorizedSubscriptionPayment(
  dataId: string,
  accessToken: string,
  ctx: any,
) {
  const invoice = await mpGet(
    `/authorized_payments/${encodeURIComponent(dataId)}`,
    accessToken,
  );
  const providerEnvironment = getProviderEnvironment();

  // Una factura programada no significa que el cobro esté aprobado.
  const providerPaymentId = invoice?.payment?.id;
  if (!providerPaymentId || invoice?.payment?.status !== "approved") {
    return jsonResponse({
      success: true,
      message: "La factura recurrente todavía no tiene un pago aprobado.",
    });
  }

  const preapprovalId = invoice.preapproval_id;
  if (preapprovalId === undefined || preapprovalId === null) {
    return jsonResponse({
      success: false,
      error: "La factura no contiene una suscripción asociada.",
    }, 400);
  }

  // Verificación adicional del pago individual contra la API de pagos.
  const payment = await mpGet(
    `/v1/payments/${encodeURIComponent(String(providerPaymentId))}`,
    accessToken,
  );

  if (
    payment.status !== "approved" ||
    payment.currency_id !== "ARS" ||
    invoice.currency_id !== "ARS" ||
    Math.abs(
      Number(payment.transaction_amount) - Number(invoice.transaction_amount),
    ) >= 0.01
  ) {
    return jsonResponse({
      success: true,
      message: "El pago recurrente no superó las verificaciones de aprobación e importe.",
    });
  }

  const { data: subscription, error: subscriptionError } =
    await ctx.supabaseAdmin
      .from("premium_subscriptions")
      .select("id, user_id, provider_subscription_id, current_amount_ars, promo_first_payment_pending, standard_amount_ars")
      .eq("provider", "mercadopago")
      .eq("provider_environment", providerEnvironment)
      .eq("provider_subscription_id", String(preapprovalId))
      .maybeSingle();

  if (subscriptionError || !subscription) {
    console.error("No se encontró la suscripción de la factura:", subscriptionError);
    return jsonResponse({
      success: false,
      error: "No se encontró la suscripción asociada a la factura.",
    }, 404);
  }

  const invoiceAmount = Number(invoice.transaction_amount);
  if (
    !Number.isFinite(invoiceAmount) ||
    !Number.isFinite(Number(subscription.current_amount_ars)) ||
    Math.abs(invoiceAmount - Number(subscription.current_amount_ars)) >= 0.01
  ) {
    console.error("El importe de la factura no coincide con FastQR.");
    return jsonResponse({
      success: false,
      error: "El importe de la factura no coincide con el registrado.",
    }, 400);
  }

  let nextPaymentDate: string | null = null;
  try {
    const preapproval = await mpGet(
      `/preapproval/${encodeURIComponent(String(preapprovalId))}`,
      accessToken,
    );
    if (typeof preapproval.next_payment_date === "string") {
      nextPaymentDate = preapproval.next_payment_date;
    }
  } catch (error) {
    // La renovación aprobada se puede registrar aunque falle la consulta
    // informativa de la próxima fecha de cobro.
    console.error("No se pudo consultar la próxima fecha de cobro:", error);
  }

  // Solo acreditamos renovaciones con fecha de aprobación confirmada por
  // el recurso de pago. date_created de la factura no demuestra que el pago
  // haya sido aprobado y NOW() podría convertir una notificación incompleta
  // en una renovación ficticia.
  if (typeof payment.date_approved !== "string") {
    console.error("El pago aprobado no contiene date_approved:", {
      paymentId: String(payment.id),
      authorizedPaymentId: String(invoice.id ?? dataId),
    });
    return jsonResponse({
      success: false,
      error: "Mercado Pago no devolvió la fecha de aprobación del pago. Se volverá a verificar.",
    }, 409);
  }

  const paidTimestamp = new Date(payment.date_approved).getTime();
  if (!Number.isFinite(paidTimestamp)) {
    console.error("Mercado Pago devolvió una fecha de aprobación inválida:", {
      paymentId: String(payment.id),
    });
    return jsonResponse({
      success: false,
      error: "La fecha de aprobación del pago no es válida. Se volverá a verificar.",
    }, 409);
  }

  const paidAt = payment.date_approved;

  const { data: activationResult, error: activationError } =
    await ctx.supabaseAdmin.rpc(
      "activate_premium_from_subscription_payment",
      {
        p_provider_subscription_id: String(preapprovalId),
        p_authorized_payment_id: String(invoice.id ?? dataId),
        p_provider_payment_id: String(payment.id),
        p_amount: invoiceAmount,
        p_currency: String(invoice.currency_id),
        p_paid_at: paidAt,
        p_next_payment_date: nextPaymentDate,
      },
    );

  if (activationError) {
    console.error("Error activando renovación Premium:", activationError);
    if (isDuplicateSubscriptionError(activationError)) {
      try {
        const { data: dupSub } = await ctx.supabaseAdmin.from("premium_subscriptions").select("user_id")
          .eq("provider", "mercadopago").eq("provider_subscription_id", String(preapprovalId)).maybeSingle();
        if (dupSub?.user_id) await alertDuplicateSubscription(ctx.supabaseAdmin, { userId: dupSub.user_id, provider: "mercadopago", subscriptionId: String(preapprovalId), stage: "webhook" }, { report: reportError });
      } catch (alertError) { console.error("No se pudo avisar de la suscripción duplicada:", alertError); }
    }
    return jsonResponse({
      success: false,
      error: "No se pudo registrar la renovación Premium.",
    }, 500);
  }

  if (activationResult !== true) {
    console.error("La función SQL rechazó la renovación recurrente.");
    return jsonResponse({
      success: false,
      error: "La renovación no pudo validarse en FastQR.",
    }, 409);
  }

  // La primera factura promocional ya fue cobrada: pasar la suscripción al
  // precio estándar antes del próximo ciclo. La API permite modificar el monto
  // de una preapproval existente sin crear una nueva autorización.
  if (subscription.promo_first_payment_pending === true) {
    const standardAmount = Number(subscription.standard_amount_ars);
    if (!Number.isFinite(standardAmount) || standardAmount <= 0) {
      return jsonResponse({ success: false, error: "No se pudo validar el precio estándar de la suscripción." }, 500);
    }
    const updateResponse = await fetch(
      `${MP_API}/preapproval/${encodeURIComponent(String(preapprovalId))}`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ auto_recurring: { transaction_amount: standardAmount, currency_id: "ARS" } }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const updatedPreapproval = await updateResponse.json().catch(() => ({}));
    if (!updateResponse.ok) {
      console.error("No se pudo actualizar el precio recurrente promocional:", updateResponse.status, updatedPreapproval?.message);
      return jsonResponse({ success: false, error: "El primer pago fue registrado, pero no se pudo actualizar el precio de la próxima renovación. Se requiere reintentar la actualización." }, 503);
    }
    const { error: promoUpdateError } = await ctx.supabaseAdmin.from("premium_subscriptions")
      .update({ current_amount_ars: standardAmount, promo_first_payment_pending: false, updated_at: new Date().toISOString() })
      .eq("id", subscription.id).eq("promo_first_payment_pending", true);
    if (promoUpdateError) {
      console.error("No se pudo guardar el precio estándar de la suscripción:", promoUpdateError);
      return jsonResponse({ success: false, error: "No se pudo guardar el nuevo precio recurrente." }, 500);
    }
  }

  return jsonResponse({
    success: true,
    activated: true,
    payment_type: "subscription",
  });
}

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    try {
      if (req.method === "GET") {
        const configured = Deno.env.get("MP_ENVIRONMENT")?.trim().toLowerCase() === "live" && Boolean(Deno.env.get("MP_WEBHOOK_SECRET")) && Boolean(Deno.env.get("MP_ACCESS_TOKEN"));
        return jsonResponse({ success: configured, environment: "production", message: configured ? "FastQR Mercado Pago LIVE webhook activo." : "Webhook productivo sin configurar." }, configured ? 200 : 503);
      }

      if (req.method !== "POST") {
        return jsonResponse({ success: false, error: "Método no permitido." }, 405);
      }

      const webhookSecret = Deno.env.get("MP_WEBHOOK_SECRET");
      const accessToken = Deno.env.get("MP_ACCESS_TOKEN");
      if (!webhookSecret || !accessToken) {
        console.error("Faltan secretos de Mercado Pago.");
        return jsonResponse({ success: false, error: "Servicio no configurado." }, 500);
      }

      const url = new URL(req.url);
      let body: JsonRecord = {};
      try {
        body = await req.json();
      } catch {
        body = {};
      }

      const { dataId, type } = getNotification(url, body);
      const supportedTypes = new Set([
        "payment",
        "subscription_preapproval",
        "subscription_authorized_payment",
      ]);

      // Los eventos ajenos a este flujo no requieren procesamiento.
      if (!type || !supportedTypes.has(type)) {
        return jsonResponse({
          success: true,
          message: "Evento no gestionado por FastQR.",
        });
      }

      if (!dataId) {
        return jsonResponse({ success: false, error: "Falta el identificador del recurso." }, 400);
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
        return jsonResponse({ success: false, error: "Firma inválida." }, 401);
      }

      // Mercado Pago usa este recurso ficticio al ejecutar la prueba manual
      // de una notificación de suscripción. No debe consultarse en la API real.
      // La firma ya fue validada y este caso no modifica datos de FastQR.
      const isMercadoPagoTestNotification =
        body?.version === 8 &&
        (type === "subscription_preapproval" ||
          type === "subscription_authorized_payment") &&
        dataId === "123456" &&
        String(body?.id ?? "") === "123456" &&
        String(body?.data?.id ?? "") === "123456";

      if (isMercadoPagoTestNotification) {
        return jsonResponse({
          success: true,
          message: "Simulación no transaccional recibida; no se modificaron datos.",
        });
      }

      if (body?.live_mode !== true) {
        return jsonResponse({ success: true, ignored: true, message: "Evento no productivo ignorado por el webhook LIVE." });
      }

      if (type === "payment") {
        return await processSubscriptionPaymentByPaymentId(dataId, accessToken, ctx);
      }
      if (type === "subscription_preapproval") {
        return await processSubscriptionPreapproval(dataId, accessToken, ctx);
      }
      return await processAuthorizedSubscriptionPayment(dataId, accessToken, ctx);
    } catch (error) {
      console.error("Error en mp-webhook:", error);
      reportError(error, { function: "mp-webhook" });
      return jsonResponse({
        success: false,
        error: "Error interno procesando la notificación.",
      }, 500);
    }
  }),
};
