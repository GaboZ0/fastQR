-- FastQR: tabla de enlaces cortos.
-- Ejecutar una sola vez en Supabase SQL Editor.

create table if not exists public.short_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[A-Za-z0-9_-]{5,16}$'),
  destination_url text not null check (
    length(destination_url) between 8 and 2048
    and destination_url ~* '^https?://'
  ),
  title text,
  click_count bigint not null default 0 check (click_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists short_links_user_created_idx
  on public.short_links (user_id, created_at desc);

alter table public.short_links enable row level security;

revoke all on table public.short_links from anon;
grant select, insert, delete on table public.short_links to authenticated;

 drop policy if exists "Users can view their own short links" on public.short_links;
create policy "Users can view their own short links"
  on public.short_links for select to authenticated
  using (auth.uid() = user_id);

 drop policy if exists "Users can create their own short links" on public.short_links;
create policy "Users can create their own short links"
  on public.short_links for insert to authenticated
  with check (auth.uid() = user_id);

 drop policy if exists "Users can delete their own short links" on public.short_links;
create policy "Users can delete their own short links"
  on public.short_links for delete to authenticated
  using (auth.uid() = user_id);

-- La función permite resolver un slug sin exponer la tabla ni sus destinos completos.
-- SECURITY DEFINER se limita a esta operación y usa un search_path fijo.
create or replace function public.resolve_short_link(p_slug text)
returns table (destination_url text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_slug is null or p_slug !~ '^[A-Za-z0-9_-]{5,16}$' then
    return;
  end if;

  return query
    update public.short_links as sl
       set click_count = sl.click_count + 1
     where sl.slug = p_slug
       and sl.is_active = true
    returning sl.destination_url;
end;
$$;

revoke all on function public.resolve_short_link(text) from public;
grant execute on function public.resolve_short_link(text) to anon, authenticated;
