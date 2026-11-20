IMPLEMENTACIÓN: QUITAR DÍAS PREMIUM EN FASTQR

Archivos modificados:
- src/App.jsx: agrega el formulario administrativo para quitar días.
- supabase/functions/admin-users/index.ts: valida el permiso CEO, ejecuta la operación y registra auditoría.
- supabase/sql/20261120_remove_premium_days.sql: crea la función SQL segura.

ORDEN DE IMPLEMENTACIÓN
1. En el proyecto Supabase correcto (iilapyilhqqlckwswrii), abrir SQL Editor y ejecutar una sola vez el archivo:
   supabase/sql/20261120_remove_premium_days.sql
2. Desplegar la Edge Function admin-users actualizada:
   npx.cmd supabase functions deploy admin-users --project-ref iilapyilhqqlckwswrii
3. Publicar los cambios del frontend en GitHub (rama master); Vercel debería desplegar automáticamente.

USO
- Disponible únicamente para la cuenta con rol CEO.
- Utiliza el mismo correo que el formulario “Conceder días Premium”.
- Permite quitar entre 1 y 3650 días de Premium vigente.
- Si el vencimiento queda en el pasado, el plan cambia a standard.
- No cancela una suscripción de Mercado Pago ni devuelve dinero. Para detener renovaciones debe usarse la cancelación de suscripción.
- Cada operación queda registrada en admin_audit_logs.

SEGURIDAD
No se agregaron claves, tokens, contraseñas ni secretos al frontend ni al ZIP.
La función SQL solo permite ejecución por service_role y vuelve a validar que el actor sea CEO.
