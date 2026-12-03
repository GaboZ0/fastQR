import { Mail } from "lucide-react";
import { translateText } from "../i18n";

// Páginas legales y de contacto. El texto se movió desde App.jsx sin cambios.
export function PrivacyPage({ language }) {
  const tr = (value) => translateText(language, value);
  return (
      <article className="legal-document">
        <span className="eyebrow">{tr("INFORMACIÓN LEGAL")}</span><h1>{tr("Política de privacidad")}</h1>
        <p className="legal-updated">{tr("Última actualización: 3 de diciembre de 2026")}</p>
        <p>{tr("En fastqr nos importa la privacidad de quienes utilizan el servicio. Esta política explica qué información puede tratarse cuando visitás el sitio, creás una cuenta o te comunicás con nosotros.")}</p>
        <h2>{tr("1. Responsable y contacto")}</h2><p>{tr("fastqr es un proyecto radicado en Argentina. Para consultas sobre privacidad y datos personales, escribinos a")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
        <h2>{tr("2. Información que podemos tratar")}</h2>
        <ul><li><strong>{tr("Datos de cuenta:")}</strong> {tr("correo electrónico, nombre y datos técnicos necesarios para autenticarte y mantener tu perfil.")}</li><li><strong>{tr("Contenido para generar QR:")}</strong> {tr("el contenido se procesa en tu navegador. Si utilizás el historial, los datos del QR y su configuración se guardan en Supabase cuando iniciás sesión, o en el almacenamiento local de tu navegador si no tenés una cuenta.")}</li><li><strong>{tr("Mensajes de contacto:")}</strong> {tr("nombre, correo, asunto y contenido que incluyas al comunicarte con nosotros.")}</li><li><strong>{tr("Analíticas de QR dinámicos:")}</strong> {(language === "en" ? "When a dynamic QR code is scanned, we record the date and time, an estimated device category, browser and operating system, the country code when provided by the infrastructure, the referring domain (without path or parameters), and whether the user agent appears to be a bot. We do not store the IP address or the full referrer URL. This data is used to show analytics to the QR code owner." : "cuando se escanea un QR dinámico, registramos la fecha y hora, una categoría estimada de dispositivo, navegador y sistema operativo, el código de país cuando lo proporciona la infraestructura, el dominio de referencia (sin ruta ni parámetros) y si el agente parece ser un bot. No almacenamos la dirección IP ni la URL completa de referencia. Estos datos se utilizan para mostrar estadísticas al propietario del QR.")}</li>
        <li><strong>{tr("Datos técnicos:")}</strong> {tr("los proveedores de alojamiento, autenticación e infraestructura pueden procesar información técnica necesaria para operar y proteger el servicio.")}</li></ul>
        <h2>{tr("3. Finalidades")}</h2><p>{tr("La información se utiliza para proporcionar y mantener fastqr, gestionar el acceso a las cuentas, responder consultas, proteger el servicio y cumplir obligaciones legales. No utilizamos el contenido de tus códigos QR para crear perfiles publicitarios.")}</p>
        <h2>{tr("4. Almacenamiento y proveedores")}</h2><p>{tr("La autenticación, los perfiles y el historial de QR de usuarios registrados se gestionan mediante Supabase. Los QR de visitantes se conservan en el almacenamiento local del navegador y no se sincronizan entre dispositivos. Los datos de cuenta se almacenan en la infraestructura asociada a ese servicio. Los proveedores tecnológicos pueden tratar datos en servidores ubicados en otros países, de acuerdo con sus condiciones y la normativa aplicable.")}</p>
        <p>{tr("Para detectar y corregir fallas usamos Sentry, un proveedor de monitoreo de errores. Cuando ocurre un error inesperado, enviamos información técnica del error: su descripción, la dirección de la página en la que ocurrió (sin los parámetros que pudiera tener), el tipo de navegador y de sistema operativo, y la fecha y hora. No enviamos tu identificador de usuario, tu correo electrónico, tu dirección IP, cookies, el contenido de los códigos QR que creás ni datos de pago, y no grabamos tu actividad en el sitio. La finalidad es mantener el servicio estable y seguro, y la base es nuestro interés legítimo en que fastqr funcione correctamente. Sentry procesa estos datos en servidores de Estados Unidos y los conserva hasta 30 días.")}</p>
        <h2>{tr("5. Conservación y seguridad")}</h2><p>{tr("Conservamos la información durante el tiempo necesario para las finalidades indicadas, atender obligaciones legales y resolver posibles controversias. Aplicamos medidas técnicas y organizativas razonables, aunque ningún sistema puede garantizar seguridad absoluta.")}</p>
        <h2>{tr("6. Tus derechos")}</h2><p>{tr("Podés solicitar acceso, actualización o eliminación de tus datos personales, sujeto a las obligaciones legales aplicables. En Argentina, la Ley 25.326 reconoce derechos sobre los datos personales y contempla la intervención de la Agencia de Acceso a la Información Pública. Para ejercerlos, escribinos a")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
        <h2>{tr("7. Servicios de terceros")}</h2><p>{tr("fastqr utiliza servicios externos para autenticación, alojamiento e infraestructura. El uso de esos servicios también puede quedar sujeto a sus propias políticas y condiciones.")}</p>
        <h2>{tr("8. Cambios en esta política")}</h2><p>{tr("Podemos actualizar esta política para reflejar cambios en el servicio o en la normativa. La versión vigente estará publicada en esta página con su fecha de actualización.")}</p>
        <p className="legal-note">{tr("Versión inicial informativa. Antes del lanzamiento público debe revisarse con asesoramiento legal y completarse con la identidad del responsable, los datos efectivamente tratados y los proveedores contratados.")}</p>
      </article>
  );
}

export function TermsPage({ language, navigateToPage }) {
  const tr = (value) => translateText(language, value);
  return (
      <article className="legal-document">
        <span className="eyebrow">{tr("INFORMACIÓN LEGAL")}</span><h1>{tr("Términos y condiciones")}</h1>
        <p className="legal-updated">{tr("Última actualización: 17 de noviembre de 2026")}</p>
        <p>{tr("Estos términos regulan el acceso y uso de fastqr. Al utilizar el sitio, aceptás estas condiciones. Si no estás de acuerdo, te pedimos que no utilices el servicio.")}</p>
        <h2>{tr("1. Sobre fastqr")}</h2><p>{tr("fastqr es una herramienta para crear y personalizar códigos QR. La disponibilidad de funciones puede variar y algunas características pueden encontrarse en desarrollo o ser modificadas.")}</p>
        <h2>{tr("2. Uso permitido")}</h2><p>{tr("Te comprometés a utilizar fastqr de manera lícita y responsable. No debés utilizarlo para crear, distribuir o facilitar contenido ilegal, fraudulento, engañoso, abusivo o que infrinja derechos de terceros. Sos responsable del contenido que ingresás y de los destinos a los que dirigen tus códigos QR.")}</p>
        <h2>{tr("3. Cuentas")}</h2><p>{tr("Algunas funciones pueden requerir una cuenta. Debés proporcionar información correcta, mantener la confidencialidad de tus credenciales y avisarnos si detectás un uso no autorizado.")}</p>
        <h2>{tr("4. Herramientas gratuitas, planes y cupos")}</h2><p>{tr("La generación de QR estáticos y todas sus opciones de personalización son gratuitas. Cada plan (Gratis, fastqr Pro y fastqr Premium) permite tener una cantidad máxima de QR dinámicos y enlaces cortos activos al mismo tiempo; al eliminar un recurso, su cupo se libera para crear otro. Los cupos extra comprados son permanentes y se suman al plan vigente. Si un plan vence, los recursos ya creados siguen funcionando y sus destinos pueden modificarse gratuitamente, pero no se pueden crear nuevos hasta quedar dentro del cupo disponible. Las solicitudes de devolución de dinero se revisan administrativamente y no generan un reembolso automático. Las donaciones son voluntarias, independientes de las compras y no otorgan funciones ni beneficios adicionales.")}</p>
        <h2>{tr("5. Disponibilidad de funciones")}</h2><p>{tr("Las funciones que se encuentran en desarrollo no están disponibles para su contratación ni generan cargos. fastqr comunicará oportunamente cualquier cambio en la disponibilidad de sus servicios y sus condiciones.")}</p>
        <h2>{tr("6. Disponibilidad y cambios")}</h2><p>{tr("Buscamos mantener fastqr disponible, pero no garantizamos un servicio ininterrumpido ni libre de errores. Podemos realizar mantenimiento, corregir fallas, modificar funciones o discontinuar características.")}</p>
        <h2>{tr("7. Propiedad intelectual")}</h2><p>{tr("La marca, el diseño y los componentes propios de fastqr pertenecen a sus respectivos titulares. El contenido que ingresás para crear un QR sigue siendo responsabilidad tuya y debés contar con los derechos necesarios para utilizarlo.")}</p>
        <h2>{tr("8. Responsabilidad")}</h2><p>{tr("Antes de distribuir un código QR, verificá su contenido y probá que dirija al destino correcto. Nada de lo aquí indicado limita derechos irrenunciables reconocidos por la normativa aplicable.")}</p>
        <h2>{tr("9. Privacidad")}</h2><p>{tr("El tratamiento de datos personales se describe en nuestra")} <button type="button" className="inline-page-link" onClick={() => navigateToPage("privacy")}>{tr("Política de privacidad")}</button>.</p>
        <h2>{tr("10. Ley aplicable y contacto")}</h2><p>{tr("Estos términos se interpretarán conforme a las leyes de la República Argentina, sin perjuicio de las normas imperativas de protección al consumidor que pudieran corresponder en el país de residencia del usuario. Contacto:")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
        <p className="legal-note">{tr("Borrador inicial. Antes de publicar el servicio, debe revisarse con asesoramiento legal y completarse con la identidad y domicilio del titular y los mecanismos de atención al consumidor aplicables.")}</p>
      </article>
  );
}

export function ContactPage({ language, contactName, setContactName, contactEmail, setContactEmail, contactSubject, setContactSubject, contactMessage, setContactMessage, handleContactSubmit }) {
  const tr = (value) => translateText(language, value);
  return (
      <article className="legal-document contact-document">
        <span className="eyebrow">{tr("ESTAMOS PARA AYUDARTE")}</span><h1>{tr("Contactate con fastqr")}</h1>
        <p className="legal-lead">{tr("¿Tenés una consulta, encontraste un problema o querés compartir una sugerencia? Escribinos.")}</p>
        <div className="contact-email-card"><Mail size={22} /><div><span>{tr("Correo de soporte")}</span><a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a></div></div>
        <h2>{tr("Enviá tu consulta")}</h2><p>{tr("Al enviar el formulario, se abrirá tu aplicación de correo con el mensaje preparado para que puedas revisarlo y enviarlo.")}</p>
        <form className="contact-form" onSubmit={handleContactSubmit}>
          <label>{tr("Nombre")}<input value={contactName} onChange={(event) => setContactName(event.target.value)} required maxLength={100} placeholder={tr("Tu nombre")} /></label>
          <label>{tr("Correo electrónico")}<input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required maxLength={254} placeholder={language === "en" ? "you@email.com" : "tu@email.com"} /></label>
          <label>{tr("Motivo de contacto")}<select value={contactSubject} onChange={(event) => setContactSubject(event.target.value)}><option>Consulta general</option><option>{tr("Problema técnico")}</option><option>{tr("Cuenta y acceso")}</option><option>{tr("Créditos, QR dinámicos y enlaces")}</option><option>{tr("Privacidad y datos personales")}</option><option>Sugerencia</option></select></label>
          <label>Mensaje<textarea value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} required minLength={10} maxLength={4000} rows={6} placeholder={tr("Contanos cómo podemos ayudarte...")} /></label>
          <button type="submit" className="contact-submit"><Mail size={17} /> {tr("Preparar correo")}</button>
        </form>
      </article>
  );
}
