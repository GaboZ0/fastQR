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
