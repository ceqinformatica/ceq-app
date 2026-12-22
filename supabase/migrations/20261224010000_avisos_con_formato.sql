-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261224010000_avisos_con_formato';
    if hay then
      raise exception 'La migración 20261224010000_avisos_con_formato es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Avisos con formato: títulos, negritas, colores y fotos.
--  * avisos.contenido (jsonb): las partes del aviso, tal como las arma el editor
--    del panel. Es opcional: los avisos de antes (y los celulares con una versión
--    vieja de la app) siguen usando solo "cuerpo" e "imagen_url", que el editor
--    sigue llenando con el texto simple y la primera foto.
--  * Bucket público "avisos" para las fotos: hasta 3 MB, solo JPG, PNG o WebP.
--    Solo un admin las sube o las borra (el plan gratis de Supabase tiene 1 GB).
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

alter table public.avisos add column if not exists contenido jsonb;

alter table public.avisos drop constraint if exists avisos_contenido_valido;
alter table public.avisos add constraint avisos_contenido_valido check (
  contenido is null or (jsonb_typeof(contenido) = 'object' and octet_length(contenido::text) <= 60000)
);

-- Un admin con una versión vieja de la app edita solo cuerpo e imagen_url: si el contenido con
-- formato no cambió en esa misma edición, queda desactualizado y se descarta para que los
-- estudiantes vean el texto nuevo (los avisos sin contenido se muestran como siempre).
create or replace function public.avisos_contenido_al_dia()
returns trigger language plpgsql set search_path = public as $f$
begin
  if (new.cuerpo is distinct from old.cuerpo or new.imagen_url is distinct from old.imagen_url)
     and new.contenido is not distinct from old.contenido then
    new.contenido := null;
  end if;
  return new;
end $f$;
drop trigger if exists avisos_contenido_al_dia on public.avisos;
create trigger avisos_contenido_al_dia before update on public.avisos
  for each row execute function public.avisos_contenido_al_dia();

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avisos', 'avisos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "avisos: subir" on storage.objects;
  create policy "avisos: subir" on storage.objects for insert to authenticated
    with check (bucket_id = 'avisos' and (select public.es_admin()));
  -- Para borrar un archivo, Storage también necesita poder verlo.
  drop policy if exists "avisos: ver admin" on storage.objects;
  create policy "avisos: ver admin" on storage.objects for select to authenticated
    using (bucket_id = 'avisos' and (select public.es_admin()));
  drop policy if exists "avisos: borrar" on storage.objects;
  create policy "avisos: borrar" on storage.objects for delete to authenticated
    using (bucket_id = 'avisos' and (select public.es_admin()));
end $$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261224010000_avisos_con_formato';
  end if;
end $control$;
