FASTQR — INTEGRACIÓN INICIAL DEL ACORTADOR

ARCHIVOS INCLUIDOS
- src/components/ShortenerPage.jsx: interfaz y gestión de enlaces.
- src/styles/shortener.css: estilos de la nueva sección.
- src/App.jsx: navegación e integración con el generador QR.
- supabase/migrations/202611180001_create_short_links.sql: tabla, RLS y función de resolución.
- api/redirect.js: redirección pública server-side.
- vercel.json: ruta /s/:slug.

PASOS ANTES DE PUBLICAR
1. Hacé una copia de seguridad de tu proyecto actual.
2. Reemplazá src/App.jsx por el incluido y copiá las demás carpetas/archivos respetando las rutas.
3. En Supabase > SQL Editor, ejecutá TODO el archivo supabase/migrations/202611180001_create_short_links.sql.
4. En Vercel > Project > Settings > Environment Variables, agregá: SUPABASE_URL y SUPABASE_ANON_KEY. Usá los valores de Project Settings > API de Supabase. La clave anon/publishable es pública por diseño; NUNCA uses service_role/secret key.
5. Redeploy del proyecto en Vercel.
6. En local, ejecutá npm install y npm run build. Para probar /s/:slug localmente hace falta Vercel CLI (vercel dev), ya que Vite solo no ejecuta api/redirect.js.

IMPORTANTE
- No subir .env.local, service_role, tokens privados ni credenciales.
- Esta primera versión no aplica todavía cupos por plan, vencimientos ni límites antiabuso; no anunciarla comercialmente hasta agregar rate limiting/moderación y validar el comportamiento en producción.
- Los usuarios autenticados solo pueden consultar y borrar sus propios enlaces mediante RLS. La resolución pública se hace mediante una función SQL acotada, sin conceder lectura pública directa de la tabla.
