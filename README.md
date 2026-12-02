# FastQR

Generador de códigos QR en [fastqr.com.ar](https://www.fastqr.com.ar): crea, personaliza y descarga QR estáticos gratis, y ofrece QR dinámicos, enlaces cortos, créditos, Premium y donaciones.

## Funcionalidades

- **QR estáticos gratis** para enlaces, WhatsApp, Wi-Fi, Instagram, PDF y contactos (vCard).
- **Editor de diseño (FastQR Studio)**
  - **Todo el generador principal es gratis**: 12 plantillas, formas, colores sólidos y degradados, logos, 2048 px y fondo transparente.
  - El interruptor `generatorUnlocked` en `App.jsx` mantiene estas funciones abiertas para todos.
  - Deshacer y rehacer (`Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z`).
  - «Sorprendeme» (diseño aleatorio con buen contraste), invertir colores y paleta de colores sugeridos.
  - «Mis estilos»: guarda hasta 8 diseños en el navegador para reutilizarlos.
  - Indicador de legibilidad: contraste, QR invertido, tamaño del logo y nivel de corrección.
  - Logos en el centro: símbolos listos (color, claro u oscuro) o imagen propia.
  - Exportación en PNG, SVG, PDF y WEBP; copiar al portapapeles y compartir desde el móvil.
- **QR dinámicos** con destino editable y estadísticas de escaneo.
- **Acortador de enlaces**.
- **Créditos, Premium y donaciones** con PayPal y Mercado Pago (Edge Functions de Supabase). Premium y créditos aplican a QR dinámicos y enlaces cortos, no al generador principal.
- Cuentas, historial de los últimos 10 QR, panel de administración y modo claro/oscuro.

## Estructura

```
src/
  App.jsx                    Aplicación principal
  components/                Páginas y bloques (billing, créditos, QR dinámicos, etc.)
  components/editor/         Herramientas del editor (historial, legibilidad, estilos)
  styles/global.css          Estilos base
  styles/refresh.css         Capa visual 2026 (tokens, animaciones, componentes nuevos)
public/
  brand-logos/               Logos oficiales opcionales para la galería (ver README interno)
api/                         Funciones de Vercel para redirecciones
supabase/
  migrations/                Migraciones, sincronizadas con la base de producción
  functions/                 Edge Functions (pagos, créditos, administración, asistente)
  sql/                       Scripts manuales y migraciones heredadas
docs/                        Notas internas de implementación
```

## Configuración local

Creá `.env.local` en la raíz con las variables **públicas** de Supabase:

```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICABLE
```

Nunca agregues claves `service_role`, `sb_secret_`, tokens de PayPal o Mercado Pago ni otras credenciales al frontend o al repositorio: van como secretos de las Edge Functions.

```bash
npm install
npm run dev      # desarrollo
npm run build    # compilación de producción
npm run lint     # revisión de código
npm test         # tests unitarios (Vitest)
npm run test:e2e # tests de extremo a extremo (Playwright; la primera vez: npx playwright install chromium)
```

## Supabase

- Las migraciones de `supabase/migrations/` usan las mismas versiones que la base de producción, así que `supabase db push` no intenta reaplicarlas.
- Todas las tablas tienen RLS. Las tablas de pagos y auditoría no tienen políticas para clientes: solo las Edge Functions (con `service_role`) pueden leerlas o escribirlas.
- `supabase/config.toml` registra cada Edge Function con el mismo `verify_jwt` que tiene en producción.

Despliegue de una función:

```bash
npx supabase functions deploy NOMBRE --project-ref iilapyilhqqlckwswrii
```

## Despliegue

Vercel compila y publica automáticamente cada push a `master`.
