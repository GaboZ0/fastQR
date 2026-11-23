grant select on public.credit_refund_requests to authenticated;
create policy "Users can view their own refund requests"
on public.credit_refund_requests for select to authenticated
using ((select auth.uid())=user_id);