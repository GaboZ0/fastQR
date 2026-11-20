# FastQR – paquete de correcciones del flujo de pagos

Este paquete parte del ZIP que compartiste el 19/11/2026 y contiene cambios coordinados en las Edge Functions y SQL.

## Cambios incluidos

1. `mp-webhook`
   - Registra las notificaciones en `payment_webhook_events`.
   - Usa la restricción única `(provider, provider_event_id)` para reconocer reintentos.
   - Devuelve éxito sin reprocesar eventos ya completados.
   - Deja los eventos fallidos como `processed = false` y registra el error para que puedan reintentarse.
   - Mantiene la validación de firma de Mercado Pago antes de procesar eventos.
   - Mantiene la respuesta especial de la simulación manual de suscripción, después de validar la firma.

2. `mp-create-payment` y `mp-create-subscription`
   - Incluyen `notification_url` explícita apuntando al webhook del proyecto Supabase correcto:
     `https://iilapyilhqqlckwswrii.supabase.co/functions/v1/mp-webhook`

3. SQL
   - `20261119_fastqr_payments_security.sql`: mantiene RLS habilitado, retira permisos directos de `anon` y `authenticated`, y deja a `service_role` los permisos de tabla que usan las Edge Functions. También restringe la ejecución de las RPC de activación a `service_role`.
   - `activate_premium_from_payment.sql`: copia local de la función de activación de pagos únicos que confirmaste instalada en Supabase.
   - `activate_premium_from_subscription_payment.sql`: se conserva como estaba en el ZIP recibido.

## Orden recomendado de instalación

### A. Copia de seguridad

Antes de ejecutar SQL, guarda una copia de seguridad de Supabase o al menos exporta las definiciones actuales de las funciones y tablas involucradas.

### B. Aplicar SQL

1. Abre Supabase > SQL Editor.
2. Ejecuta `supabase/sql/20261119_fastqr_payments_security.sql`.
3. Comprueba que termine con `Success`.
4. No ejecutes los archivos de función SQL si no estás reemplazando expresamente esas funciones. La migración de seguridad no cambia la lógica de activación.

### C. Desplegar Edge Functions

Desde PowerShell, dentro de la carpeta del proyecto:

```powershell
npx.cmd supabase functions deploy mp-webhook --project-ref iilapyilhqqlckwswrii
npx.cmd supabase functions deploy mp-create-payment --project-ref iilapyilhqqlckwswrii
npx.cmd supabase functions deploy mp-create-subscription --project-ref iilapyilhqqlckwswrii
```

No hace falta volver a desplegar `mp-reconcile-subscriptions` ni modificar el cron.

### D. Verificación posterior

1. En Supabase > Edge Functions, confirma que las tres funciones se desplegaron correctamente.
2. En Mercado Pago, confirma que la URL de notificaciones sea la del webhook anterior y que estén seleccionados los eventos de pagos y suscripciones.
3. Ejecuta la simulación de notificación desde Mercado Pago. La simulación debe recibir HTTP 200.
4. Revisa `payment_webhook_events`: debe aparecer el evento con `processed = true` si la simulación se procesó correctamente.
5. Para una compra real, usa credenciales reales de vendedor y comprador. Los pagos de prueba con credenciales TEST no generan notificaciones reales de pago; para probar el webhook se usa la simulación manual.

## Importante

- No compartas ni incluyas `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, claves `service_role` ni otros secretos en GitHub o en el frontend.
- No cambies el cron que ya está funcionando.
- Este paquete no puede validar credenciales ni ejecutar una compra real desde tu cuenta. Después del despliegue hay que completar la prueba de notificación y una prueba controlada con credenciales productivas.
- Si la migración SQL devuelve un error, detente y comparte el mensaje exacto antes de volver a ejecutarla.


## Corrección adicional: simulación repetida del webhook

La versión actual también contempla que Mercado Pago reutilice el identificador sintético `123456` en la simulación manual. Si el evento ya existe y está procesado, el webhook actualiza únicamente el registro de `payment_webhook_events` (tipo, payload, fecha y error), sin volver a ejecutar lógica de pagos ni modificar perfiles o suscripciones. La validación de firma sigue siendo obligatoria.

Para aplicar esta corrección, desplegar únicamente `mp-webhook`:

```powershell
npx.cmd supabase functions deploy mp-webhook --project-ref iilapyilhqqlckwswrii
```
