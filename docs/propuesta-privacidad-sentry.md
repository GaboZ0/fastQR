# Propuesta de texto para la Política de privacidad: monitoreo de errores (Sentry)

> **Es una propuesta.** No se modificó la política publicada (`src/components/LegalPages.jsx`).
> Es un texto legal: conviene que lo revises (y, si podés, que lo vea un profesional) antes de publicarlo.
> Se agregaría como una subsección nueva dentro del apartado que hoy describe qué datos se recopilan, o como una sección propia.

## Qué hace el monitoreo (para decidir el texto)

- Solo se activa si está configurada la variable `VITE_SENTRY_DSN` (sitio) o `SENTRY_DSN` (funciones del servidor). Sin ellas no se carga ni se envía nada.
- Ante un error inesperado envía a Sentry: el tipo y mensaje del error, la traza técnica, la dirección de la página **sin parámetros de consulta**, el navegador y sistema operativo, y la fecha y hora.
- **No** envía: identificador de usuario, correo, dirección IP, cookies, cabeceras, parámetros de la URL, contenido de los QR ni datos de pago. Los correos que aparezcan dentro de un mensaje de error se reemplazan por `[correo]` antes de enviarse. No se graban sesiones ni se miden trazas de rendimiento.
- Proveedor: Sentry (Functional Software, Inc.), con servidores fuera de la Argentina (por defecto en Estados Unidos).

## Texto propuesto (español)

**Monitoreo de errores técnicos**

Para detectar y corregir fallas del servicio usamos Sentry, un proveedor de monitoreo de errores. Cuando ocurre un error inesperado, enviamos a Sentry información técnica del error: su descripción, la dirección de la página en la que ocurrió (sin los parámetros que pudiera tener), el tipo de navegador y de sistema operativo, y la fecha y hora.

No enviamos a Sentry tu identificador de usuario, tu correo electrónico, tu dirección IP, cookies, el contenido de los códigos QR que creás ni datos de pago. No grabamos tu actividad en el sitio.

La finalidad es mantener el servicio estable y seguro, y la base es nuestro interés legítimo en que fastqr funcione correctamente. Sentry puede procesar estos datos en servidores ubicados fuera de la Argentina. Los datos técnicos se conservan por el período que define el plan contratado con Sentry (en el plan gratuito, hasta 30 días) y luego se eliminan.

## Proposed text (English)

**Technical error monitoring**

To detect and fix failures in the service we use Sentry, an error-monitoring provider. When an unexpected error occurs, we send Sentry technical information about it: a description of the error, the address of the page where it happened (without any query parameters), the browser and operating-system type, and the date and time.

We do not send Sentry your user ID, your email address, your IP address, cookies, the content of the QR codes you create or any payment data. We do not record your activity on the site.

The purpose is to keep the service stable and secure, and our legal basis is our legitimate interest in making fastqr work properly. Sentry may process this data on servers located outside Argentina. Technical data is kept for the period set by our Sentry plan (up to 30 days on the free plan) and then deleted.

## Antes de publicarlo, verificá

1. Que la región del proyecto en Sentry (Estados Unidos o Unión Europea) coincida con lo que dice el texto.
2. El plazo de retención real de tu plan de Sentry.
3. Que el resto de la política siga siendo coherente (por ejemplo, la lista de proveedores y las transferencias internacionales).
4. Actualizar la fecha de «última actualización» de la política.
