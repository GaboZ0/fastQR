revoke all on function public.handle_new_user() from public,anon,authenticated,service_role;
grant execute on function public.handle_new_user() to supabase_auth_admin;
create or replace function public.is_user_active()
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from public.profiles where id=(select auth.uid()) and is_suspended=false);
$$;
revoke all on function public.is_user_active() from public,anon;
grant execute on function public.is_user_active() to authenticated,service_role;