// Reserva de cupones promocionales. La elegibilidad vive solo en SQL (reserve_promotion_coupon),
// así los cuatro flujos de pago comparten la misma regla y no hay carreras entre pedidos.
export interface ReservedCoupon { id: string; percent: number }

export async function reserveCoupon(admin: any, userId: string, ref: string): Promise<ReservedCoupon | null> {
  const { data, error } = await admin.rpc("reserve_promotion_coupon", { p_user: userId, p_ref: ref });
  if (error) throw new Error("PROMOTION_LOOKUP_FAILED");
  const row = Array.isArray(data) ? data[0] : data;
  return row?.coupon_id ? { id: row.coupon_id, percent: Number(row.discount_percent) } : null;
}

export async function releaseCoupon(admin: any, ref: string): Promise<void> {
  await admin.rpc("release_promotion_coupon", { p_ref: ref }).catch(() => {});
}
