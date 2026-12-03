import { describe, expect, it, vi } from "vitest";
import { runDispatch } from "./email-dispatch-core.ts";
import { fakeAdmin } from "./fake-admin.ts";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const base = () => ({
  profiles: [{ id: "u1", email: "ana@ejemplo.com", premium_until: null, pro_until: null }],
  premium_payments: [], credit_orders: [], premium_subscriptions: [], email_outbox: [],
});

describe("runDispatch", () => {
  it("manda un recibo por pago aprobado y no lo repite", async () => {
    const t = base();
    t.premium_payments.push({ id: "p1", user_id: "u1", amount: "5085.30", currency: "ARS", approved_at: "2026-12-09T10:00:00Z", plan_code: "premium_monthly", status: "approved" } as never);
    const send = vi.fn().mockResolvedValue({ ok: true });
    const admin = fakeAdmin(t as never);
    expect((await runDispatch(admin, send, NOW)).sent).toBe(1);
    expect((await runDispatch(admin, send, NOW)).sent).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe("ana@ejemplo.com");
  });

  it("si Resend falla, borra el registro y reintenta en la próxima corrida", async () => {
    const t = base();
    t.premium_payments.push({ id: "p1", user_id: "u1", amount: 3, currency: "USD", approved_at: "2026-12-09T10:00:00Z", plan_code: "x", status: "approved" } as never);
    const send = vi.fn().mockResolvedValueOnce({ ok: false, error: "RESEND_500" }).mockResolvedValue({ ok: true });
    const admin = fakeAdmin(t as never);
    expect((await runDispatch(admin, send, NOW)).sent).toBe(0);
    expect(t.email_outbox).toHaveLength(0);
    expect((await runDispatch(admin, send, NOW)).sent).toBe(1);
  });

  it("avisa del vencimiento a quien no tiene renovación automática, y no a quien sí", async () => {
    const t = base();
    t.profiles[0].premium_until = "2026-12-15T12:00:00Z" as never;
    const send = vi.fn().mockResolvedValue({ ok: true });
    expect((await runDispatch(fakeAdmin(t as never), send, NOW)).sent).toBe(1);
    const t2 = base();
    t2.profiles[0].premium_until = "2026-12-15T12:00:00Z" as never;
    t2.premium_subscriptions.push({ id: "s1", user_id: "u1", status: "active", cancel_at_period_end: false } as never);
    expect((await runDispatch(fakeAdmin(t2 as never), vi.fn().mockResolvedValue({ ok: true }), NOW)).sent).toBe(0);
  });

  it("past_due: avisa al pasar a past_due y recuerda a los 3 días, una vez por etapa", async () => {
    const t = base();
    t.premium_subscriptions.push({ id: "s1", user_id: "u1", provider: "mercadopago", status: "past_due", updated_at: "2026-12-10T08:00:00Z", current_period_end: "2026-12-10T08:00:00Z" } as never);
    const send = vi.fn().mockResolvedValue({ ok: true });
    const admin = fakeAdmin(t as never);
    expect((await runDispatch(admin, send, NOW)).sent).toBe(1);
    expect(send.mock.calls[0][1].subject).toContain("No pudimos cobrar");
    expect((await runDispatch(admin, send, NOW)).sent).toBe(0);
    expect((await runDispatch(admin, send, NOW + 3.5 * 86400000)).sent).toBe(1);
    expect(send.mock.calls[1][1].subject).toContain("Recordatorio");
  });
});
