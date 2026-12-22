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
-- fotos_aviso_sin_uso() (solo admin) devuelve los nombres de los archivos del bucket "avisos"
-- que ningún aviso usa (ni publicado, ni programado, ni oculto) y que tienen más de un día
-- (para no tocar la foto de otro admin que todavía no guardó). La app los borra con
-- storage.remove al guardar o borrar un aviso. Hasta 200 por vez.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================
create or replace function public.fotos_aviso_sin_uso()
returns setof text language plpgsql stable security definer set search_path = public as $f$
begin
  if not (select public.es_admin()) then
    raise exception 'Solo la administración puede hacer esto.';
  end if;
  if to_regclass('storage.objects') is null then return; end if;
  return query execute $q$
    select o.name::text from storage.objects o
    where o.bucket_id = 'avisos'
      and o.created_at < now() - interval '1 day'
      and not exists (
        select 1 from public.avisos a
        where a.imagen_url like '%/avisos/' || o.name
           or a.contenido::text like '%/avisos/' || o.name || '"%')
    order by o.created_at
    limit 200
  $q$;
end $f$;
revoke all on function public.fotos_aviso_sin_uso() from public, anon;
grant execute on function public.fotos_aviso_sin_uso() to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261224020000_fotos_avisos_sin_uso';
  end if;
end $control$;
