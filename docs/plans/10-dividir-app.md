# Tarea 10: dividir `src/App.jsx`

Objetivo: sacar de `App.jsx` el JSX de las páginas y diálogos grandes, sin cambios de comportamiento ni de textos.
Antes: 4172 líneas. Después: ~2780.

## Criterio

Cada pieza se extrae a `src/components/` y recibe por props el estado y los handlers que usa (patrón de `HistoryPage` y
`BillingPage`). El estado, los efectos y los handlers se quedan en `App.jsx`: moverlos exigiría hooks propios y es un
cambio de otra naturaleza (ver «Lo que queda»). Las piezas de uso ocasional van con `React.lazy` + `Suspense`; las que
se ven siempre (generador, footer, diálogos de acceso) van en el bundle inicial.

Cada extracción se hizo con un script que calcula las props (identificadores usados que viven en el ámbito de `App`) y
los imports; después se verificó con `no-undef`/`no-unused-vars` sobre el archivo nuevo.

## Orden (riesgo creciente) y estado

| # | Pieza | Props | Carga | Estado |
|---|-------|-------|-------|--------|
| 1 | `AccountPage` (mi cuenta, seguridad, configuración) | 42 | lazy | hecho |
| 2 | `SiteFooter` | 3 (`authUser`, `navigateToPage`, `openAuthModal`) | inicial | hecho |
| 3 | `AuthDialogs` (modal de acceso + confirmar cierre de sesión) | 24 | inicial | hecho |
| 4 | `HomePage` (generador + secciones SEO de la portada) | ~130 | inicial | hecho |
| 4b | `editor/StyleControls.jsx` (`StyleSelector`, `ColorEditor`) y `editor/styleOptions.js` (`dotStyles`, …) | — | — | hecho |

Orden de ejecución real: 1, 2+3, 4. Tras cada paso: `npm run lint:tests`, `npx vitest run`, build con variables falsas;
Playwright completo tras la 3 y al final. Un error detectado por Playwright: al limpiar las props de `HomePage` se quitó
por error `isPremiumActive` también de `AccountPage` (los planes aparecían como gratuitos); corregido antes del commit.

## Mapa final

- `App.jsx`: estado, efectos, handlers, cabecera/navegación y las páginas ya extraídas (`HistoryPage`, `BillingPage`, …).
- `components/HomePage.jsx`: columna del editor y vista previa del generador (props = estado de diseño del QR).
- `components/AccountPage.jsx`, `AuthDialogs.jsx`, `SiteFooter.jsx`.
- `components/editor/StyleControls.jsx`, `styleOptions.js`.

## Lo que queda en `App.jsx` (y por qué)

- Cabecera y menú de cuenta (~200 líneas de JSX acoplado a ~25 estados): candidata a `SiteHeader`.
- Envoltorios de `credits`, `credits-admin`, `dynamic-qr` y `shortener`: son pocas líneas y comparten `setQrType`/`setContent`.
- ~2000 líneas de estado y handlers. El siguiente paso real sería agruparlos en hooks (`useAuth`, `useQrDesign`,
  `useHistory`, `useProfile`); `HomePage` deja de recibir 130 props si recibe un objeto de diseño.
