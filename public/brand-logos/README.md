# Logos oficiales de marcas

Si colocás aquí el logo oficial de una marca, el editor de FastQR lo usa
automáticamente en la pestaña **Logotipos** en lugar del símbolo genérico.
Mientras falte el archivo, se muestra el símbolo genérico (sin la marca real).

El logo oficial se usa **tal cual viene**: no se le aplica el estilo Color / Claro /
Oscuro del símbolo genérico, porque casi todas las marcas prohíben recolorearlo.

Nombres de archivo admitidos (SVG o PNG cuadrado, idealmente 512 × 512 px):

| Archivo | Marca | Dónde descargarlo | Condiciones (resumen, verificalas en la fuente) |
|---|---|---|---|
| `instagram.svg` | Instagram | [Meta · Instagram](https://about.meta.com/brand/resources/instagram) | Hay que aceptar las pautas y términos para descargar. No reformar ni rotar el glifo. |
| `whatsapp.svg` | WhatsApp | [Meta · WhatsApp](https://www.meta.com/brand/resources/whatsapp/whatsapp-brand/) | Aceptar términos. No cambiar colores ni combinarlo con otras marcas. |
| `facebook.svg` | Facebook | [Meta · recursos de marca](https://about.meta.com/brand/resources/) (elegí Facebook) | Aceptar términos para descargar. |
| `youtube.svg` | YouTube | [brand.youtube](https://brand.youtube) | Cada uso debe aprobarse con el formulario de solicitud de marca de YouTube. No recolorear. |
| `tiktok.svg` | TikTok | [TikTok for Developers](https://developers.tiktok.com/doc/getting-started-design-guidelines) | Requiere permiso previo por escrito para usar el logo. |
| `telegram.svg` | Telegram | [telegram.org/tour/screenshots](https://telegram.org/tour/screenshots) | Permite ilustraciones y botones de «compartir en Telegram»; no hay que hablar en nombre de Telegram. |
| `linkedin.svg` | LinkedIn | [brand.linkedin.com](https://brand.linkedin.com/) | El logo «[in]» se descarga bajo el acuerdo de marca de LinkedIn; no se puede modificar su color ni su forma. El logo completo exige licencia. |

Descargá cada logo **solo** de la fuente oficial, aceptá sus términos con tu cuenta
y respetá sus normas de uso (colores, espacio libre y sin modificaciones). Un logo
tomado de otro sitio no está aprobado por la marca. Si una marca no autoriza su uso
dentro de un QR, dejá el archivo sin colocar y se seguirá usando el símbolo genérico.

Los textos de condiciones son un resumen para orientar y pueden haber cambiado.
No son asesoramiento legal.

## Qué hay colocado y cómo se usa (diciembre 2026)

Archivos tomados de los paquetes oficiales de cada marca, sin modificar:

| Archivo | Origen | Notas |
|---|---|---|
| `instagram.svg` | Meta · Instagram Brand Asset Pack 2023, glifo negro | Meta permite cambiar el color a uno sólido y recomienda negro o blanco. El degradado oficial en SVG pesa 10,9 MB (raster incrustado), por eso no se usa. |
| `whatsapp.svg` | Meta · WhatsApp Brand Resource Center, glifo verde digital RGB 2026 | No se puede cambiar su color ni combinarlo con otras marcas. |
| `facebook.png` | Meta · Facebook Brand Asset Pack, logo primario | El pack solo trae PNG para este logo. |
| `youtube.png` | YouTube Brand Resources, icono rojo digital (recortado el margen transparente del PNG; el dibujo no se tocó) | No recolorear, estirar ni rotar. Cada uso puede requerir el formulario de solicitud de marca de YouTube. |
| `linkedin.png` | LinkedIn, «In-Bug» (incluye el ®) | Solo el «In-Bug»; el logo completo exige licencia y no está colocado. |
| `telegram.svg` | Telegram, logo vigente (`Logo.svg`) | No se usó `Logo_old`. |

**TikTok no tiene archivo:** exige permiso previo por escrito. Mientras no lo haya, se usa el símbolo genérico.

Reglas que aplica el editor (`src/components/editor/brandLogos.js`):

- El logo se usa tal cual: se desactivan las opciones de fondo blanco y de quitar blanco, y solo se puede cambiar su tamaño (15–30 %).
- Solo se habilita si el QR apunta a esa plataforma (tipo Instagram o WhatsApp, o un enlace a su dominio). Si el destino cambia, el logo se quita. Las marcas permiten su logo para promocionar la propia presencia en la plataforma y prohíben sugerir afiliación o respaldo.
- Los packs descargados de Threads y «Meta Company Lockup» no se usan: no hay una pestaña de Threads y el lockup de Meta no puede acompañar a un QR de otra marca.
