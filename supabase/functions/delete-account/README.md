# Eliminación segura de cuenta

La Edge Function `delete-account` debe desplegarse con verificación JWT habilitada. Nunca se debe exponer `SUPABASE_SERVICE_ROLE_KEY` al navegador ni incluir secretos en Git.

## Secretos requeridos

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MP_ENVIRONMENT=live` y `MP_ACCESS_TOKEN` para suscripciones de Mercado Pago en producción
- `MP_TEST_ENVIRONMENT=test` y `MP_TEST_ACCESS_TOKEN` para suscripciones de prueba de Mercado Pago
- `PAYPAL_ENVIRONMENT=live`, `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` para PayPal producción
- Para cancelar suscripciones PayPal de prueba mientras la configuración principal está en live: `PAYPAL_TEST_CLIENT_ID` y `PAYPAL_TEST_CLIENT_SECRET`

La función falla de forma segura si encuentra una suscripción activa cuyo entorno no puede autenticar. No debe eliminarse la cuenta hasta confirmar cada cancelación.

## Orden de ejecución

1. Validar JWT y autenticación reciente (máximo 10 minutos).
2. Validar confirmación exacta `DELETE`.
3. Consultar todas las suscripciones activas, pendientes, autorizadas, vencidas con mora o pausadas.
4. Cancelar cada suscripción con las credenciales del mismo proveedor y entorno.
5. Ejecutar `public.delete_account_and_anonymize` para anonimizar registros contables y borrar contenidos no financieros.
6. Eliminar el usuario de Supabase Auth.

## Pruebas antes de producción

- Probar con usuarios de prueba aislados en Mercado Pago Sandbox y PayPal Sandbox.
- Probar los casos sin suscripciones, una suscripción por proveedor y varias suscripciones.
- Simular credenciales ausentes, proveedor no disponible, ID de suscripción ausente, cancelación rechazada y fallo de anonimización.
- Confirmar que ante cualquier fallo previo al paso 5 la cuenta sigue intacta.
- Confirmar que, tras el borrado, sobreviven importes, monedas, estados y fechas de registros contables, sin IDs de usuario, datos personales, metadatos ni referencias externas de pagador.
- Verificar que perfiles, historial QR, enlaces, QR dinámicos, grants dirigidos al usuario y sesiones desaparecen.
- No ejecutar pruebas destructivas con cuentas reales.

La migración de este directorio debe aplicarse antes de desplegar la función. La función debe desplegarse solo después de completar pruebas en un entorno aislado.
