# FastQR - Corrección de autenticación del checkout

## Qué corrige
El frontend obtiene la sesión vigente de Supabase antes de invocar `mp-create-payment` o `mp-create-subscription` y envía explícitamente `Authorization: Bearer <access_token>`.

Esto corrige el error `UNAUTHORIZED_NO_AUTH_HEADER` cuando el cliente no adjuntaba el JWT a la solicitud de la Edge Function.

## Instalación
1. Conservá una copia de tu proyecto actual.
2. Reemplazá `src/App.jsx` por el archivo incluido en este paquete.
3. No reemplaces ni publiques archivos `.env`, `.env.local` ni secretos.
4. Ejecutá `npm run build` para comprobar que compila.
5. Publicá el frontend por el mecanismo habitual (por ejemplo, commit/push a GitHub si Vercel está conectado).

## Importante
- No hace falta volver a desplegar las Edge Functions para este cambio.
- No modifica la base de datos, las funciones SQL, los secretos ni el cron.
- Si no existe una sesión válida, el frontend pide volver a iniciar sesión y no intenta crear el pago.
- No registra ni muestra el JWT en consola.
