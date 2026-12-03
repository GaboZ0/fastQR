# 03 · Aviso y reintentos de pago fallido (`past_due`)
- `email-dispatch` avisa cuando una suscripción está en `past_due` y recuerda a los 3 y 6 días (3 correos como máximo por suscripción: `pastdue:<id>:<etapa>`).
- **Reintentos:** los hace cada proveedor (Mercado Pago reintenta solo; PayPal usa `payment_failure_threshold: 3` con `auto_bill_outstanding`). fastqr no puede forzar un cobro: avisa y pide actualizar el medio de pago.
- **Riesgos:** si el estado `past_due` no se actualiza por webhook, el aviso no sale; `mp-reconcile-subscriptions` cubre ese hueco.
- Migración nueva: `20261203002000_email_outbox_nuevos_tipos.sql` (amplía los tipos del outbox; NO aplicada).
