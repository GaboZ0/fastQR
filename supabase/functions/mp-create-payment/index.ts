
import { withSupabase } from "npm:@supabase/server@1";

const jsonResponse = (
  body: Record<string, unknown>,
  status = 200,
) => Response.json(body, { status });

const USD_PRICE = 5;
const PREMIUM_DAYS = 30;
// Precio temporal de producción, limitado por correo verificado en el perfil del servidor.
const TEMPORARY_TEST_EMAIL = "arrietagabriel91@gmail.com";
const TEMPORARY_TEST_AMOUNT_ARS = 100;
const PREFERENCE_VALIDITY_MINUTES = 30;

const MP_API = "https://api.mercadopago.com";
const FRONTEND_URL = (Deno.env.get("FRONTEND_URL") || "https://fastqr.com.ar").replace(/\/$/, "");

async function getExchangeRate() {
  const response = await fetch(
    "https://dolarapi.com/v1/dolares/bolsa",
    {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    },
  );

  if (!response.ok) {
    throw new Error("No se pudo consultar el dólar MEP.");
  }

  const data = await response.json();

  const rate = Number(data?.venta);
  const updatedAt = data?.fechaActualizacion;

  if (
    !Number.isFinite(rate) ||
    rate <= 0 ||
    typeof updatedAt !== "string" ||
    Number.isNaN(Date.parse(updatedAt))
  ) {
    throw new Error("La cotización MEP recibida no es válida.");
  }

  const age = Date.now() - Date.parse(updatedAt);

  // Se permiten hasta 96 horas para contemplar fines de semana
  // y feriados del mercado financiero.
  if (
    age < -5 * 60 * 1000 ||
    age > 96 * 60 * 60 * 1000
  ) {
    throw new Error("La cotización MEP está desactualizada.");
  }

  return {
    rate,
    updatedAt,
    source: "DolarAPI - Dólar Bolsa (MEP vendedor)",
  };
}

export default {
  fetch: withSupabase(
    { auth: "user" },
    async (req, ctx) => {
      let paymentId: string | null = null;
      let preferenceRequestStarted = false;

      try {
        if (req.method !== "POST") {
          return jsonResponse({
            success: false,
            error: "Método no permitido.",
          }, 405);
        }

        const userId = ctx.userClaims?.id;

        if (!userId) {
          return jsonResponse({
            success: false,
            error: "No autorizado.",
          }, 401);
        }

        // Verificar el perfil desde el servidor.
        const { data: profile, error: profileError } =
          await ctx.supabaseAdmin
            .from("profiles")
            .select("id, email, plan, premium_until, is_suspended")
            .eq("id", userId)
            .maybeSingle();

        if (profileError || !profile) {
          console.error("Error verificando perfil:", profileError);

          return jsonResponse({
            success: false,
            error: "No se pudo verificar tu perfil.",
          }, 403);
        }

        if (profile.is_suspended) {
          return jsonResponse({
            success: false,
            error: "Tu cuenta está suspendida.",
          }, 403);
        }

        if (profile.plan === "premium" && (!profile.premium_until || new Date(profile.premium_until).getTime() > Date.now())) {
          return jsonResponse({
            success: false,
            error: "Tu cuenta ya tiene Premium vigente.",
          }, 409);
        }

        const accessToken = Deno.env.get("MP_ACCESS_TOKEN");

        if (!accessToken) {
          console.error("Falta MP_ACCESS_TOKEN.");

          return jsonResponse({
            success: false,
            error: "El servicio de pagos no está configurado.",
          }, 500);
        }

        // Evitar múltiples intentos de pago pendientes.
        const cutoff = new Date(
          Date.now() -
          PREFERENCE_VALIDITY_MINUTES * 60 * 1000,
        ).toISOString();

        const { data: existingPayment, error: pendingError } =
          await ctx.supabaseAdmin
            .from("premium_payments")
            .select("id")
            .eq("user_id", userId)
            .eq("payment_type", "one_time")
            .eq("status", "pending")
            .gte("created_at", cutoff)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (pendingError) {
          console.error(
            "Error comprobando pagos pendientes:",
            pendingError,
          );

          return jsonResponse({
            success: false,
            error: "No se pudo verificar si ya tenés un pago pendiente.",
          }, 500);
        }

        if (existingPayment) {
          return jsonResponse({
            success: false,
            error:
              "Ya tenés un intento de pago pendiente. Esperá a que finalice o expire antes de iniciar otro.",
          }, 409);
        }

        // Precio especial temporal SOLO para la cuenta de prueba confirmada.
        // La autorización se realiza en servidor contra el email del perfil autenticado;
        // nunca se confía en un importe enviado por el navegador.
        const isTemporaryTestPrice =
          accessToken.startsWith("APP_USR-") &&
          String(profile.email ?? "").trim().toLowerCase() === TEMPORARY_TEST_EMAIL;
        const exchange = await getExchangeRate();
        const amount = isTemporaryTestPrice
          ? TEMPORARY_TEST_AMOUNT_ARS
          : Math.round(USD_PRICE * exchange.rate * 100) / 100;
        const referenceAmountUsd = isTemporaryTestPrice
          ? Math.round((amount / exchange.rate) * 10000) / 10000
          : USD_PRICE;

        if (!Number.isFinite(amount) || amount <= 0) {
          throw new Error("El importe calculado no es válido.");
        }

        // Registrar el intento antes de comunicarse con Mercado Pago.
        const { data: payment, error: insertError } =
          await ctx.supabaseAdmin
            .from("premium_payments")
            .insert({
              user_id: userId,
              provider: "mercadopago",
              payment_type: "one_time",
              status: "pending",
              amount,
              currency: "ARS",
              reference_amount_usd: referenceAmountUsd,
              exchange_rate_ars: exchange.rate,
              exchange_rate_source: exchange.source,
              exchange_rate_at: exchange.updatedAt,
            })
            .select("id")
            .single();

        if (insertError || !payment) {
          console.error("Error registrando pago:", insertError);

          return jsonResponse({
            success: false,
            error: "No se pudo registrar el intento de pago.",
          }, 500);
        }

        paymentId = payment.id;

        if (!FRONTEND_URL.startsWith("https://")) {
          throw new Error("La URL pública de FastQR no está configurada de forma segura.");
        }

        // Crear una preferencia con vencimiento de 30 minutos.
        const now = new Date();
        const expiration = new Date(
          now.getTime() +
          PREFERENCE_VALIDITY_MINUTES * 60 * 1000,
        );

        const preference = {
          items: [
            {
              id: "fastqr-premium-30-days",
              title: "FastQR Premium - 30 días",
              description: "Acceso Premium durante 30 días.",
              quantity: 1,
              currency_id: "ARS",
              unit_price: amount,
            },
          ],

          external_reference: payment.id,

          back_urls: {
            success: `${FRONTEND_URL}/premium/success`,
            pending: `${FRONTEND_URL}/premium/pending`,
            failure: `${FRONTEND_URL}/premium/failure`,
          },

          auto_return: "approved",

          expires: true,
          expiration_date_from: now.toISOString(),
          expiration_date_to: expiration.toISOString(),

          statement_descriptor: "FASTQR PREMIUM",

          metadata: {
            user_id: userId,
            payment_record_id: payment.id,
            payment_type: "one_time",
            premium_days: PREMIUM_DAYS,
            reference_amount_usd: referenceAmountUsd,
            exchange_rate_ars: exchange.rate,
            exchange_rate_at: exchange.updatedAt,
            temporary_test_price: isTemporaryTestPrice,
          },
        };

        // Desde este punto, un timeout o corte de conexión deja incierto si
        // Mercado Pago alcanzó a crear la preferencia. En ese caso conservamos
        // el registro pending para impedir que el usuario genere otro intento
        // inmediatamente y potencialmente duplique el checkout.
        preferenceRequestStarted = true;
        const mpResponse = await fetch(
          `${MP_API}/checkout/preferences`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
              "X-Idempotency-Key": payment.id,
            },
            body: JSON.stringify(preference),
            signal: AbortSignal.timeout(20000),
          },
        );

        const mpData = await mpResponse.json().catch(() => null);

        if (
          !mpResponse.ok ||
          typeof mpData?.id !== "string" ||
          typeof mpData?.init_point !== "string"
        ) {
          console.error("Error creando preferencia:", {
            status: mpResponse.status,
            response: mpData,
          });

          await ctx.supabaseAdmin
            .from("premium_payments")
            .update({
              status: "rejected",
              updated_at: new Date().toISOString(),
            })
            .eq("id", payment.id);

          paymentId = null;

          return jsonResponse({
            success: false,
            error: "Mercado Pago no pudo crear el pago.",
          }, 502);
        }

        // Guardar el ID de preferencia, no el ID del pago.
        const { error: updateError } = await ctx.supabaseAdmin
          .from("premium_payments")
          .update({
            provider_preference_id: mpData.id,
            updated_at: new Date().toISOString(),
          })
          .eq("id", payment.id);

        if (updateError) {
          console.error(
            "No se pudo guardar la preferencia:",
            updateError,
          );

          await ctx.supabaseAdmin
            .from("premium_payments")
            .update({
              status: "rejected",
              updated_at: new Date().toISOString(),
            })
            .eq("id", payment.id);

          paymentId = null;

          return jsonResponse({
            success: false,
            error: "No se pudo guardar la referencia del pago.",
          }, 500);
        }

        paymentId = null;

        return jsonResponse({
          success: true,
          checkout_url: mpData.init_point,
          payment_id: payment.id,
          amount,
          currency: "ARS",
          reference_amount_usd: referenceAmountUsd,
          exchange_rate: exchange.rate,
          exchange_rate_source: exchange.source,
          exchange_rate_at: exchange.updatedAt,
          temporary_test_price: isTemporaryTestPrice,
          expires_at: expiration.toISOString(),
        });
      } catch (error) {
        console.error("Error creando pago:", error);

        // Antes de contactar a Mercado Pago podemos cerrar el registro fallido.
        // Después de iniciar la petición no sabemos si MP creó la preferencia:
        // conservar pending evita habilitar otro intento que pueda duplicarla.
        if (paymentId && !preferenceRequestStarted) {
          const { error: cleanupError } = await ctx.supabaseAdmin
            .from("premium_payments")
            .update({
              status: "rejected",
              updated_at: new Date().toISOString(),
            })
            .eq("id", paymentId);

          if (cleanupError) {
            console.error(
              "No se pudo actualizar el pago fallido:",
              cleanupError,
            );
          }
        } else if (paymentId && preferenceRequestStarted) {
          console.error(
            "Se conserva el pago como pending porque no se pudo confirmar el resultado de la petición a Mercado Pago:",
            paymentId,
          );
        }

        return jsonResponse({
          success: false,
          error: "Ocurrió un error al iniciar el pago. Intentá nuevamente.",
        }, 500);
      }
    },
  ),
};
