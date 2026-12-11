-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261124040000_tipo_clase';
    if hay then
      raise exception 'La migración 20261124040000_tipo_clase es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Tipo de cada clase del horario: Teoría, RP (resolución de problemas) o
-- Laboratorio. Queda vacío (null) en las clases cargadas antes: la app no
-- les muestra tipo hasta que el estudiante las edite.
-- Se puede re-ejecutar sin problema.

alter table public.horario add column if not exists tipo_clase text;

alter table public.horario drop constraint if exists horario_tipo_clase_check;
alter table public.horario add constraint horario_tipo_clase_check
  check (tipo_clase in ('teoria', 'rp', 'laboratorio'));

comment on column public.horario.tipo_clase is 'teoria | rp | laboratorio; null = sin indicar';

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261124040000_tipo_clase';
  end if;
end $control$;
