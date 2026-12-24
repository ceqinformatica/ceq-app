-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261229020000_recordatorios_sin_feriados';
    if hay then
      raise exception 'La migración 20261229020000_recordatorios_sin_feriados es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Sin recordatorios de clases en feriados y asuetos: si el calendario
-- académico marca ese día como 'feriado' o 'asueto', no hay clase y no se avisa.
--  * El calendario vale para todas las carreras: no distingue plan ni carrera.
--  * Los recordatorios de fechas (parciales, finales, entregas) no cambian.
--  * Si se saca el feriado del calendario, el aviso de ese día vuelve a salir
--    (la clase no queda marcada como avisada).
-- ORDEN: aplicar primero 20261229010000_proteger_notas_y_topes. Si esta se corre
-- antes, la guarda de control no deja aplicar aquella.
-- Solo cambia encolar_recordatorios_clases(); el resto queda como en
-- 20261218040000_recordatorios_sin_aprobadas. Se puede volver a ejecutar.
-- =============================================================

create or replace function public.encolar_recordatorios_clases(p_ahora timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare
  hoy date := (p_ahora at time zone 'America/Asuncion')::date;
  n   integer;
begin
  with candidatas as (
    select h.id, d.dia, (d.dia + h.hora_inicio) at time zone 'America/Asuncion' as empieza
    from public.horario h
    cross join lateral (values (hoy), (hoy + 1)) as d(dia)
    where h.aviso_minutos is not null
      and extract(isodow from d.dia) = h.dia_semana
      -- Pasado el fin del semestre que eligió el estudiante, no se avisa más.
      and not exists (select 1 from public.perfiles p
                      where p.id = h.usuario_id and p.fin_clases is not null and d.dia > p.fin_clases)
      and h.avisado_el is distinct from d.dia
      -- Feriado o asueto en el calendario académico: ese día no hay clases.
      and not exists (select 1 from public.calendario_academico c
                      where c.categoria in ('feriado', 'asueto') and d.dia between c.desde and c.hasta)
      -- Una clase de una materia de otro plan (de una carrera o plan anterior) no
      -- se avisa. Sin materia (título propio, «Que cuente como mía») o sin plan
      -- elegido, sí: igual que en Inicio y el widget (A4, auditoría del 16/12).
      and not exists (select 1 from public.perfiles p
                      join public.materias m on m.id = h.materia_id
                      where p.id = h.usuario_id and p.plan_id is not null and m.plan_id <> p.plan_id)
      and not exists (select 1 from public.materias_estudiante me
                      where me.usuario_id = h.usuario_id and me.materia_id = h.materia_id and me.estado = 'aprobada')
  ),
  vencidas as (
    update public.horario h set avisado_el = c.dia
    from candidatas c
    where h.id = c.id
      and h.avisado_el is distinct from c.dia  -- se vuelve a mirar al bloquear la fila
      and p_ahora < c.empieza
      and p_ahora >= c.empieza - make_interval(mins => h.aviso_minutos)
    returning h.usuario_id, h.titulo, h.materia_id, h.hora_inicio, h.aula
  )
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  select 'recordatorio',
         left(coalesce(nullif(btrim(coalesce(v.titulo, m.nombre)), ''), 'Clase'), 120),
         left('Empieza a las ' || to_char(v.hora_inicio, 'HH24:MI')
              || coalesce(' en ' || nullif(btrim(v.aula), ''), '') || '.', 500),
         '/agenda', v.usuario_id, now(), null
  from vencidas v
  left join public.materias m on m.id = v.materia_id;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Solo la llama pg_cron (como en las migraciones anteriores): nadie desde la app.
revoke execute on function public.encolar_recordatorios_clases(timestamptz) from public, anon, authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261229020000_recordatorios_sin_feriados';
  end if;
end $control$;
