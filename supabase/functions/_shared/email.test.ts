import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeHtml, expiryMail, receiptMail, sendEmail } from "./email.ts";

afterEach(() => vi.unstubAllGlobals());

describe("email", () => {
  it("receiptMail incluye concepto e importe y escapa HTML", () => {
    const m = receiptMail({ concept: "<b>Pro</b>", amount: 3.9, currency: "USD", paidAt: "2026-12-02T10:00:00Z", reference: "abc" });
    expect(m.html).toContain("&lt;b&gt;Pro&lt;/b&gt;");
    expect(m.html).toContain("USD 3.90");
    expect(m.text).toContain("2026-12-02");
  });
  it("expiryMail distingue 7 días y 1 día", () => {
    expect(expiryMail({ planName: "fastqr Pro", expiresAt: "2026-12-09T00:00:00Z", days: 7 }).subject).toContain("7 días");
    expect(expiryMail({ planName: "fastqr Pro", expiresAt: "2026-12-03T00:00:00Z", days: 1 }).subject).toContain("mañana");
  });
  it("escapeHtml", () => {
    expect(escapeHtml(`<a href="x">&</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
  });
  it("sin RESEND_API_KEY no envía", async () => {
    vi.stubGlobal("Deno", { env: { get: () => undefined } });
    expect(await sendEmail("a@b.c", { subject: "s", html: "h", text: "t" })).toEqual({ ok: false, error: "RESEND_NOT_CONFIGURED" });
  });
  it("con clave llama a Resend", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "RESEND_API_KEY" ? "re_x" : undefined) } });
    vi.stubGlobal("fetch", fetchMock);
    expect((await sendEmail("a@b.c", { subject: "s", html: "h", text: "t" })).ok).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails");
  });
});
