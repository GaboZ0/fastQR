# Condiciones de uso de la API de QR estáticos de fastqr

> **BORRADOR PARA REVISIÓN LEGAL.** Este texto no está aprobado ni tiene validez hasta que el dueño de fastqr y un asesor legal lo revisen y la organización usuaria lo acepte. Lo marcado `[A COMPLETAR]` falta.

**Versión: 2026-12-borrador**

**Prestador:** [A COMPLETAR: razón social, CUIT y domicilio de fastqr]. **Contacto:** [A COMPLETAR: correo].
**Organización usuaria:** [A COMPLETAR: nombre del organismo]. **Responsable que acepta y firma:** [A COMPLETAR: nombre y cargo].

## 1. Objeto
fastqr pone a disposición de la organización usuaria una API para generar códigos QR estáticos (ver [README](README.md)). El acceso es cerrado y se otorga por aprobación expresa de fastqr.

## 2. Gratuidad
El uso dentro de los límites acordados (por defecto 60 pedidos por minuto, 9.000 por día y 300.000 por mes) es gratuito. Un cambio de condiciones económicas requiere aviso previo y aceptación.

## 3. Sin garantía de disponibilidad (sin SLA)
El servicio se presta «tal cual está», sin acuerdo de nivel de servicio, sin garantía de disponibilidad ni de tiempos de respuesta. La organización usuaria debe contar con un mecanismo alternativo de generación y conservar los QR que emita.

## 4. Baja del servicio y cambios
fastqr puede modificar o dar de baja la API con un aviso previo de [A COMPLETAR: plazo, por ejemplo 60 días] al contacto indicado. Los cambios incompatibles se publican en una versión nueva de la API.

## 5. Datos: qué se guarda y qué no
- **No se guardan ni se registran** las URL enviadas ni las imágenes generadas. La dirección IP de origen no se usa para ningún fin más que informativo.
- Se guardan únicamente **contadores de uso** (cantidad de pedidos y de QR por día, formato y resultado) para aplicar límites, detectar abusos e informar el uso.
- Los datos de la solicitud de acceso (nombre, correo, teléfono del contacto) se usan solo para gestionar el acceso y no se comparten con terceros. Si la solicitud es rechazada, se anonimizan a los 12 meses.
- Los QR contienen directamente la URL: no hay redirección, seguimiento ni caducidad. Lo que ocurra en esa URL es responsabilidad de la organización usuaria.

## 6. Tratamiento de datos personales (Ley 25.326)
Si las URL o su contenido incluyen datos personales, la organización usuaria es la **responsable** del tratamiento y fastqr actúa como **encargado de tratamiento**: procesa los datos solo para generar la imagen en el momento del pedido, no los conserva, no los usa para otro fin ni los cede. fastqr aplica medidas de seguridad razonables (transporte cifrado, autenticación por clave, sin persistencia del contenido). [A COMPLETAR: revisión legal de las cláusulas de encargado de tratamiento y de si corresponde un convenio específico].

## 7. Obligaciones de la organización usuaria
- Mantener la clave como secreto del servidor, no compartirla ni exponerla (navegador, repositorios, logs).
- Avisar de inmediato ante una sospecha de filtración para revocarla.
- Usar la API solo para generar QR estáticos propios o de su competencia, sin superar los límites ni eludirlos.
- No usarla para contenido ilícito, engañoso o malicioso (por ejemplo, suplantación o enlaces a malware).

## 8. Suspensión por abuso
fastqr puede suspender o revocar el acceso, con o sin aviso previo, ante uso abusivo, superación sistemática de los límites, riesgo de seguridad, filtración de la clave o incumplimiento de estas condiciones. Siempre que sea posible se avisará al contacto y se informará el motivo.

## 9. Responsabilidad
En la medida permitida por la ley, fastqr no responde por daños indirectos ni por la imposibilidad de usar el servicio. [A COMPLETAR: revisión legal de la limitación de responsabilidad y de la jurisdicción competente].

## 10. Aceptación
La aceptación de la versión **2026-12-borrador** (o de la versión final que la reemplace) queda registrada al aprobar la solicitud de acceso. Fecha y firma: [A COMPLETAR].
