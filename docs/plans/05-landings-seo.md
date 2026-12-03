# Plan 05: landings SEO para los 7 tipos de QR nuevos

## Páginas
Salen del generador existente (`scripts/seo/`), sin editar HTML de `public/` a mano. Los textos viven en `scripts/seo/paginas-nuevas.mjs`.

| id | `?tipo=` | es | en |
|---|---|---|---|
| texto | text | `/crear-qr-texto/` | `/en/create-text-qr/` |
| correo | email | `/crear-qr-correo/` | `/en/create-email-qr/` |
| sms | sms | `/crear-qr-sms/` | `/en/create-sms-qr/` |
| evento | event | `/crear-qr-evento/` | `/en/create-event-qr/` |
| ubicacion | location | `/crear-qr-ubicacion/` | `/en/create-location-qr/` |
| telegram | telegram | `/crear-qr-telegram/` | `/en/create-telegram-qr/` |
| x | x | `/crear-qr-x/` | `/en/create-x-qr/` |

Cada una trae title, description, H1, intro, pasos, 3 preguntas (con JSON-LD FAQPage), canonical, hreflang es-AR/en/x-default y 3 enlaces internos. Además se reenlazaron landings existentes (contacto, enlace, redes, Google Maps, menú) hacia las nuevas.

## Cambios de código
- `src/lib/landingTypes.js`: lista única de tipos aceptados por `?tipo=`; `App.jsx` la usa. `TIPOS_VALIDOS` del generador debe coincidir (test).
- Tests: unicidad de title/description/H1/intro/preguntas, largos, URLs, enlaces entrantes, sitemap, y dos E2E nuevos.

## Riesgos
- Contenido parecido entre páginas: los tests exigen textos únicos, pero la redacción debe seguir siendo propia al sumar más.
- Un `?tipo=` desconocido cae a `url`: por eso la lista compartida está testeada.
- `lastmod` del sitemap sale de git: tras commitear, `npm run seo:generar` puede cambiarlo; revisar que no quede desfasado.
- Los textos de la landing de ubicación aclaran la diferencia con la de Google Maps para evitar canibalización de palabras clave.
