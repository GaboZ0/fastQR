# 06 - Plantillas por rubro

Objetivo: sumar al selector de plantillas tres plantillas por rubro (menú de restaurante, tarjeta de contacto, Wi-Fi para locales).

- Datos en `src/components/editor/rubroTemplates.js`: mismo formato que los presets (colores y estilos) más `suggestedType` (`url`, `vcard`, `wifi`) y `rubro` (es/en). Contraste mínimo 7:1, código oscuro sobre fondo claro.
- `shouldSuggestType`: cambia el tipo de QR solo si el formulario está vacío; nunca pisa lo escrito.
- Sin logos de marca: las plantillas no traen logo, así que `brandLogoAllowed` sigue siendo la única puerta.
- Vista previa: no hay miniaturas `.webp` para estas; `RubroArt` dibuja un SVG inline con los colores de la plantilla.
- Tests: Vitest sobre los datos (`rubroTemplates.test.js`) y E2E `e2e/plantillas-rubro.spec.js`.
- Sin cambios en `supabase/`.
