# Resend: dominio, DNS y programación de envíos

**Estado: PENDIENTE de tu lado** (clave de Resend y acceso al DNS de `fastqr.com.ar`).

## 1. Dominio en Resend
1. Creá la cuenta en resend.com y agregá el dominio `fastqr.com.ar` (región a elección).
2. Resend te muestra los registros exactos para tu cuenta. **Los valores de DKIM y del Return-Path son únicos de tu cuenta**: copialos desde el panel. La estructura es esta:

| Tipo | Nombre / host | Valor | Para qué |
|---|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0G…` (clave pública DKIM que te da Resend) | DKIM |
| MX | `send` | `feedback-smtp.<región>.amazonses.com` (prioridad 10) | Return-Path / rebotes |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | SPF |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@fastqr.com.ar; pct=100; adkim=r; aspf=r` | DMARC |

Notas:
- Si ya existe un SPF en la raíz (`@`) para otro servicio de correo, **no** crees un segundo TXT SPF en la raíz: Resend usa el subdominio `send`, así no hay conflicto.
- DMARC: empezá con `p=none` (solo informes) y subí a `quarantine` cuando verifiques que todo pasa. Cambiá `dmarc@fastqr.com.ar` por una casilla que leas.
- La verificación puede tardar de minutos a horas. Cuando Resend muestre «Verified», ya se puede enviar.

## 2. Secretos de las Edge Functions
```powershell
npx supabase secrets set RESEND_API_KEY=re_xxx EMAIL_DISPATCH_SECRET=<cadena-larga-aleatoria> --project-ref iilapyilhqqlckwswrii
```
Opcional: `EMAIL_FROM="fastqr <avisos@fastqr.com.ar>"` (debe ser del dominio verificado). Para las alertas de suscripción duplicada: `ADMIN_ALERT_EMAIL=tu@correo`.

## 3. Despliegue
Primero la migración `email_outbox` y luego `npx supabase functions deploy email-dispatch --project-ref iilapyilhqqlckwswrii`.

## 4. Programar la ejecución (cada 10 minutos)
Ejecutá una vez en el SQL Editor, con tu propio secreto (no lo guardes en el repositorio):
```sql
select cron.schedule('email-dispatch', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://iilapyilhqqlckwswrii.supabase.co/functions/v1/email-dispatch',
    headers := jsonb_build_object('x-dispatch-secret', '<EMAIL_DISPATCH_SECRET>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
$$);
```
Para pausarlo: `select cron.unschedule('email-dispatch');`

## Cómo funciona
- **Recibos:** la función revisa los pagos y pedidos aprobados de los últimos 3 días (los confirma el webhook de pago al marcarlos `approved`) y envía un recibo por cada uno.
- **Vencimientos:** avisa 7 días y 1 día antes a quienes no tienen una suscripción que se renueva sola.
- **Sin duplicados:** `email_outbox.dedupe_key` es único; reintentar no repite correos. Al borrar la cuenta, las filas de `email_outbox` se eliminan en cascada.
- Sin `RESEND_API_KEY` la función no hace nada.
