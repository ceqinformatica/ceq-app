-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261223010000_revision_materias_validada';
    if hay then
      raise exception 'La migración 20261223010000_revision_materias_validada es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Revisión de materias del plan 2018: "Validada por la Secretaría" aparte de
-- "Revisada" (verificación del CEQ sobre la auditoría externa del 16/12).
-- Revisada = un admin ya la miró y corrigió las horas en el panel.
-- Validada = la Secretaría o la cátedra confirmó cómo es de verdad.
--  * Un admin solo puede cambiar validada_en: ponerla (cualquier valor) o
--    quitarla (null). Quién y cuándo los pone la base (trigger).
--  * La marca de revisada sigue sin editarse: se marca o se desmarca. Una
--    confirmada no se desmarca hasta quitarle la confirmación.
--  * Si se borra la cuenta de quien revisó o validó, la marca queda sin
--    nombre (on delete set null), como en 20261218010000.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

alter table public.revision_materias add column if not exists validada_por uuid references auth.users(id) on delete set null;
alter table public.revision_materias add column if not exists validada_en timestamptz;
create index if not exists revision_materias_validada_por_idx on public.revision_materias (validada_por);

create or replace function public.revision_materias_validacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- revisada_por solo puede pasar a null: lo hace la base al borrarse la cuenta
  -- de quien la marcó (on delete set null), y eso no tiene que fallar.
  if new.materia_id is distinct from old.materia_id
     or (new.revisada_por is distinct from old.revisada_por and new.revisada_por is not null)
     or new.revisada_en is distinct from old.revisada_en then
    raise exception 'Solo se puede cambiar la validación de la Secretaría.';
  end if;
  if new.validada_en is null then
    new.validada_por := null;
  elsif old.validada_en is null then
    new.validada_por := auth.uid();
    new.validada_en := now();
  else
    -- Ya estaba validada: queda como estaba (quién y cuándo no se reescriben),
    -- salvo validada_por a null cuando se borra la cuenta de quien la anotó.
    if new.validada_por is not null then new.validada_por := old.validada_por; end if;
    new.validada_en := old.validada_en;
  end if;
  return new;
end;
$$;
revoke all on function public.revision_materias_validacion() from public, anon, authenticated;

drop trigger if exists revision_materias_validacion on public.revision_materias;
create trigger revision_materias_validacion
  before update on public.revision_materias
  for each row execute function public.revision_materias_validacion();

-- Una materia confirmada con la Secretaría no se desmarca: primero hay que quitar la
-- confirmación. Así un APK viejo (o datos desactualizados) no la borra sin querer.
drop policy if exists "admin desmarca revision" on public.revision_materias;
create policy "admin desmarca revision" on public.revision_materias for delete to authenticated
  using ((select public.es_admin()) and validada_en is null);

-- Desde la app solo se toca validada_en (validada_por lo pone el trigger).
grant update (validada_en) on public.revision_materias to authenticated;
drop policy if exists "admin valida revision" on public.revision_materias;
create policy "admin valida revision" on public.revision_materias for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261223010000_revision_materias_validada';
  end if;
end $control$;
