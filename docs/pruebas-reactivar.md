# Pruebas de «Reactivar renovación» (sandbox)

**Estado: PENDIENTE.** No hay credenciales de sandbox cargadas: se retiraron los secretos `MP_TEST_*` y `mp-create-subscription` solo funciona con `MP_ENVIRONMENT=live`. No se probó contra ningún proveedor real.

## Qué falta para probarlo
- Mercado Pago: credenciales de la cuenta de prueba (vendedor y comprador) y poder correr la función con `MP_ENVIRONMENT=test` en un proyecto de Supabase aparte.
- PayPal: `PAYPAL_ENVIRONMENT=sandbox`, `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` de sandbox.

## Qué cubre hoy (sin proveedores)
- `_shared/reactivation.ts` y los tests de las funciones: el inicio de la nueva suscripción sale del servidor, nunca del cliente.
- Rechazo si ya hay una suscripción viva (cualquier proveedor, mismo entorno).

## Casos a probar cuando haya credenciales
1. Cancelar la renovación → ver «Reactivar» → completar el checkout → comprobar `start_date`/`start_time` = fin del período pagado y que no hay cobro inmediato.
2. Reactivar con un período que vence en menos de 5 minutos (debe rechazar).
3. Reactivar con otra suscripción viva (debe rechazar con mensaje claro).
4. Abandonar el checkout (queda `pending`; no bloquea el índice único).
5. El webhook activa la nueva suscripción y los correos (recibo) salen una vez.
6. Doble clic en el botón (no debe crear dos suscripciones).
