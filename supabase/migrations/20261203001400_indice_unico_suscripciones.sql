-- Una sola suscripción «viva» por usuario y entorno.
-- Los estados pending, cancelled y expired no cuentan. No corrige datos: si hoy hay
-- duplicados, la migración se detiene con la lista y hay que resolverlos a mano antes.
do $$
declare v_dups text;
begin
  select string_agg(user_id::text || ' (' || provider_environment || ': ' || n || ')', ', ')
    into v_dups
    from (
      select user_id, provider_environment, count(*) n
        from public.premium_subscriptions
       where status in ('authorized','active','past_due','paused')
       group by 1, 2 having count(*) > 1
    ) d;
  if v_dups is not null then
    raise exception 'Hay usuarios con más de una suscripción viva: %. Resolvelos antes de crear el índice único.', v_dups;
  end if;
end $$;

create unique index if not exists premium_subscriptions_one_live_per_user
  on public.premium_subscriptions (user_id, provider_environment)
  where status in ('authorized','active','past_due','paused');
