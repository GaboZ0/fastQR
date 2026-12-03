import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { escapeHtml, expiryMail, receiptMail, sendEmail } from "./email.ts";

Deno.test("receiptMail incluye concepto, importe y escapa HTML", () => {
  const m = receiptMail({ concept: "<b>Pro</b>", amount: 3.9, currency: "USD", paidAt: "2026-12-02T10:00:00Z", reference: "abc" });
  assertStringIncludes(m.html, "&lt;b&gt;Pro&lt;/b&gt;");
  assertStringIncludes(m.html, "USD 3.90");
  assertStringIncludes(m.text, "2026-12-02");
});

Deno.test("expiryMail distingue 7 días y 1 día", () => {
  assertStringIncludes(expiryMail({ planName: "fastqr Pro", expiresAt: "2026-12-09T00:00:00Z", days: 7 }).subject, "7 días");
  assertStringIncludes(expiryMail({ planName: "fastqr Pro", expiresAt: "2026-12-03T00:00:00Z", days: 1 }).subject, "mañana");
});

Deno.test("escapeHtml", () => assertEquals(escapeHtml(`<a href="x">&</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;"));

Deno.test("sendEmail sin RESEND_API_KEY no envía", async () => {
  Deno.env.delete("RESEND_API_KEY");
  const r = await sendEmail("a@b.c", { subject: "s", html: "h", text: "t" });
  assert(!r.ok);
  assertEquals(r.error, "RESEND_NOT_CONFIGURED");
});
