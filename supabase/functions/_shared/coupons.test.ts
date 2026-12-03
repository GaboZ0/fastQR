import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { reserveCoupon, releaseCoupon } from "./coupons.ts";

const fakeAdmin = (result: { data?: unknown; error?: unknown }) => {
  const calls: Array<[string, unknown]> = [];
  return { calls, rpc: (name: string, args: unknown) => { calls.push([name, args]); return Promise.resolve(result); } };
};

Deno.test("reserveCoupon devuelve el cupón y su porcentaje", async () => {
  const admin = fakeAdmin({ data: [{ coupon_id: "c1", discount_percent: "30", reserved_until: "x" }] });
  assertEquals(await reserveCoupon(admin, "u1", "ref1"), { id: "c1", percent: 30 });
  assertEquals(admin.calls[0], ["reserve_promotion_coupon", { p_user: "u1", p_ref: "ref1" }]);
});

Deno.test("reserveCoupon sin cupón disponible devuelve null (se cotiza a precio completo)", async () => {
  assertEquals(await reserveCoupon(fakeAdmin({ data: [] }), "u1", "ref1"), null);
});

Deno.test("reserveCoupon falla si la RPC falla", async () => {
  await assertRejects(() => reserveCoupon(fakeAdmin({ error: { message: "x" } }), "u1", "ref1"), Error, "PROMOTION_LOOKUP_FAILED");
});

Deno.test("releaseCoupon llama a la RPC con la referencia", async () => {
  const admin = fakeAdmin({});
  await releaseCoupon(admin, "ref1");
  assertEquals(admin.calls[0], ["release_promotion_coupon", { p_ref: "ref1" }]);
});
