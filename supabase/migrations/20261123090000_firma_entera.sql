-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261123090000_firma_entera';
    if hay then
      raise exception 'La migración 20261123090000_firma_entera es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- La firma es un porcentaje entero: desde 0,5 se redondea hacia arriba
-- (Josie: "tengo 90.5 y eso ya es 91"). Las firmas guardadas antes con
-- decimales pasan al entero. round() de numeric redondea 0,5 hacia arriba.
-- Se puede volver a ejecutar.
update public.materias_estudiante
   set promedio_firma = round(promedio_firma)
 where promedio_firma is not null and promedio_firma <> round(promedio_firma);

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261123090000_firma_entera';
  end if;
end $control$;
