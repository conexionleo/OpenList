-- OpenList — esquema de sincronización para Supabase
-- ==================================================
-- Ejecuta todo este archivo en Supabase: Project → SQL Editor → New query.
-- Después copia la Project URL y la clave «anon» en js/config.js.
--
-- La tabla guarda una sola fila por sala. `data` es el catálogo y la lista
-- completos en JSON; `rev` sirve para que dos dispositivos no se pisen.
-- `updated_at` se actualiza sola en cada cambio.

create table if not exists public.openlist_shared (
  room text primary key,
  data jsonb not null default '{"version":2,"nextId":1,"items":[]}'::jsonb,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

create or replace function public.openlist_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists openlist_shared_touch on public.openlist_shared;

create trigger openlist_shared_touch
before update on public.openlist_shared
for each row
execute function public.openlist_touch_updated_at();

-- Acceso sin login: cualquiera con la clave pública puede leer y escribir.
-- Es una lista doméstica, no un sistema de cuentas. No guardes datos privados.

alter table public.openlist_shared enable row level security;

grant select, insert, update on public.openlist_shared to anon;
grant select, insert, update on public.openlist_shared to authenticated;

drop policy if exists "openlist_shared_select" on public.openlist_shared;
create policy "openlist_shared_select"
on public.openlist_shared
for select
to anon, authenticated
using (true);

drop policy if exists "openlist_shared_insert" on public.openlist_shared;
create policy "openlist_shared_insert"
on public.openlist_shared
for insert
to anon, authenticated
with check (true);

drop policy if exists "openlist_shared_update" on public.openlist_shared;
create policy "openlist_shared_update"
on public.openlist_shared
for update
to anon, authenticated
using (true)
with check (true);
