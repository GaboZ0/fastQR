// Envía recibos, avisos de vencimiento y de pago fallido. Pensada para correr cada pocos minutos
// con pg_cron + pg_net (ver docs/dns-resend.md). Protegida con EMAIL_DISPATCH_SECRET; sin RESEND_API_KEY no hace nada.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { sendEmail } from "../_shared/email.ts";
import { runDispatch } from "../_shared/email-dispatch-core.ts";

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("EMAIL_DISPATCH_SECRET");
  if (!secret || req.headers.get("x-dispatch-secret") !== secret) return new Response("forbidden", { status: 403 });
  if (!Deno.env.get("RESEND_API_KEY")) return Response.json({ skipped: "RESEND_NOT_CONFIGURED" });
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return new Response("config", { status: 500 });
  const admin = createClient(url, key, { auth: { persistSession: false } });
  return Response.json(await runDispatch(admin, sendEmail));
});
