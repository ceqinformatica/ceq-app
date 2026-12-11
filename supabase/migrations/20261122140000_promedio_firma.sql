-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261122140000_promedio_firma';
    if hay then
      raise exception 'La migración 20261122140000_promedio_firma es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Promedio con el que el estudiante firmó la materia (teoría y laboratorio
-- promediados, 0 a 100). Lo guarda el botón "Guardar firma" de la
-- calculadora y se muestra al marcar la materia como firmada.
alter table public.materias_estudiante
  add column if not exists promedio_firma numeric(5,2) check (promedio_firma between 0 and 100);

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261122140000_promedio_firma';
  end if;
end $control$;
