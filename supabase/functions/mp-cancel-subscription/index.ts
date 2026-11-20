import { withSupabase } from "npm:@supabase/server@1";

const MP_API = "https://api.mercadopago.com";

function getProviderEnvironment(accessToken: string): "test" | "production" {
  if (accessToken.startsWith("TEST-")) return "test";
  if (accessToken.startsWith("APP_USR-")) return "production";
  throw new Error("El token de Mercado Pago no permite identificar de forma segura el entorno.");
}
const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status });

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    try {
      if (req.method !== "POST") {
        return jsonResponse({ success: false, error: "Método no permitido." }, 405);
      }

      const userId = ctx.userClaims?.id;
      if (!userId) return jsonResponse({ success: false, error: "No autorizado." }, 401);

      const body = await req.json().catch(() => ({}));
      const action = body?.action === "status" ? "status" : "cancel";

      const accessToken = Deno.env.get("MP_ACCESS_TOKEN");
      if (!accessToken) return jsonResponse({ success: false, error: "El servicio de pagos no está configurado." }, 500);
      const providerEnvironment = getProviderEnvironment(accessToken);

      // La consulta se realiza con service_role dentro de la función; el cliente
      // nunca recibe permisos directos sobre premium_subscriptions.
      if (action === "status") {
        const { data: subscription, error } = await ctx.supabaseAdmin
          .from("premium_subscriptions")
          .select("status, provider_subscription_id, current_period_start, current_period_end, next_payment_date, cancel_at_period_end, current_amount_ars, reference_amount_usd, exchange_rate_ars, created_at")
          .eq("user_id", userId)
          .eq("provider", "mercadopago")
          .eq("provider_environment", providerEnvironment)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) {
          console.error("Error consultando suscripción:", error);
          return jsonResponse({ success: false, error: "No se pudo consultar el estado de tu suscripción." }, 500);
        }

        return jsonResponse({ success: true, subscription: subscription ?? null });
      }

      const { data: subscription, error: lookupError } = await ctx.supabaseAdmin
        .from("premium_subscriptions")
        .select("id, provider, provider_subscription_id, status, current_period_end, cancel_at_period_end")
        .eq("user_id", userId)
        .eq("provider", "mercadopago")
        .eq("provider_environment", providerEnvironment)
        .in("status", ["authorized", "active", "past_due", "pending"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lookupError) {
        console.error("Error buscando suscripción:", lookupError);
        return jsonResponse({ success: false, error: "No se pudo consultar tu suscripción." }, 500);
      }
      if (!subscription) return jsonResponse({ success: false, error: "No encontramos una suscripción que puedas cancelar." }, 404);
      if (!subscription.provider_subscription_id) {
        return jsonResponse({ success: false, error: "La suscripción todavía no tiene una referencia confirmada de Mercado Pago." }, 409);
      }
      if (subscription.cancel_at_period_end) {
        return jsonResponse({ success: true, cancelled: true, access_until: subscription.current_period_end, message: "La cancelación ya fue solicitada." });
      }

      // Mercado Pago documenta el estado "canceled" para cancelar una preapproval.
      const mpResponse = await fetch(`${MP_API}/preapproval/${encodeURIComponent(subscription.provider_subscription_id)}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "canceled" }),
        signal: AbortSignal.timeout(15000),
      });
      const mpData = await mpResponse.json().catch(() => null);
      if (!mpResponse.ok || (mpData?.status && !["canceled", "cancelled"].includes(String(mpData.status).toLowerCase()))) {
        console.error("Mercado Pago no pudo cancelar la suscripción:", { status: mpResponse.status, response: mpData });
        return jsonResponse({ success: false, error: "Mercado Pago no pudo procesar la cancelación. Tu suscripción no fue modificada en FastQR." }, 502);
      }

      const now = new Date().toISOString();
      const { error: updateError } = await ctx.supabaseAdmin
        .from("premium_subscriptions")
        .update({
          status: "cancelled",
          cancel_at_period_end: true,
          cancelled_at: now,
          next_payment_date: null,
          updated_at: now,
        })
        .eq("id", subscription.id)
        .eq("user_id", userId);

      if (updateError) {
        console.error("Mercado Pago canceló, pero no se pudo actualizar FastQR:", updateError);
        return jsonResponse({ success: false, error: "Mercado Pago procesó la cancelación, pero FastQR no pudo actualizar el registro. Contactá al soporte." }, 500);
      }

      return jsonResponse({
        success: true,
        cancelled: true,
        access_until: subscription.current_period_end,
        message: "La renovación fue cancelada. Tu acceso Premium se conserva hasta el final del período ya pagado.",
      });
    } catch (error) {
      console.error("Error en mp-cancel-subscription:", error);
      return jsonResponse({ success: false, error: "Ocurrió un error al gestionar tu suscripción." }, 500);
    }
  }),
};
