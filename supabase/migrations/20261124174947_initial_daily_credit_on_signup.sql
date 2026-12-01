-- Grant the initial free daily allowance at signup, not only on first wallet read.
-- The grant function is idempotent per user/date and respects role, suspension and caps.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name'
  );

  perform public.grant_daily_credits_for_user(
    new.id,
    (now() at time zone 'UTC')::date
  );

  return new;
end;
$function$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
