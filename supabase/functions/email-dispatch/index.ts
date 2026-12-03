// Envía recibos de pagos aprobados y avisos de vencimiento (7 y 1 día). Pensada para correr cada pocos minutos
// con pg_cron + pg_net (ver docs/dns-resend.md). Protegida con EMAIL_DISPATCH_SECRET; sin RESEND_API_KEY no hace nada.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { expiryMail, receiptMail, sendEmail, type Mail } from "../_shared/email.ts";

const DAY = 86400000;
const BATCH = 50;

async function deliver(admin: any, userId: string, email: string, kind: string, dedupeKey: string, mail: Mail): Promise<boolean> {
  const { data, error } = await admin.from("email_outbox")
    .upsert({ user_id: userId, kind, dedupe_key: dedupeKey }, { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
  if (error || !data?.length) return false; // ya registrado: no se repite
  const result = await sendEmail(email, mail);
  if (result.ok) await admin.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", data[0].id);
  else await admin.from("email_outbox").delete().eq("id", data[0].id); // se reintenta en la próxima corrida
  return result.ok;
}

const planName = (tier: "premium" | "pro") => (tier === "premium" ? "fastqr Pro" : "fastqr Premium");

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("EMAIL_DISPATCH_SECRET");
  if (!secret || req.headers.get("x-dispatch-secret") !== secret) return new Response("forbidden", { status: 403 });
  if (!Deno.env.get("RESEND_API_KEY")) return Response.json({ skipped: "RESEND_NOT_CONFIGURED" });
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return new Response("config", { status: 500 });
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const now = Date.now(), since = new Date(now - 3 * DAY).toISOString();
  let sent = 0;

  const emails = new Map<string, string>();
  const emailOf = async (userId: string) => {
    if (!emails.has(userId)) {
      const { data } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
      emails.set(userId, data?.email ?? "");
    }
    return emails.get(userId)!;
  };

  const { data: payments } = await admin.from("premium_payments")
    .select("id,user_id,amount,currency,approved_at,plan_code,provider").eq("status", "approved").gt("approved_at", since).order("approved_at", { ascending: false }).limit(BATCH);
  for (const p of payments ?? []) {
    const to = await emailOf(p.user_id);
    if (!to) continue;
    const mail = receiptMail({ concept: `Plan ${p.plan_code ?? "fastqr"}`, amount: Number(p.amount), currency: p.currency, paidAt: p.approved_at, reference: p.id });
    if (await deliver(admin, p.user_id, to, "receipt", `receipt:premium:${p.id}`, mail)) sent++;
  }

  const { data: orders } = await admin.from("credit_orders")
    .select("id,user_id,product_code,credits_granted,amount_ars,amount_usd,currency,approved_at,status")
    .eq("status", "approved").gt("approved_at", since).limit(BATCH);
  for (const o of orders ?? []) {
    const to = await emailOf(o.user_id);
    if (!to) continue;
    const ars = o.currency === "ARS" && o.amount_ars != null;
    const mail = receiptMail({ concept: `+${o.credits_granted} cupos (${o.product_code})`, amount: Number(ars ? o.amount_ars : o.amount_usd), currency: ars ? "ARS" : "USD", paidAt: o.approved_at, reference: o.id });
    if (await deliver(admin, o.user_id, to, "receipt", `receipt:credit:${o.id}`, mail)) sent++;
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
      if (await deliver(admin, profile.id, profile.email, days === 1 ? "expiry_1d" : "expiry_7d", `expiry${days}:${tier}:${profile.id}:${until.slice(0, 10)}`, mail)) sent++;
    }
  }
  return Response.json({ sent });
});
