// Suscripciones duplicadas: el índice único premium_subscriptions_one_live_per_user impide tener dos vivas.
// Acá se detecta ese rechazo, se registra (Sentry) y se avisa al admin por correo, sin repetir el aviso.
import { duplicateSubscriptionMail, sendEmail, type Mail } from "./email.ts";

export const LIVE_STATUSES = ["authorized", "active", "past_due", "paused"];

export function isDuplicateSubscriptionError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return Boolean(e) && (e!.code === "23505" || /premium_subscriptions_one_live_per_user/.test(String(e!.message ?? "")));
}

export async function findLiveSubscription(admin: any, userId: string, environment: string) {
  const { data, error } = await admin.from("premium_subscriptions").select("id,provider,provider_subscription_id,status")
    .eq("user_id", userId).eq("provider_environment", environment).in("status", LIVE_STATUSES).limit(1);
  if (error) throw new Error("SUBSCRIPTION_RECORD_FAILED");
  return data?.[0] ?? null;
}

export interface DuplicateContext { userId: string; provider: string; subscriptionId: string; stage: string }
type Notify = (error: unknown, context: Record<string, string>) => void;
type Send = (to: string, mail: Mail) => Promise<{ ok: boolean; error?: string }>;

async function alertUnsafe(
  admin: any, ctx: DuplicateContext, deps: { report?: Notify; send?: Send; adminEmail?: string } = {},
): Promise<boolean> {
  const adminEmail = deps.adminEmail ?? Deno.env.get("ADMIN_ALERT_EMAIL") ?? "";
  deps.report?.(new Error("DUPLICATE_SUBSCRIPTION_BLOCKED"), { provider: ctx.provider, stage: ctx.stage });
  if (!adminEmail) return false;
  const { data, error } = await admin.from("email_outbox")
    .upsert({ user_id: ctx.userId, kind: "admin_duplicate_subscription", dedupe_key: `dup:${ctx.userId}:${ctx.subscriptionId}` },
      { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
  if (error || !data?.length) return false;
  const result = await (deps.send ?? sendEmail)(adminEmail, duplicateSubscriptionMail(ctx));
  if (result.ok) await admin.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", data[0].id);
  else await admin.from("email_outbox").update({ status: "failed", error: result.error }).eq("id", data[0].id); // sin borrar: el aviso no se repite en cada intento
  return result.ok;
}

// Nunca debe romper el flujo de pago ni tapar el error original: cualquier falla de la alerta se traga.
export async function alertDuplicateSubscription(
  admin: any, ctx: DuplicateContext, deps: { report?: Notify; send?: Send; adminEmail?: string } = {},
): Promise<boolean> {
  try { return await alertUnsafe(admin, ctx, deps); } catch { return false; }
}
