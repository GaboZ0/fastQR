-- Amplía los tipos de correo del outbox: pago fallido y alerta al admin por suscripción duplicada.
alter table public.email_outbox drop constraint if exists email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check
  check (kind in ('receipt','expiry_7d','expiry_1d','past_due','admin_duplicate_subscription'));
