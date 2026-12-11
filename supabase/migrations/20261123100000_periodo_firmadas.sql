-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261123100000_periodo_firmadas';
    if hay then
      raise exception 'La migración 20261123100000_periodo_firmadas es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Agenda: las materias firmadas este semestre siguen apareciendo al cargar
-- clases. El semestre de la firma se guarda en materias_estudiante.periodo
-- desde esta versión; las firmadas de antes (sin periodo) solo pueden venir
-- de acciones por materia (las cargas en bloque marcan aprobada o
-- cursando), así que se toman como de este semestre (2026-2, la app es de
-- noviembre de 2026). Las aprobadas sin periodo no se tocan: incluyen el
-- historial importado. Se puede volver a ejecutar.
update public.materias_estudiante
   set periodo = '2026-2'
 where periodo is null and estado = 'firmada';

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261123100000_periodo_firmadas';
  end if;
end $control$;
