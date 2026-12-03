# 04 · Aviso al admin por suscripción duplicada
- **Antes de crear** (`mp-create-subscription`, `paypal-create-subscription`): si el usuario ya tiene una suscripción viva en el mismo entorno, se responde 409 `SUBSCRIPTION_ALREADY_ACTIVE` con un mensaje claro y se avisa al admin.
- **Después de pagar** (webhooks): si el índice único rechaza la activación (23505), se reporta a Sentry y se envía un correo al admin (`ADMIN_ALERT_EMAIL`), una sola vez por suscripción (`dup:<usuario>:<suscripción>`).
- **Qué hace el admin:** cancelar la sobrante en el proveedor y reembolsar si corresponde (no es automático a propósito).
- **Riesgos:** sin `ADMIN_ALERT_EMAIL` solo queda el reporte a Sentry y el log.
