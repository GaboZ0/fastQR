import { describe, expect, it, vi } from "vitest";
import { alertDuplicateSubscription, findLiveSubscription, isDuplicateSubscriptionError } from "./subscriptions.ts";
import { fakeAdmin } from "./fake-admin.ts";

const ctx = { userId: "u1", provider: "mercadopago", subscriptionId: "sub-2", stage: "webhook" };

describe("subscriptions", () => {
  it("reconoce el rechazo del índice único", () => {
    expect(isDuplicateSubscriptionError({ code: "23505" })).toBe(true);
    expect(isDuplicateSubscriptionError({ message: 'duplicate key value violates unique constraint "premium_subscriptions_one_live_per_user"' })).toBe(true);
    expect(isDuplicateSubscriptionError({ code: "42P01", message: "otra cosa" })).toBe(false);
    expect(isDuplicateSubscriptionError(null)).toBe(false);
  });

  it("avisa al admin una sola vez y reporta a Sentry", async () => {
    const admin = fakeAdmin({ email_outbox: [] });
    const send = vi.fn().mockResolvedValue({ ok: true });
    const report = vi.fn();
    expect(await alertDuplicateSubscription(admin, ctx, { send, report, adminEmail: "admin@fastqr.com.ar" })).toBe(true);
    expect(await alertDuplicateSubscription(admin, ctx, { send, report, adminEmail: "admin@fastqr.com.ar" })).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe("admin@fastqr.com.ar");
    expect(send.mock.calls[0][1].html).toContain("sub-2");
    expect(report).toHaveBeenCalledTimes(2);
  });

  it("sin ADMIN_ALERT_EMAIL no manda correo pero igual reporta", async () => {
    const send = vi.fn(); const report = vi.fn();
    expect(await alertDuplicateSubscription(fakeAdmin({ email_outbox: [] }), ctx, { send, report, adminEmail: "" })).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("si la alerta falla por dentro, no lanza ni rompe el flujo", async () => {
    const report = vi.fn(() => { throw new Error("sentry caído"); });
    await expect(alertDuplicateSubscription(fakeAdmin({ email_outbox: [] }), ctx, { report, adminEmail: "a@b.c" })).resolves.toBe(false);
  });

  it("si Resend falla no borra el registro, así no se repite el aviso", async () => {
    const t = { email_outbox: [] as Array<Record<string, unknown>> };
    const send = vi.fn().mockResolvedValue({ ok: false, error: "RESEND_500" });
    const admin = fakeAdmin(t);
    await alertDuplicateSubscription(admin, ctx, { send, adminEmail: "a@b.c" });
    await alertDuplicateSubscription(admin, ctx, { send, adminEmail: "a@b.c" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(t.email_outbox[0].status).toBe("failed");
  });

  it("findLiveSubscription encuentra solo estados vivos del entorno", async () => {
    const admin = fakeAdmin({ premium_subscriptions: [
      { id: "a", user_id: "u1", provider_environment: "production", status: "cancelled" },
      { id: "b", user_id: "u1", provider_environment: "production", status: "active", provider: "paypal" },
      { id: "c", user_id: "u1", provider_environment: "test", status: "active" },
    ] });
    expect((await findLiveSubscription(admin, "u1", "production"))?.id).toBe("b");
    expect(await findLiveSubscription(admin, "u2", "production")).toBeNull();
  });
});
