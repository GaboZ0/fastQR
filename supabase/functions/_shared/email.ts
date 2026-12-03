// Correos transaccionales con Resend (API REST, sin SDK). Es opcional: sin RESEND_API_KEY no se envía nada.
export const escapeHtml = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface Mail { subject: string; html: string; text: string }

const SITE = "https://www.fastqr.com.ar";
const shell = (title: string, bodyHtml: string): string =>
  `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">` +
  `<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>${bodyHtml}` +
  `<p style="margin:24px 0 0;font-size:12px;color:#666">fastqr · <a href="${SITE}">fastqr.com.ar</a></p></div>`;

export interface ReceiptInput { concept: string; amount: number; currency: string; paidAt: string; reference: string }

export function receiptMail(i: ReceiptInput): Mail {
  const amount = `${i.currency} ${i.amount.toFixed(2)}`;
  const date = i.paidAt.slice(0, 10);
  const subject = "Recibo de tu pago en fastqr / Your fastqr payment receipt";
  const rows = `<p>Gracias por tu compra. / Thanks for your purchase.</p><table style="border-collapse:collapse">` +
    [["Concepto / Item", i.concept], ["Importe / Amount", amount], ["Fecha / Date", date], ["Referencia / Reference", i.reference]]
      .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#666">${k}</td><td>${escapeHtml(v)}</td></tr>`).join("") + `</table>`;
  const text = `Gracias por tu compra / Thanks for your purchase\n${i.concept}\n${amount}\n${date}\nRef: ${i.reference}\n${SITE}`;
  return { subject, html: shell("Recibo de pago / Payment receipt", rows), text };
}

export interface ExpiryInput { planName: string; expiresAt: string; days: 7 | 1 }

export function expiryMail(i: ExpiryInput): Mail {
  const date = i.expiresAt.slice(0, 10);
  const es = i.days === 1 ? "mañana" : "en 7 días";
  const en = i.days === 1 ? "tomorrow" : "in 7 days";
  const subject = `Tu plan ${i.planName} vence ${es} / Your plan expires ${en}`;
  const body = `<p>Tu plan <b>${escapeHtml(i.planName)}</b> vence el ${date}. Renovalo desde <a href="${SITE}">tu cuenta</a> para no perder tus QR dinámicos y enlaces.</p>` +
    `<p>Your <b>${escapeHtml(i.planName)}</b> plan expires on ${date}. Renew it from <a href="${SITE}">your account</a> to keep your dynamic QR codes and links.</p>`;
  const text = `Tu plan ${i.planName} vence el ${date} / Your plan expires on ${date}\n${SITE}`;
  return { subject, html: shell(subject, body), text };
}

export async function sendEmail(to: string, mail: Mail): Promise<{ ok: boolean; error?: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_NOT_CONFIGURED" };
  const from = Deno.env.get("EMAIL_FROM") ?? "fastqr <avisos@fastqr.com.ar>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? { ok: true } : { ok: false, error: `RESEND_${res.status}` };
  } catch {
    return { ok: false, error: "RESEND_NETWORK" };
  }
}
