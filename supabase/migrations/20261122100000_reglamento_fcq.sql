-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261122100000_reglamento_fcq';
    if hay then
      raise exception 'La migración 20261122100000_reglamento_fcq es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Valores por defecto según el Reglamento de Régimen Académico de la FCQ
-- (Res. CSU 0108-00-2024, Art. 7, 43).
--  * Teoría ≥ 50 %, prácticos ≥ 60 %, asistencia a teoría ≥ 60 %,
--    100 % de las prácticas cumplidas.
--  * Los prerrequisitos son de materias APROBADAS.
alter table public.reglas_firma
  alter column minimo_teoria set default 50,
  alter column minimo_laboratorio set default 60,
  alter column minimo_asistencia set default 60,
  alter column minimo_asistencia_lab set default 100;

alter table public.prerrequisitos
  alter column tipo set default 'aprobada';

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261122100000_reglamento_fcq';
  end if;
end $control$;
