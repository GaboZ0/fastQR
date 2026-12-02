-- Amplía los tipos de QR que acepta el historial «Mis QR».
-- Hasta ahora solo admitía 'url' y 'whatsapp', así que guardar un QR de Instagram, PDF, contacto o texto
-- fallaba con el aviso «no pudimos guardarlo en tu historial». Se suman esos y los tipos nuevos del generador.
-- No toca datos existentes: todas las filas actuales ('url' / 'whatsapp') siguen cumpliendo la regla.
alter table public.qr_history drop constraint if exists qr_history_qr_type_check;
alter table public.qr_history add constraint qr_history_qr_type_check check (qr_type = any (array[
  'url', 'whatsapp', 'instagram', 'pdf', 'vcard', 'text',
  'email', 'sms', 'phone', 'location', 'event',
  'facebook', 'youtube', 'tiktok', 'linkedin', 'telegram', 'x'
]::text[]));
