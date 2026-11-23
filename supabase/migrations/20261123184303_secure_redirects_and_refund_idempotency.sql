-- Public redirects are served by narrowly scoped Edge Functions using the server role.
-- Keep direct RPC access restricted to service_role.
revoke all on function public.resolve_short_link(text) from public,anon,authenticated;
grant execute on function public.resolve_short_link(text) to service_role;
revoke all on function public.resolve_dynamic_qr(text) from public,anon,authenticated;
grant execute on function public.resolve_dynamic_qr(text) to service_role;
drop index if exists public.credit_refund_one_pending_per_order;
create unique index credit_refund_one_open_or_approved_per_order on public.credit_refund_requests(order_id) where status in('pending','approved');