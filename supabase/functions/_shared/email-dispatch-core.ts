// Lógica del despacho de correos (separada de la función para poder probarla con un cliente falso).
import { expiryMail, pastDueMail, receiptMail, type Mail } from "./email.ts";

const DAY = 86400000;
const BATCH = 50;

export type SendFn = (to: string, mail: Mail) => Promise<{ ok: boolean; error?: string }>;

async function deliver(admin: any, send: SendFn, userId: string, email: string, kind: string, dedupeKey: string, mail: Mail): Promise<boolean> {
  const { data, error } = await admin.from("email_outbox")
    .upsert({ user_id: userId, kind, dedupe_key: dedupeKey }, { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
  if (error || !data?.length) return false; // ya registrado: no se repite
  const result = await send(email, mail);
  if (result.ok) await admin.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", data[0].id);
  else await admin.from("email_outbox").delete().eq("id", data[0].id); // se reintenta en la próxima corrida
  return result.ok;
}

const planName = (tier: "premium" | "pro") => (tier === "premium" ? "fastqr Pro" : "fastqr Premium");
const providerName = (p: string) => (p === "paypal" ? "PayPal" : "Mercado Pago");

export async function runDispatch(admin: any, send: SendFn, now = Date.now()): Promise<{ sent: number }> {
  const since = new Date(now - 3 * DAY).toISOString();
  let sent = 0;
  const emails = new Map<string, string>();
  const emailOf = async (userId: string) => {
    if (!emails.has(userId)) {
      const { data } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
      emails.set(userId, data?.email ?? "");
    }
    return emails.get(userId)!;
  };

  const { data: payments, error: paymentsError } = await admin.from("premium_payments")
    .select("id,user_id,amount,currency,approved_at,plan_code,provider").eq("status", "approved").gt("approved_at", since).order("approved_at", { ascending: false }).limit(BATCH);
  if (paymentsError) throw new Error("PAYMENTS_QUERY_FAILED");
  for (const p of payments ?? []) {
    const to = await emailOf(p.user_id);
    if (!to) continue;
    const mail = receiptMail({ concept: `Plan ${p.plan_code ?? "fastqr"}`, amount: Number(p.amount), currency: p.currency, paidAt: p.approved_at, reference: p.id });
    if (await deliver(admin, send, p.user_id, to, "receipt", `receipt:premium:${p.id}`, mail)) sent++;
  }

  const { data: orders, error: ordersError } = await admin.from("credit_orders")
    .select("id,user_id,product_code,credits_granted,amount_ars,amount_usd,currency,approved_at,status")
    .eq("status", "approved").gt("approved_at", since).order("approved_at", { ascending: false }).limit(BATCH);
  if (ordersError) throw new Error("ORDERS_QUERY_FAILED");
  for (const o of orders ?? []) {
    const to = await emailOf(o.user_id);
    if (!to) continue;
    const ars = o.currency === "ARS" && o.amount_ars != null;
    const mail = receiptMail({ concept: `+${o.credits_granted} cupos (${o.product_code})`, amount: Number(ars ? o.amount_ars : o.amount_usd), currency: ars ? "ARS" : "USD", paidAt: o.approved_at, reference: o.id });
    if (await deliver(admin, send, o.user_id, to, "receipt", `receipt:credit:${o.id}`, mail)) sent++;
  }

  // Avisos de vencimiento: solo a quienes no tienen una suscripción que se renueva sola.
  const horizon = new Date(now + 7 * DAY).toISOString();
  for (const tier of ["premium", "pro"] as const) {
    const column = tier === "premium" ? "premium_until" : "pro_until";
    const { data: due } = await admin.from("profiles").select(`id,email,${column}`)
      .gt(column, new Date(now).toISOString()).lte(column, horizon).limit(200);
    for (const profile of (due ?? []) as Array<Record<string, any>>) {
      if (!profile.email) continue;
      const { data: live } = await admin.from("premium_subscriptions").select("id")
        .eq("user_id", profile.id).in("status", ["authorized", "active"]).eq("cancel_at_period_end", false).limit(1);
      if (live?.length) continue;
      const until = String(profile[column]);
      const days = Date.parse(until) - now <= DAY ? 1 : 7;
      const mail = expiryMail({ planName: planName(tier), expiresAt: until, days });
      if (await deliver(admin, send, profile.id, profile.email, days === 1 ? "expiry_1d" : "expiry_7d", `expiry${days}:${tier}:${profile.id}:${until.slice(0, 10)}`, mail)) sent++;
    }
  }

  // Pago fallido: aviso al pasar a past_due y recordatorios a los 3 y 6 días. El reintento del cobro lo hace
  // cada proveedor (Mercado Pago y PayPal reintentan solos); acá solo se avisa y se manda al usuario a actualizar el medio de pago.
  const { data: pastDue, error: pastDueError } = await admin.from("premium_subscriptions")
    .select("id,user_id,provider,updated_at,current_period_end").eq("status", "past_due").limit(100);
  if (pastDueError) throw new Error("PAST_DUE_QUERY_FAILED");
  for (const sub of pastDue ?? []) {
    const to = await emailOf(sub.user_id);
    if (!to) continue;
    // Etapa según los días desde el vencimiento del cobro (no desde updated_at, que cambia con cualquier reintento de webhook).
    const dueSince = Date.parse(sub.current_period_end ?? sub.updated_at);
    const stage = Math.max(0, Math.min(2, Math.floor((now - dueSince) / (3 * DAY))));
    if (Number.isNaN(stage)) continue;
    const mail = pastDueMail({ provider: providerName(sub.provider), reminder: stage > 0 });
    if (await deliver(admin, send, sub.user_id, to, "past_due", `pastdue:${sub.id}:${String(sub.current_period_end ?? "").slice(0, 10)}:${stage}`, mail)) sent++;
  }
  return { sent };
}
