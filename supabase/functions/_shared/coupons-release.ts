import { releaseCoupon } from "./coupons.ts";

// Libera la reserva con un cliente propio (para los bloques catch, donde el cliente del pedido puede no existir).
export async function releaseCouponByRef(ref: string): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return;
  const { createClient } = await import("npm:@supabase/supabase-js@2.119.0");
  await releaseCoupon(createClient(url, key, { auth: { persistSession: false } }), ref);
}
