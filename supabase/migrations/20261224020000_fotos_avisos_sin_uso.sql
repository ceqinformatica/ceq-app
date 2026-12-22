-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261224020000_fotos_avisos_sin_uso';
    if hay then
      raise exception 'La migración 20261224020000_fotos_avisos_sin_uso es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Previa: la migración de avisos con formato (columna contenido y bucket "avisos").
do $previa$ begin
  if to_regclass('public.migraciones_aplicadas') is not null and not exists (
       select 1 from public.migraciones_aplicadas where nombre = '20261224010000_avisos_con_formato') then
    raise exception 'Primero corré 20261224010000_avisos_con_formato.sql y después esta (20261224020000_fotos_avisos_sin_uso.sql).';
  end if;
end $previa$;

-- =============================================================
-- Fotos de avisos sin uso: el plan gratis de Supabase tiene poco lugar.
-- fotos_aviso_sin_uso() (solo admin) devuelve los archivos del bucket "avisos" que ningún aviso
-- (publicado, programado u oculto) ni ventana usa, y que llevan 7 DÍAS O MÁS sin usarse. El plazo
-- corre desde que quedaron sin uso (tabla fotos_aviso_sin_uso_desde), no desde que se subieron:
-- así no se borra la foto que otro admin tiene en edición, ni la que se pierde por un cambio de
-- formato, y cualquier foto que vuelve a usarse deja de contar. Solo se consideran los archivos con
-- el nombre que genera la app (fecha-azar.jpg/png/webp). La app los borra con storage.remove al
-- guardar o borrar un aviso. Hasta 200 por vez. Se puede volver a ejecutar sin romper nada.
-- =============================================================
create table if not exists public.fotos_aviso_sin_uso_desde (
  nombre text primary key,
  desde  timestamptz not null default now()
);
alter table public.fotos_aviso_sin_uso_desde enable row level security;
revoke all on public.fotos_aviso_sin_uso_desde from anon, authenticated;

drop function if exists public.fotos_aviso_sin_uso();
create or replace function public.fotos_aviso_sin_uso()
returns setof text language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare ahora text[];
begin
  if not (select public.es_admin()) then
    raise exception 'Solo la administración puede hacer esto.';
  end if;
  if to_regclass('storage.objects') is null then return; end if;

  -- Archivos del bucket que ningún aviso ni ventana usa.
  execute $q$
    select coalesce(array_agg(o.name::text), '{}') from storage.objects o
    where o.bucket_id = 'avisos'
      and o.name ~ '^[0-9]{13}-[a-z0-9]+\.(jpg|png|webp)$'
      and not exists (
        select 1 from public.avisos a
        where position(o.name in coalesce(a.imagen_url, '')) > 0
           or position(o.name in coalesce(a.contenido::text, '')) > 0
           or position(o.name in a.cuerpo) > 0)
      and not exists (select 1 from public.ventanas v where position(o.name in coalesce(v.imagen_url, '')) > 0)
  $q$ into ahora;

  -- Las que volvieron a usarse (o ya no existen) dejan de contar; las nuevas empiezan a contar hoy.
  delete from public.fotos_aviso_sin_uso_desde d
   where d.nombre <> all (ahora);
  insert into public.fotos_aviso_sin_uso_desde (nombre)
    select unnest(ahora) on conflict do nothing;

  return query
    select d.nombre from public.fotos_aviso_sin_uso_desde d
     where d.desde <= now() - interval '7 days'
     order by d.desde limit 200;
end $f$;
revoke all on function public.fotos_aviso_sin_uso() from public, anon;
grant execute on function public.fotos_aviso_sin_uso() to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261224020000_fotos_avisos_sin_uso';
  end if;
end $control$;
