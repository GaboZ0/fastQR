# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

FastQR (fastqr.com.ar) — generador de códigos QR. La generación de QR estáticos y el editor de diseño son gratis para todos; los QR dinámicos y los enlaces cortos son funciones de cuenta, limitadas por cupos del plan, créditos y topes diarios, y se pagan con PayPal y Mercado Pago. La interfaz, los comentarios, la documentación y los mensajes de commit están en español rioplatense; mantené esa convención.

## Comandos

```bash
npm install
npm run dev      # servidor de desarrollo de Vite (http://localhost:5173)
npm run build    # compilación de producción
npm run lint     # ESLint (configuración plana, eslint.config.js)
npm run preview
npm test                                   # Vitest (unitarios, jsdom)
npx vitest run src/i18n.test.js            # un solo archivo de tests
npx vitest run -t "PayPal: crea la orden"  # un solo test por nombre
npm run test:coverage                      # con cobertura (mínimo 80 % en los archivos medidos)
npm run test:e2e                           # Playwright (Chromium); levanta Vite solo en :4173
npx playwright test e2e/billing.spec.js    # un solo spec E2E
npm run lint:tests                         # lint de tests y configuración (lo que exige el CI)
npx supabase functions deploy NOMBRE --project-ref iilapyilhqqlckwswrii
npm run seo:generar                        # regenera las landings, public/404.html y public/sitemap.xml
npm run seo:avisar                         # avisa a Bing (IndexNow) las páginas del sitemap; correrlo después de publicar
```

**SEO.** Las doce landings `crear-qr-*` / `en/create-*-qr` (WhatsApp, enlace, Wi-Fi, Instagram, PDF, contacto, YouTube, Facebook, TikTok, LinkedIn, Google Maps y menú) salen de `scripts/seo/paginas.mjs` (+ `paginas-base.mjs`) y `plantilla.mjs`; no se editan a mano. Comparten el diseño de la portada: `plantilla.mjs` copia los tokens de `src/styles/refresh.css` (paleta, claro/oscuro según `fastqr-theme`), así que si cambia la paleta de la app hay que actualizarlos ahí y correr `npm run seo:generar`. `public/sitemap.xml` se genera leyendo el `canonical` y los `hreflang` de cada `index.html` de `public/`, con `lastmod` tomado de git: después de sumar o cambiar una landing corré `npm run seo:generar` y commiteá el resultado (un test falla si quedan desfasados). El CTA de cada landing usa `?tipo=`, que `App.jsx` solo acepta para `url`, `whatsapp`, `wifi`, `instagram`, `pdf` y `vcard`.

**Tests.** Los unitarios viven junto al módulo (`*.test.js[x]`) y los E2E en `e2e/`. Ni unos ni otros tocan servicios reales: Vitest mockea `src/lib/supabase`, y los E2E usan `e2e/fixtures.js`, que bloquea automáticamente todo pedido fuera de localhost (Supabase, PayPal, Mercado Pago). Para ejercitar un flujo de pago, mockeá `supabase.functions.invoke` en vez de llamar a las funciones. `PLAN_LIMITS` y los precios de los cupos extra están fijados en tests a propósito: si cambian, hay que actualizar también la base de datos o las edge functions.

**Lint.** `npm run lint` completo tiene errores anteriores a los tests (se limpian en la Fase 2), así que el CI solo bloquea con `lint:tests`. `eslint.config.js` está protegido por un hook: corregí el código, no la configuración.

El CI (`.github/workflows/ci.yml`) corre lint de tests, build, Vitest con cobertura y Playwright en cada push y PR. No frena el despliegue de Vercel salvo que se exija el check «Build y tests» en la protección de la rama `master`.

Para desarrollo local hace falta `.env.local` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (solo claves públicas). Las claves `service_role` y los tokens de PayPal/Mercado Pago viven únicamente como secretos de las Edge Functions: nunca en el frontend ni en el repositorio.

Vercel despliega automáticamente cada push a `master`.

## Arquitectura

**Frontend (React 19 + Vite, JSX sin TypeScript, sin router, sin librería de estado).**
- `src/App.jsx` (~2800 líneas) concentra el estado y los handlers (generador, autenticación, cuenta, historial, pagos) y arma el layout; el JSX de las páginas ya está afuera: `HomePage` (generador, en el bundle inicial), `AccountPage` (perfil, seguridad y configuración, lazy), `AuthDialogs` (modal de acceso y confirmación de cierre de sesión) y `SiteFooter`. Los controles de estilo del editor están en `src/components/editor/StyleControls.jsx` y `styleOptions.js`. Mapa y criterio de la división en `docs/plans/10-dividir-app.md`. La navegación es un estado `activePage` sincronizado con la dirección: las rutas, títulos y descripciones están en `src/lib/routes.js` (`/precios`, `/acortador`, `/en/`…). Para sumar una página, agregala ahí: el build genera su `index.html` (`scripts/seo/rutas-build.mjs`) y `npm run seo:generar` la suma al sitemap. Los regresos de pago (`/pagos/…`) no cambian de dirección hasta que `finishPayment` termina. Las páginas más grandes viven en `src/components/*Page.jsx` (`HistoryPage`, `AdminPage`, `LegalPages`, `BillingPage`, `ShortenerPage`, `DynamicQrPage`, etc.) y reciben por props el estado que necesitan desde `App.jsx`; para sumar una, copiá ese patrón.
- Esas páginas se cargan bajo demanda con `React.lazy` + `<Suspense fallback={<PageLoading />}>`; el generador (`home`) y el resto de `App.jsx` van en el bundle inicial. Una página nueva y pesada debería sumarse igual.
- **Medir el bundle:** `npm run build` sin `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` da cifras falsas: `src/lib/supabase.js` lanza al importarse y el build descarta toda la app como código muerto. Para medir, definí esas dos variables (valores falsos alcanzan) antes de correr `vite build`.
- El editor de QR usa `qr-code-styling`; la lógica de diseño está en `src/components/editor/` (`qrDesign.js`, `useDesignHistory.js` para deshacer/rehacer, `EditorTools.jsx`). `generatorUnlocked = true` en `App.jsx` mantiene gratis todas las funciones del generador: Premium y créditos aplican solo a QR dinámicos y enlaces cortos.
- i18n (`src/i18n.js`): el español es el idioma fuente. Los textos de la interfaz se escriben en español y se envuelven en `tr("…")` (→ `translateText`), que busca la versión en inglés en `phraseTranslations`; también existe `translate(language, key)` con claves en `messages`. Al agregar texto nuevo, sumá la frase en inglés a `phraseTranslations`. Parte del código más nuevo usa la forma de dos argumentos `tr("es", "en")` (por ejemplo `src/lib/planUsage.js`).
- `src/lib/supabase.js` es el único cliente de Supabase. `src/lib/planUsage.js` replica los límites de los planes y emite el evento de ventana `fastqr:usage-changed` para refrescar el uso en la interfaz después de cada creación.
- Estilos: `global.css` (base), `refresh.css` (capa visual 2026: tokens, animaciones), `workspace.css` (editor por pestañas, vista previa, cartel y contenido de la portada), `shortener.css`. La tipografía Inter se sirve desde `public/fonts/`.
- El idioma por defecto es el español; `/en/` es la portada en inglés. No se usa el idioma del navegador, para que los buscadores indexen `/` en español.

**Ojo con los nombres de los planes:** el tier `premium` de la base se muestra como "fastqr Pro" y el tier `pro` como "fastqr Premium" (ver `planName` en `src/lib/planUsage.js`). `PLAN_LIMITS` en ese archivo tiene que coincidir con `public.plan_limits` en la base de datos.

**Backend (Supabase).**
- Las reglas de negocio se aplican en Postgres: funciones SQL como `plan_limits`, `daily_creation_limit`, `create_dynamic_qr_with_credit`, `create_short_link_with_credit`, `get_my_plan_usage` y las funciones de acreditación de PayPal. Las validaciones del frontend son solo visuales; la base y las Edge Functions son las que deciden.
- Todas las tablas tienen RLS. Las tablas de pagos, del libro de créditos y de auditoría no tienen políticas para clientes: solo las Edge Functions con `service_role` las tocan. El libro de créditos es inmutable.
- Las Edge Functions (Deno, `supabase/functions/`) se llaman desde el cliente con `supabase.functions.invoke(...)`. Helpers compartidos en `_shared/credits.ts`: lista de orígenes CORS permitidos (dominios de producción, localhost:5173, previews de Vercel), respuestas `json`/`preflight`, `getAdminClient()` y `requireActiveUser()` (valida el JWT y rechaza perfiles suspendidos). Los errores se lanzan como códigos (`UNAUTHORIZED`, …) y se convierten en respuestas; el cliente los lee con `functionErrorMessage` y `src/utils/friendlyError.js`.
- Grupos de funciones: `credits-*` (crear/resolver/editar QR dinámicos y enlaces cortos, saldo, cotizaciones, reembolsos, estadísticas), `paypal-*` y `mp-*` (pagos, suscripciones y webhooks), `donation-*`, `admin-users`, `credits-admin`, `claim-promotion`/`get-active-promotion`, `delete-account`, `fastqr-assistant`.
- `supabase/config.toml` registra cada función con el mismo `verify_jwt` que tiene en producción; mantenelo sincronizado al agregar una función.
- Las migraciones de `supabase/migrations/` usan las mismas versiones (timestamps) que producción, así `supabase db push` no las vuelve a aplicar. Las migraciones nuevas llevan un timestamp nuevo; nunca edites una ya aplicada. `supabase/sql/` guarda scripts manuales y migraciones heredadas.

**Redirecciones públicas.** `vercel.json` reescribe `/s/:slug` (enlaces cortos) y `/d/:slug` (QR dinámicos) directo a las Edge Functions `credits-resolve-short-link` / `credits-resolve-dynamic-qr`; `/pagos/*` cae en `index.html` y cualquier otra dirección sin archivo responde 404 con `public/404.html`. `vercel.json` también define los encabezados de seguridad: si cambia un `<script>` en línea hay que actualizar su hash en la CSP (lo controla `scripts/api-config.test.js`), y un servicio externo nuevo se suma a `connect-src`. `api/redirect.js` y `api/dynamic-redirect.js` son funciones de Vercel anteriores que las reescrituras actuales no usan.

## Delegación a agentes (ECC)

Para cada tarea que te pida, antes de empezar decidí qué agentes de ECC corresponden y delegales el trabajo. No lo hagas todo en la conversación principal.

- Tareas nuevas o de varios pasos → primero `planner` (y `architect` si cambia la estructura). Mostrame el plan antes de implementar.
- Implementar código → `tdd-guide` (tests primero).
- Después de cualquier cambio de código → `code-reviewer`.
- Pagos, autenticación, RLS, edge functions o datos de usuarios → además `security-reviewer`.
- Migraciones o consultas SQL → `database-reviewer`.
- Fallas de build o de tipos → `build-error-resolver`.
- Flujos de usuario de punta a punta → `e2e-runner`.
- Limpieza de código muerto → `refactor-cleaner`; documentación → `doc-updater`.

Tareas independientes, delegalas en paralelo. Al terminar, decime qué agentes usaste y qué hizo cada uno.
Excepción: preguntas rápidas o cambios de una línea, resolvelos directo sin delegar.
