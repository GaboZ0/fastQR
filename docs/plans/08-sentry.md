# 08 · Sentry
**Estado:** integración completa y verificada; PENDIENTE el DSN (lo carga el dueño). Sin DSN no se carga el SDK ni se envía nada.

## Verificado
- Sitio: `initMonitoring()` en `src/main.jsx`, `AppErrorBoundary`, `captureError` en el guardado de Mis QR. Tests en `src/lib/monitoring.test.js` (sin DSN no envía; con DSN sin PII ni trazas; scrub de usuario, cookies, cabeceras, query strings y correos).
- Funciones: `_shared/sentry.ts` (`SENTRY_DSN`) usado en `_shared/credits.ts` (errores 5xx), `mp-webhook`, `paypal-webhook` y la alerta de suscripción duplicada. Tests en `sentry.test.ts`.

## Comandos para activarlo
```powershell
# Sitio (Vercel): agregar VITE_SENTRY_DSN en Settings > Environment Variables y redeployar
npx supabase secrets set SENTRY_DSN=https://<clave>@<org>.ingest.sentry.io/<proyecto> --project-ref iilapyilhqqlckwswrii
```
Antes de publicar el texto de privacidad, revisá `docs/propuesta-privacidad-sentry.md` (región y retención reales).
