-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231020000_fin_semestre_horario_nuevo';
    if hay then
      raise exception 'La migración 20261231020000_fin_semestre_horario_nuevo es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Saber si una clase del horario es del semestre nuevo.
-- Inicio pregunta "¿Terminaron tus clases?" y con el sí borra el horario. Sin
-- una fecha en cada clase, en otro celular o después de reinstalar la pregunta
-- podía salir sobre el horario nuevo y borrarlo (auditoría del 27/12).
--  * horario.cambiada_el: cuándo se cargó la clase o se le cambió la materia, el
--    nombre, el tipo, el día, la hora o el aula. La pone la base: la app no la puede elegir.
--    El aviso (aviso_minutos, avisado_el) no cuenta como cambio.
--  * null = clase de antes de esta migración, o sea del semestre que terminó el 14/11/2026.
--  * Si se corre desde el 1/2/2027, o si ya se publicó un horario oficial de 2027, lo que hay puede ser del semestre nuevo: queda con la fecha de hoy
--    y por esas clases no se pregunta.
--  * Mientras no esté aplicada, la app no recibe la columna y no pregunta nada.
-- ORDEN: aplicar primero 20261231010000 (rama de firma y finales). Si esta se corre
-- antes, la guarda de control no deja aplicar aquella.
-- No borra ni cambia clases. Se puede volver a ejecutar.
-- =============================================================

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'horario' and column_name = 'cambiada_el') then
    alter table public.horario add column cambiada_el timestamptz;
    if (now() at time zone 'America/Asuncion')::date >= date '2027-02-01'
       or exists (select 1 from public.horarios_clases where publicado and titulo ~ '2027') then
      update public.horario set cambiada_el = now();
    end if;
  end if;
end $$;
comment on column public.horario.cambiada_el is
  'Cuándo se cargó o se cambió la clase (la pone la base). null = de antes del 31/12/2026';

create or replace function public.fechar_clase()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.cambiada_el := now();
  elsif (new.materia_id, new.titulo, new.tipo_clase, new.dia_semana, new.hora_inicio, new.hora_fin, new.aula)
        is distinct from (old.materia_id, old.titulo, old.tipo_clase, old.dia_semana, old.hora_inicio, old.hora_fin, old.aula) then
    new.cambiada_el := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.fechar_clase() from public, anon, authenticated;

drop trigger if exists fechar_clase on public.horario;
create trigger fechar_clase before insert or update on public.horario
  for each row execute function public.fechar_clase();

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231020000_fin_semestre_horario_nuevo';
  end if;
end $control$;
