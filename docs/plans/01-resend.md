# 01 · Correos con Resend
**Estado:** código completo y probado con Resend mockeado; PENDIENTE la clave y el DNS (los carga el dueño).
- La lógica vive en `supabase/functions/_shared/email-dispatch-core.ts` (probada con un cliente falso: recibo único, reintento si Resend falla, vencimientos, past_due).
- `sendEmail` se prueba con `fetch` mockeado (`email.test.ts`).
- **Riesgos:** sin DNS verificado los correos rebotan o caen en spam; el cron no corre hasta cargar `EMAIL_DISPATCH_SECRET` y programarlo (ver `docs/dns-resend.md`).
- **Comando pendiente:** `npx supabase secrets set RESEND_API_KEY=... EMAIL_DISPATCH_SECRET=... ADMIN_ALERT_EMAIL=... --project-ref iilapyilhqqlckwswrii`
