import { withSupabase } from "npm:@supabase/server@1";

const MP_API = "https://api.mercadopago.com";
const USD_PRICE = 5;
// Precio temporal de producción limitado a la cuenta confirmada por el usuario.
const TEMPORARY_TEST_EMAIL = "arrietagabriel91@gmail.com";
const TEMPORARY_TEST_AMOUNT_ARS = 1000;

type ProviderEnvironment = "test" | "production";

function getProviderEnvironment(accessToken: string): ProviderEnvironment {
  if (accessToken.startsWith("TEST-")) return "test";
  if (accessToken.startsWith("APP_USR-")) return "production";
  throw new Error("El token de Mercado Pago no permite identificar de forma segura el entorno.");
}
const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status });

async function getExchangeRate() {
  const response = await fetch("https://dolarapi.com/v1/dolares/bolsa", {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("No se pudo consultar el dólar MEP.");

  const data = await response.json();
  const rate = Number(data?.venta);
  const updatedAt = data?.fechaActualizacion;
  if (
    !Number.isFinite(rate) || rate <= 0 || typeof updatedAt !== "string" ||
    Number.isNaN(Date.parse(updatedAt))
  ) {
    throw new Error("La cotización MEP recibida no es válida.");
  }

  const age = Date.now() - Date.parse(updatedAt);
  if (age < -5 * 60 * 1000 || age > 96 * 60 * 60 * 1000) {
    throw new Error("La cotización MEP está desactualizada.");
  }
  return { rate, updatedAt, source: "DolarAPI - Dólar Bolsa (MEP vendedor)" };
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    let localSubscriptionId: string | null = null;
    try {
      if (req.method !== "POST") {
        return jsonResponse({ success: false, error: "Método no permitido." }, 405);
      }
      const userId = ctx.userClaims?.id;
      if (!userId) return jsonResponse({ success: false, error: "No autorizado." }, 401);

      const { data: profile, error: profileError } = await ctx.supabaseAdmin
        .from("profiles")
        .select("id, email, plan, is_suspended, role")
        .eq("id", userId)
        .maybeSingle();
      if (profileError || !profile) {
        return jsonResponse({ success: false, error: "No se pudo verificar tu perfil." }, 403);
      }
      if (profile.is_suspended) {
        return jsonResponse({ success: false, error: "Tu cuenta está suspendida." }, 403);
      }
      if (profile.role === "ceo") {
        return jsonResponse({ success: false, error: "La cuenta CEO no necesita una suscripción." }, 409);
      }

      // En pruebas, Mercado Pago exige que el pagador también sea un usuario de prueba.
      // MP_TEST_PAYER_EMAIL se configura SOLO como secret en Supabase; nunca desde el frontend.
      // En producción, al quitar ese secret, se utiliza el correo verificado del usuario FastQR.
      const testPayerEmail = Deno.env.get("MP_TEST_PAYER_EMAIL")?.trim();
      const payerEmail = testPayerEmail || profile.email;
      if (!payerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
        return jsonResponse({
          success: false,
          error: testPayerEmail
            ? "El correo del comprador de prueba no tiene un formato válido."
            : "Tu cuenta no tiene un correo válido para contratar.",
        }, 400);
      }

      const accessToken = Deno.env.get("MP_ACCESS_TOKEN");
      if (!accessToken) {
        return jsonResponse({ success: false, error: "El servicio de pagos no está configurado." }, 500);
      }

      const providerEnvironment = getProviderEnvironment(accessToken);
      const isTemporaryTestPrice =
        providerEnvironment === "production" &&
        String(profile.email ?? "").trim().toLowerCase() === TEMPORARY_TEST_EMAIL;

      const frontendUrl = (Deno.env.get("FRONTEND_URL") || "https://fastqr.com.ar").replace(/\/$/, "");
      if (!frontendUrl.startsWith("https://")) {
        return jsonResponse({ success: false, error: "La URL pública de FastQR no está configurada de forma segura." }, 500);
      }

      // Si ya hay una suscripción, primero consultamos su estado real en Mercado Pago.
      // Nunca creamos otra suscripción mientras la anterior siga pendiente o vigente.
      const { data: existing, error: existingError } = await ctx.supabaseAdmin
        .from("premium_subscriptions")
        .select("id, status, provider_subscription_id, current_amount_ars, reference_amount_usd, exchange_rate_ars, exchange_rate_source, exchange_rate_at, next_payment_date")
        .eq("user_id", userId)
        .eq("provider_environment", providerEnvironment)
        .in("status", ["pending", "authorized", "active", "past_due", "paused"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingError) {
        console.error("Error comprobando suscripciones existentes:", existingError);
        return jsonResponse({ success: false, error: "No se pudo verificar tu suscripción actual." }, 500);
      }

      if (existing) {
        if (!existing.provider_subscription_id) {
          console.error("Suscripción local sin ID de Mercado Pago:", existing.id);
          return jsonResponse({
            success: false,
            error: "Hay un intento de suscripción en revisión. No inicies otro pago; contactá al soporte para verificarlo.",
          }, 409);
        }

        const remoteResponse = await fetch(
          `${MP_API}/preapproval/${encodeURIComponent(existing.provider_subscription_id)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
            signal: AbortSignal.timeout(15000),
          },
        );
        const remote = await remoteResponse.json().catch(() => null);

        if (!remoteResponse.ok || !remote || remote.id !== existing.provider_subscription_id) {
          console.error("No se pudo verificar la suscripción existente en Mercado Pago:", {
            status: remoteResponse.status,
            response: remote,
          });
          return jsonResponse({
            success: false,
            error: remoteResponse.status === 403
              ? "Mercado Pago no autorizó consultar una suscripción anterior de este mismo entorno. No se creó otro cobro. Contactá al soporte para revisar el acceso de la cuenta de Mercado Pago."
              : "No pudimos verificar tu suscripción pendiente con Mercado Pago. No se creó otro cobro; intentá nuevamente más tarde.",
          }, 502);
        }

        // Comprobación adicional para no aceptar una referencia ajena o inconsistente.
        if (String(remote.external_reference ?? "") !== String(existing.id)) {
          console.error("La referencia externa de Mercado Pago no coincide con FastQR:", existing.id);
          return jsonResponse({
            success: false,
            error: "La referencia de tu suscripción no coincide. Contactá al soporte antes de volver a intentar.",
          }, 409);
        }

        const remoteStatus = String(remote.status ?? "").toLowerCase();
        const remoteNextPaymentDate = typeof remote.next_payment_date === "string"
          ? remote.next_payment_date
          : null;

        if (remoteStatus === "pending") {
          if (typeof remote.init_point !== "string" || !remote.init_point.startsWith("https://")) {
            console.error("La suscripción pendiente no devolvió un checkout válido:", existing.id);
            return jsonResponse({
              success: false,
              error: "Mercado Pago todavía no proporcionó el enlace de pago. Intentá nuevamente más tarde.",
            }, 502);
          }

          const { error: syncError } = await ctx.supabaseAdmin
            .from("premium_subscriptions")
            .update({ status: "pending", next_payment_date: remoteNextPaymentDate, updated_at: new Date().toISOString() })
            .eq("id", existing.id)
            .eq("user_id", userId);
          if (syncError) {
            console.error("No se pudo sincronizar la suscripción pendiente:", syncError);
            return jsonResponse({ success: false, error: "No se pudo recuperar tu intento de pago. Intentá nuevamente." }, 500);
          }

          return jsonResponse({
            success: true,
            checkout_url: remote.init_point,
            subscription_id: existing.id,
            amount: Number(existing.current_amount_ars),
            currency: "ARS",
            reference_amount_usd: Number(existing.reference_amount_usd ?? USD_PRICE),
            exchange_rate: Number(existing.exchange_rate_ars),
            exchange_rate_source: existing.exchange_rate_source,
            exchange_rate_at: existing.exchange_rate_at,
            reused_existing_subscription: true,
          });
        }

        if (remoteStatus === "authorized") {
          const { error: syncError } = await ctx.supabaseAdmin
            .from("premium_subscriptions")
            .update({ status: "authorized", next_payment_date: remoteNextPaymentDate, updated_at: new Date().toISOString() })
            .eq("id", existing.id)
            .eq("user_id", userId);
          if (syncError) console.error("No se pudo sincronizar el estado autorizado:", syncError);
          return jsonResponse({
            success: false,
            error: "Mercado Pago informa que tu suscripción ya está autorizada. Estamos verificando la confirmación del primer pago; no inicies otra suscripción.",
          }, 409);
        }

        if (["cancelled", "canceled", "expired", "finished"].includes(remoteStatus)) {
          const { error: expireError } = await ctx.supabaseAdmin
            .from("premium_subscriptions")
            .update({ status: "expired", updated_at: new Date().toISOString() })
            .eq("id", existing.id)
            .eq("user_id", userId);
          if (expireError) {
            console.error("No se pudo cerrar la suscripción finalizada:", expireError);
            return jsonResponse({ success: false, error: "No se pudo actualizar el estado de tu suscripción. Intentá nuevamente." }, 500);
          }
          // Continúa y crea un intento nuevo solamente después de confirmar que el anterior terminó.
        } else {
          // Estados como paused o cualquier estado desconocido se tratan de forma conservadora.
          return jsonResponse({
            success: false,
            error: `Tu suscripción figura como "${remoteStatus || "sin estado"}" en Mercado Pago. No creamos otra para evitar cobros duplicados; contactá al soporte si necesitás ayuda.`,
          }, 409);
        }
      }

      const exchange = await getExchangeRate();
      const amount = isTemporaryTestPrice
        ? TEMPORARY_TEST_AMOUNT_ARS
        : Math.round(USD_PRICE * exchange.rate * 100) / 100;
      const referenceAmountUsd = isTemporaryTestPrice
        ? Math.round((amount / exchange.rate) * 10000) / 10000
        : USD_PRICE;
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("El importe calculado no es válido.");

      const { data: subscription, error: insertError } = await ctx.supabaseAdmin
        .from("premium_subscriptions")
        .insert({
          user_id: userId,
          provider: "mercadopago",
          provider_environment: providerEnvironment,
          status: "pending",
          reference_amount_usd: referenceAmountUsd,
          exchange_rate_ars: exchange.rate,
          exchange_rate_source: exchange.source,
          exchange_rate_at: exchange.updatedAt,
          current_amount_ars: amount,
          cancel_at_period_end: false,
        })
        .select("id")
        .single();
      if (insertError || !subscription) {
        console.error("Error registrando suscripción:", insertError);
        return jsonResponse({ success: false, error: "No se pudo registrar el intento de suscripción." }, 500);
      }
      localSubscriptionId = subscription.id;

      const payload = {
        reason: "FastQR Premium - suscripción mensual",
        external_reference: subscription.id,
        payer_email: payerEmail,
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: amount,
          currency_id: "ARS",
        },
        back_url: `${frontendUrl}/premium/subscription-return`,
        status: "pending",
      };

      const mpResponse = await fetch(`${MP_API}/preapproval`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": subscription.id,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });
      const mpData = await mpResponse.json().catch(() => null);
      if (!mpResponse.ok || typeof mpData?.id !== "string" || typeof mpData?.init_point !== "string") {
        console.error("Mercado Pago no pudo crear la suscripción:", { status: mpResponse.status, response: mpData });
        await ctx.supabaseAdmin.from("premium_subscriptions")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", subscription.id);
        localSubscriptionId = null;
        return jsonResponse({ success: false, error: "Mercado Pago no pudo crear la suscripción." }, 502);
      }

      const nextPaymentDate = typeof mpData.next_payment_date === "string" ? mpData.next_payment_date : null;
      const { error: updateError } = await ctx.supabaseAdmin
        .from("premium_subscriptions")
        .update({
          provider_subscription_id: mpData.id,
          status: mpData.status === "authorized" ? "authorized" : "pending",
          next_payment_date: nextPaymentDate,
          updated_at: new Date().toISOString(),
        })
        .eq("id", subscription.id);
      if (updateError) {
        console.error("No se pudo guardar el ID de Mercado Pago:", updateError);
        // No cancelar automáticamente en MP: el checkout ya fue creado y debe poder reconciliarse.
        localSubscriptionId = null;
        return jsonResponse({ success: false, error: "La suscripción se creó, pero no pudimos guardar su referencia. Contactá al soporte antes de volver a intentarlo." }, 500);
      }

      localSubscriptionId = null;
      return jsonResponse({
        success: true,
        checkout_url: mpData.init_point,
        subscription_id: subscription.id,
        amount,
        currency: "ARS",
        reference_amount_usd: referenceAmountUsd,
        exchange_rate: exchange.rate,
        exchange_rate_source: exchange.source,
        exchange_rate_at: exchange.updatedAt,
        temporary_test_price: isTemporaryTestPrice,
      });
    } catch (error) {
      console.error("Error creando suscripción mensual:", error);
      if (localSubscriptionId) {
        await ctx.supabaseAdmin.from("premium_subscriptions")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", localSubscriptionId);
      }
      return jsonResponse({ success: false, error: "Ocurrió un error al iniciar la suscripción. Intentá nuevamente." }, 500);
    }
  }),
};
