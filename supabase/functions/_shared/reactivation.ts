// Reactivar una renovación cancelada: ni Mercado Pago ni PayPal permiten reabrir una suscripción cancelada,
// así que se crea una nueva cuyo primer cobro empieza cuando termina el período ya pagado (sin cobrar dos veces).
export async function readReactivateFlag(req: Request): Promise<boolean> {
  const body = await req.clone().json().catch(() => null);
  return body?.reactivate === true;
}

export async function reactivationStart(admin: any, userId: string, provider: string, environment: string): Promise<string> {
  // No se reactiva si ya hay una suscripción viva (de cualquier proveedor) en el mismo entorno: evita cobrar dos veces.
  const { data: live, error: liveError } = await admin.from("premium_subscriptions").select("id")
    .eq("user_id", userId).eq("provider_environment", environment)
    .in("status", ["pending", "authorized", "active", "past_due", "paused"]).limit(1);
  if (liveError) throw new Error("SUBSCRIPTION_RECORD_FAILED");
  if (live?.length) throw new Error("SUBSCRIPTION_ALREADY_ACTIVE");
  const { data, error } = await admin.from("premium_subscriptions")
    .select("current_period_end")
    .eq("user_id", userId).eq("provider", provider).eq("provider_environment", environment).eq("status", "cancelled").eq("cancel_at_period_end", true)
    .gt("current_period_end", new Date(Date.now() + 5 * 60000).toISOString())
    .order("current_period_end", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("SUBSCRIPTION_RECORD_FAILED");
  if (!data?.current_period_end) throw new Error("INVALID_REQUEST");
  return new Date(data.current_period_end).toISOString();
}
