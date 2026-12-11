-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261122150000_finales_porcentaje';
    if hay then
      raise exception 'La migración 20261122150000_finales_porcentaje es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Porcentaje que sacó el estudiante en el examen final (0 a 100). Con su
-- promedio de firma la app calcula la nota: 0,4 × firma + 0,6 × final
-- (Art. 57). Es opcional: también se puede cargar la nota directo.
alter table public.examenes_finales
  add column if not exists porcentaje numeric(5,2) check (porcentaje between 0 and 100);

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261122150000_finales_porcentaje';
  end if;
end $control$;
