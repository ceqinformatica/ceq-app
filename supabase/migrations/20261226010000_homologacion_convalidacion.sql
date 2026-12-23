-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261226010000_homologacion_convalidacion';
    if hay then
      raise exception 'La migración 20261226010000_homologacion_convalidacion es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Homologación y convalidación por separado (2026-12-26).
--  * homologación: materias aprobadas en otro plan de la carrera o en otra carrera de la FCQ.
--  * convalidación: materias aprobadas en otra facultad o universidad.
-- Las filas que ya existen (carga oficial 2008 a 2018) quedan como homologación.
-- En una convalidación, "plan_origen" guarda de dónde viene (facultad o carrera de origen), por eso
-- el largo máximo sube a 80. Se puede ejecutar más de una vez. Requiere 20261222080000_homologaciones.sql.

alter table public.homologaciones add column if not exists tipo text not null default 'homologacion';
alter table public.homologaciones drop constraint if exists homologaciones_tipo_check;
alter table public.homologaciones add constraint homologaciones_tipo_check check (tipo in ('homologacion', 'convalidacion'));

alter table public.homologaciones drop constraint if exists homologaciones_plan_origen_check;
alter table public.homologaciones add constraint homologaciones_plan_origen_check check (char_length(plan_origen) between 1 and 80);

create index if not exists homologaciones_tipo_idx on public.homologaciones (tipo, carrera, orden);

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261226010000_homologacion_convalidacion';
  end if;
end $control$;
