import { describe, expect, it } from "vitest";
import { reserveCoupon, releaseCoupon } from "./coupons.ts";

const fakeAdmin = (result: { data?: unknown; error?: unknown }) => {
  const calls: Array<[string, unknown]> = [];
  return { calls, rpc: (name: string, args: unknown) => { calls.push([name, args]); return Promise.resolve(result); } };
};

describe("coupons", () => {
  it("reserveCoupon devuelve el cupón y su porcentaje", async () => {
    const admin = fakeAdmin({ data: [{ coupon_id: "c1", discount_percent: "30", reserved_until: "x" }] });
    expect(await reserveCoupon(admin, "u1", "ref1")).toEqual({ id: "c1", percent: 30 });
    expect(admin.calls[0]).toEqual(["reserve_promotion_coupon", { p_user: "u1", p_ref: "ref1" }]);
  });
  it("sin cupón disponible devuelve null (se cotiza a precio completo)", async () => {
    expect(await reserveCoupon(fakeAdmin({ data: [] }), "u1", "ref1")).toBeNull();
  });
  it("falla si la RPC falla", async () => {
    await expect(reserveCoupon(fakeAdmin({ error: { message: "x" } }), "u1", "ref1")).rejects.toThrow("PROMOTION_LOOKUP_FAILED");
  });
  it("releaseCoupon llama a la RPC con la referencia", async () => {
    const admin = fakeAdmin({});
    await releaseCoupon(admin, "ref1");
    expect(admin.calls[0]).toEqual(["release_promotion_coupon", { p_ref: "ref1" }]);
  });
});
