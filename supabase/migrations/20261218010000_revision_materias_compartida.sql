-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261218010000_revision_materias_compartida';
    if hay then
      raise exception 'La migración 20261218010000_revision_materias_compartida es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Revisión de materias del plan 2018 compartida entre admins (M21, auditoría
-- externa del 16/12). Antes la marca de "revisada" quedaba solo en el celular
-- de quien la tocaba y dos admins podían repetir el mismo trabajo.
--  * Una fila por materia revisada, con quién la marcó y cuándo.
--  * Solo un admin la ve, la marca o la desmarca (RLS con es_admin()).
--  * Quién y cuándo los pone la base: desde la app solo se manda materia_id.
--  * Si se borra la materia, se va su marca; si se borra la cuenta del admin,
--    la marca queda sin nombre.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

create table if not exists public.revision_materias (
  materia_id    uuid primary key references public.materias(id) on delete cascade,
  revisada_por  uuid references auth.users(id) on delete set null default auth.uid(),
  revisada_en   timestamptz not null default now()
);
create index if not exists revision_materias_revisada_por_idx
  on public.revision_materias (revisada_por);

alter table public.revision_materias enable row level security;
revoke all on public.revision_materias from anon, authenticated;
grant select, delete on public.revision_materias to authenticated;
-- Solo la materia: revisada_por y revisada_en salen de los valores por defecto.
grant insert (materia_id) on public.revision_materias to authenticated;

drop policy if exists "admin ve revision" on public.revision_materias;
create policy "admin ve revision" on public.revision_materias for select to authenticated
  using ((select public.es_admin()));
drop policy if exists "admin marca revision" on public.revision_materias;
create policy "admin marca revision" on public.revision_materias for insert to authenticated
  with check ((select public.es_admin()) and revisada_por = (select auth.uid()));
drop policy if exists "admin desmarca revision" on public.revision_materias;
create policy "admin desmarca revision" on public.revision_materias for delete to authenticated
  using ((select public.es_admin()));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261218010000_revision_materias_compartida';
  end if;
end $control$;
