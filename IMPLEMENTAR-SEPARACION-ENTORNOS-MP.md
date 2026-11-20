# FastQR — corrección de entornos de Mercado Pago

## Qué corrige

Las suscripciones históricas creadas con credenciales de prueba quedaban mezcladas con las suscripciones de producción. Al cambiar `MP_ACCESS_TOKEN` a producción, `mp-create-subscription` intentaba consultar una preapproval de prueba con el token productivo; Mercado Pago respondía HTTP 403 y FastQR devolvía 502.

Esta actualización incorpora `premium_subscriptions.provider_environment` (`test` / `production`) y hace que las funciones de creación, consulta, cancelación, webhook y reconciliación trabajen únicamente con suscripciones del entorno correspondiente al token configurado.

## Qué se conserva

- No se borran suscripciones ni pagos históricos.
- No se cancela ninguna suscripción en Mercado Pago.
- No se cambia el estado de las suscripciones históricas.
- No se modifican precios, checkout de pago único, credenciales ni secretos.
- Se mantiene el bloqueo conservador ante un 403 de una suscripción que pertenezca al mismo entorno: no se crea una segunda suscripción sin poder verificar la anterior.

## Orden obligatorio de implementación

1. Hacer una copia de seguridad de la base de datos.
2. En el proyecto Supabase `iilapyilhqqlckwswrii`, abrir SQL Editor.
3. Ejecutar una sola vez `supabase/sql/20261120_separate_mp_environments.sql`.
   - La migración asigna `test` a las filas históricas existentes, porque corresponden a la etapa previa con credenciales de prueba.
   - Las filas nuevas usan `production` por defecto; la Edge Function establece explícitamente el entorno detectado.
4. Desplegar las funciones:
   ```powershell
   npx.cmd supabase functions deploy mp-create-subscription --project-ref iilapyilhqqlckwswrii
   npx.cmd supabase functions deploy mp-cancel-subscription --project-ref iilapyilhqqlckwswrii
   npx.cmd supabase functions deploy mp-webhook --project-ref iilapyilhqqlckwswrii
   npx.cmd supabase functions deploy mp-reconcile-subscriptions --project-ref iilapyilhqqlckwswrii
   ```
5. No desplegar ni modificar `mp-create-payment` por esta corrección.
6. Probar primero el endpoint de suscripción sin confirmar ningún pago. Debe devolver `checkout_url` y abrir Mercado Pago.
7. Antes de autorizar, verificar importe, periodicidad y cuenta pagadora.
8. Luego comprobar el webhook y el registro local en `premium_subscriptions`.

## Detección de entorno

- `TEST-...` => `test`
- `APP_USR-...` => `production`
- Cualquier otro formato se rechaza de forma segura. No se adivina el entorno.

## Qué significa si vuelve a aparecer un 403

Si la fila ya pertenece al mismo entorno que el token, un 403 puede indicar que el token no tiene acceso a esa preapproval, que pertenece a otra aplicación/cuenta o que la referencia es incorrecta. En ese caso la función sigue sin crear otra suscripción automáticamente para evitar cobros duplicados. Hay que revisar el recurso en Mercado Pago y la cuenta propietaria.

## Validación realizada en este paquete

- Se comprobó la sintaxis TypeScript de las cuatro Edge Functions modificadas mediante el compilador TypeScript.
- No se pudo ejecutar `npm ci` en este entorno de revisión por timeout de descarga; por eso no se afirma que se haya ejecutado un build completo de Vite.
- No se ejecutó la migración contra la base de datos real ni se desplegaron funciones desde este paquete.
