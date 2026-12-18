-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261218030000_asistencia_origen';
    if hay then
      raise exception 'La migración 20261218030000_asistencia_origen es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- De dónde sale cada asistencia (A8, auditoría externa del 16/12, sexta
-- revisión). Hasta ahora se distinguía por valores especiales:
--   1 de 1, total 0     -> 'cumplida'   (casilla "Cumplí la asistencia mínima")
--   1000 de x, total 0  -> 'porcentaje' (porcentaje escrito, en décimas)
--   2 de 2, total 0     -> 'supuesta'   (no la cargó: se dio por cumplida al firmar)
--   cualquier otra      -> 'contada'    (clases contadas a mano)
-- Ahora queda escrito en la columna origen. Los valores siguen iguales, así
-- que una versión vieja de la app la lee bien; y si una versión vieja guarda
-- sin decir el origen, la base lo calcula con la misma regla.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

alter table public.asistencias add column if not exists origen text;
alter table public.asistencias drop constraint if exists asistencias_origen_valido;
alter table public.asistencias add constraint asistencias_origen_valido
  check (origen is null or origen in ('contada', 'cumplida', 'porcentaje', 'supuesta'));
comment on column public.asistencias.origen is 'contada, cumplida (casilla), porcentaje (escrito) o supuesta (vacía al firmar); null si no hay clases cargadas';

-- La regla de los valores especiales, en un solo lugar.
create or replace function public.origen_por_valores(p_dictadas integer, p_asistidas integer, p_totales integer)
returns text language sql immutable set search_path = public as $$
  select case
    when coalesce(p_dictadas, 0) <= 0 then null
    when p_totales = 0 and p_dictadas = 1 and p_asistidas = 1 then 'cumplida'
    when p_totales = 0 and p_dictadas = 2 and p_asistidas = 2 then 'supuesta'
    when p_totales = 0 and p_dictadas = 1000 then 'porcentaje'
    else 'contada'
  end
$$;

-- Si la app no manda el origen (versiones viejas), o cambia las clases sin
-- cambiar el origen, se calcula de los valores.
create or replace function public.asistencias_origen()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.origen is null then
      new.origen := public.origen_por_valores(new.clases_dictadas, new.clases_asistidas, new.clases_totales);
    end if;
  elsif new.origen is not distinct from old.origen
    and (new.clases_dictadas, new.clases_asistidas, new.clases_totales)
        is distinct from (old.clases_dictadas, old.clases_asistidas, old.clases_totales) then
    new.origen := public.origen_por_valores(new.clases_dictadas, new.clases_asistidas, new.clases_totales);
  end if;
  if coalesce(new.clases_dictadas, 0) <= 0 then
    new.origen := null;
  end if;
  return new;
end;
$$;
drop trigger if exists asistencias_origen on public.asistencias;
create trigger asistencias_origen before insert or update on public.asistencias
  for each row execute function public.asistencias_origen();

-- Las filas que ya estaban (las que no tienen origen todavía).
update public.asistencias
  set origen = public.origen_por_valores(clases_dictadas, clases_asistidas, clases_totales)
  where origen is null and clases_dictadas > 0;

revoke execute on function public.asistencias_origen() from public, anon, authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261218030000_asistencia_origen';
  end if;
end $control$;
