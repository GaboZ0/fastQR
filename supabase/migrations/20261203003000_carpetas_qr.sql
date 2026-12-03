-- Carpetas para organizar QR estáticos, QR dinámicos y enlaces cortos (plan para negocios, fase 1).
-- Gratis y sin relación con los cupos del plan. Borrar una carpeta deja los QR sin carpeta (no los borra).
create table if not exists public.qr_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists qr_folders_user_name_uidx on public.qr_folders (user_id, lower(btrim(name)));

create or replace function public.enforce_folder_cap() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Serializa los inserts del mismo usuario para que el tope de 50 no se saltee con pedidos simultáneos.
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.qr_folders where user_id = new.user_id) >= 50 then
    raise exception 'FOLDER_LIMIT_REACHED' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists qr_folders_cap on public.qr_folders;
create trigger qr_folders_cap before insert on public.qr_folders
  for each row execute function public.enforce_folder_cap();

alter table public.qr_folders enable row level security;
revoke all on public.qr_folders from anon;
grant select, insert, delete on public.qr_folders to authenticated;
grant all on public.qr_folders to service_role;
grant update (name, color) on public.qr_folders to authenticated;
drop policy if exists "Carpetas propias: ver" on public.qr_folders;
create policy "Carpetas propias: ver" on public.qr_folders for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Carpetas propias: crear" on public.qr_folders;
create policy "Carpetas propias: crear" on public.qr_folders for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.is_user_active()));
drop policy if exists "Carpetas propias: editar" on public.qr_folders;
create policy "Carpetas propias: editar" on public.qr_folders for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Carpetas propias: borrar" on public.qr_folders;
create policy "Carpetas propias: borrar" on public.qr_folders for delete to authenticated
  using ((select auth.uid()) = user_id);

-- La FK compuesta (folder_id, user_id) garantiza que la carpeta sea del mismo dueño sin subconsultas en RLS.
alter table public.qr_history add column if not exists folder_id uuid;
alter table public.qr_history drop constraint if exists qr_history_folder_fk;
alter table public.qr_history add constraint qr_history_folder_fk foreign key (folder_id, user_id)
  references public.qr_folders (id, user_id) on delete set null (folder_id);
alter table public.dynamic_qrs add column if not exists folder_id uuid;
alter table public.dynamic_qrs drop constraint if exists dynamic_qrs_folder_fk;
alter table public.dynamic_qrs add constraint dynamic_qrs_folder_fk foreign key (folder_id, user_id)
  references public.qr_folders (id, user_id) on delete set null (folder_id);
alter table public.short_links add column if not exists folder_id uuid;
alter table public.short_links drop constraint if exists short_links_folder_fk;
alter table public.short_links add constraint short_links_folder_fk foreign key (folder_id, user_id)
  references public.qr_folders (id, user_id) on delete set null (folder_id);

create index if not exists qr_history_user_folder_idx on public.qr_history (user_id, folder_id, created_at desc);
create index if not exists dynamic_qrs_user_folder_idx on public.dynamic_qrs (user_id, folder_id, created_at desc);
create index if not exists short_links_user_folder_idx on public.short_links (user_id, folder_id, created_at desc);

-- Mover a una carpeta: permiso solo sobre folder_id (no abre destino, slug ni contadores).
-- qr_history ya tiene la política «Users can update their own QR history».
grant update (folder_id) on public.qr_history, public.dynamic_qrs, public.short_links to authenticated;
drop policy if exists "Mover QR dinámico propio a carpeta" on public.dynamic_qrs;
create policy "Mover QR dinámico propio a carpeta" on public.dynamic_qrs for update to authenticated
  using ((select auth.uid()) = user_id and (select public.is_user_active()))
  with check ((select auth.uid()) = user_id);
drop policy if exists "Mover enlace propio a carpeta" on public.short_links;
create policy "Mover enlace propio a carpeta" on public.short_links for update to authenticated
  using ((select auth.uid()) = user_id and (select public.is_user_active()))
  with check ((select auth.uid()) = user_id);
