create index if not exists admin_audit_logs_actor_user_id_idx on public.admin_audit_logs(actor_user_id);
create index if not exists premium_day_grants_actor_user_id_idx on public.premium_day_grants(actor_user_id);
create index if not exists credit_refund_requests_reviewed_by_idx on public.credit_refund_requests(reviewed_by) where reviewed_by is not null;