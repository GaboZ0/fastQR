# Plan de seguridad de pagos

Resumen del plan acordado (reserva de cupón, índice único de suscripciones, retiro de `mp-test-*`).

## 1. Reserva atómica de cupón
- Columnas `reserved_at`, `reserved_until`, `reserved_by_ref` en `user_promotion_coupons`.
- RPC `reserve_promotion_coupon(p_user, p_ref, p_ttl)`: un solo UPDATE sobre un candidato bloqueado con `FOR UPDATE SKIP LOCKED`. Elegible = no canjeado, vigente, campaña activa y sin reserva vigente de otra referencia. Si no hay cupón libre se cotiza a precio completo (no falla).
- Corrige además un bug previo: `getActiveCoupon` no filtraba `redeemed_at`.
- `release_promotion_coupon(p_ref)` al fallar el proveedor; `redeem_promotion_coupon` limpia la reserva. TTL de 45 min; la expiración es perezosa.
- Helper único `supabase/functions/_shared/coupons.ts` usado por `mp-create-payment`, `mp-create-subscription`, `paypal-create-order` y `paypal-create-subscription`.
- Riesgo residual: pago aprobado tras vencer la reserva. Gana el primer pago aprobado (el canje sigue siendo de una sola vez).

## 2. Índice único de suscripciones
- `unique (user_id, provider_environment) where status in ('authorized','active','past_due','paused')`.
- `pending` queda fuera a propósito (checkouts abandonados).
- La migración aborta con la lista de usuarios si hay duplicados; no corrige datos. Las correcciones se hacen aparte y con confirmación.

## 3. Retiro de `mp-test-*`
Código y bloques de `config.toml` fuera del repo; después, con permiso: `functions delete` y `secrets unset` (al final).

## Orden de despliegue
1. Resolver duplicados (con confirmación). 2. Migraciones. 3. Edge Functions. 4. Borrar funciones y secretos de test.
Las migraciones van antes que las funciones: nunca desplegar funciones que llamen a una RPC inexistente.
