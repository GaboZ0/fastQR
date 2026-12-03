# Integración recomendada para SIPROCEF

Guía para generar los QR de los analíticos de cada remesa con la API de fastqr ([README](README.md)). Está pensada para que **fastqr nunca sea un punto de falla**: si la API no responde, el sistema sigue con su generador interno.

## Mecánica recomendada

1. **Agrupar en pedidos de hasta 50.** Reuní los analíticos de la remesa y mandá `POST /qr/lote` con hasta 50 ítems (`id` = identificador del analítico, único dentro del lote); **si algún ítem es PNG, el tope es 20**. Un lote cuenta como un solo pedido para los límites.
2. **Cuándo enviar.** El lote sale cuando ocurre lo primero de estas tres cosas:
   - se llenó (50 ítems, o 20 si lleva PNG);
   - terminó la remesa (se envía lo que haya, aunque sean menos de 50);
   - pasaron **2 minutos como máximo** desde que entró el primer ítem del lote.

   Cualquier ventana de espera adicional es decisión del Ministerio; la API no la impone.
3. **Ante cualquier falla, usar el generador interno al instante.** Si recibís 429, un error 4xx/5xx o pasan **5 segundos sin respuesta**, generá esos QR con el generador interno de inmediato, sin cola ni demora artificial. No reintentes en bucle: la API no es un requisito para emitir un analítico.
4. **Guardar la imagen junto al analítico.** fastqr no guarda las imágenes ni las URL, y el servicio no tiene SLA: la copia que tenga el Ministerio es la que vale. No dependas de volver a pedirla.
5. **SVG recomendado para lotes.** Es el formato más liviano (menos tiempo de CPU y menos tráfico). Usá PNG o PDF solo si la impresión lo exige (los lotes con PNG admiten hasta 20 ítems).
6. **Margen.** Con `margen_modulos: 0` (el valor por defecto) la plantilla de impresión debe dejar **4 módulos de zona silenciosa** alrededor del QR; si no, pedí `margen_modulos: 4`.
7. **Mismo resultado siempre.** La salida es determinística (mismo pedido, mismos bytes), así que regenerar un QR da una imagen idéntica.

Esquema de decisión por lote:

```
enviar lote (timeout 5 s)
  200                      -> guardar cada imagen junto a su analítico
  422 LOTE_EXCEDE_LIMITE   -> achicar el lote; mientras tanto, generador interno
  503 (con Retry-After: 5) -> el lote superó 1500 ms de CPU; generador interno, y reenviar en lotes más chicos o en SVG
  429 / 5xx / 5 s sin respuesta / cualquier otro error -> generador interno, ya
```

Si un lote falla por un ítem inválido (400 con `indice`), corregí o sacá ese ítem y reenviá; los demás pueden usar el generador interno mientras tanto.

**Qué cuenta contra el cupo.** Un pedido autenticado que pasa la validación barata consume cupo aunque después falle (por ejemplo `CONTENIDO_DEMASIADO_LARGO`, que se detecta al generar, o el 503 por presupuesto de CPU). Por eso conviene validar del lado del Ministerio que la URL sea `http(s)` de hasta 2048 caracteres y que entre en el QR (probá con una corrección menor, por ejemplo `L` o `M`, para URL largas) antes de enviar, y no reintentar en bucle un lote que ya falló.

## Rotación de claves

Se hace con **dos claves conviviendo**, sin cortes:

1. fastqr emite una clave nueva y la entrega por el canal seguro acordado ([A COMPLETAR: canal seguro y responsable del Ministerio]).
2. El Ministerio la configura como secreto del servidor y confirma que ya la usa. Mientras tanto ambas funcionan.
3. fastqr revoca la clave vieja; los pedidos con esa clave pasan a dar 401.

Plazo de rotación periódica: [A COMPLETAR: plazo a acordar]. Si sospechás que una clave se filtró, avisá de inmediato para que se revoque.

## Seguridad

- Guardá la clave como secreto del servidor (variable de entorno o gestor de secretos). Nunca en el código, en el repositorio ni en un navegador.
- **No loguees la clave** ni la cabecera `Authorization` (revisá también proxies, APM y herramientas de trazas). Tampoco la pases por query string.
- Llamá a la API solo desde el servidor del Ministerio.
- Citá el `X-Request-Id` de la respuesta en cualquier consulta de soporte.

## Monitoreo

`GET https://www.fastqr.com.ar/api/v1/estado` no requiere clave ni consume cupo; podés consultarlo desde tu monitoreo (el resultado se cachea 15 segundos en el servidor, no lo consultes más seguido). Si no da `200`, usá el generador interno. El documento `GET /api/v1/openapi.json` es cacheable una hora (`Cache-Control: public, max-age=3600`): descargalo una vez y reusalo.
