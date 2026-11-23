-- After the credit-aware frontend and Edge Function are deployed, prohibit direct client inserts.
drop policy if exists "Active users can create their own short links" on public.short_links;
revoke insert on public.short_links from anon,authenticated;
drop policy if exists "Active users can view their own short links" on public.short_links;
create policy "Active users can view their own short links" on public.short_links
for select to authenticated using ((select auth.uid())=user_id and (select public.is_user_active()));
drop policy if exists "Active users can delete their own short links" on public.short_links;
create policy "Active users can delete their own short links" on public.short_links
for delete to authenticated using ((select auth.uid())=user_id and (select public.is_user_active()));