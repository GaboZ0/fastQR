# FastQR

FastQR permite crear, personalizar y descargar códigos QR. Esta versión mantiene las funciones de generación, personalización, cuentas e historial, y deja las funciones Premium señaladas como **Próximamente**.

## Funcionalidades

* Generación de códigos QR para enlaces y WhatsApp.
* Personalización de colores, estilos y degradados.
* Herramientas de edición y vista previa.
* Descarga del código QR.
* Cuentas, perfiles e historial conectado a Supabase.
* Acortador de enlaces.
* Premium informativo, sin botones de compra, checkout, pagos ni suscripciones.

## Configuración local

Creá un archivo `.env.local` en la raíz con las variables públicas del proyecto Supabase:

```env
VITE\_SUPABASE\_URL=https://TU-PROYECTO.supabase.co
VITE\_SUPABASE\_ANON\_KEY=TU\_CLAVE\_PUBLICABLE
```

No agregues claves `service\_role`, `sb\_secret\_`, tokens privados ni credenciales de proveedores al frontend o al repositorio.

```bash
npm install
npm run dev
```

Compilación: `npm run build`.

## Supabase

La aplicación sigue utilizando Supabase para autenticación, perfiles e historial. Se conserva `admin-users` porque administra funciones de cuenta y no procesa cobros. Esta distribución ya no incluye Edge Functions de Mercado Pago ni scripts SQL de pagos.

La limpieza de los servicios remotos de pagos se realiza por separado. Esta versión no elimina automáticamente tablas, registros, funciones ni secretos que ya estén desplegados.

## Estado de Premium

Premium se muestra como **Próximamente**. No hay compras ni cobros habilitados desde esta versión.

