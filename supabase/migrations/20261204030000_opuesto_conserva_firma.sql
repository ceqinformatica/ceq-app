-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261204030000_opuesto_conserva_firma';
    if hay then
      raise exception 'La migración 20261204030000_opuesto_conserva_firma es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Semestre opuesto (2026-12-04, regla de Josie): quien ya tiene la firma la
-- conserva y no rinde parciales; quien no la consiguió (ni con Regu o Recu)
-- anula sus parciales y los rinde de nuevo en el opuesto. Cambian
-- cursar_semestre_opuesto y deshacer_recursada. Es re-ejecutable.

create or replace function public.cursar_semestre_opuesto(p_materia uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  me public.materias_estudiante;
  usados int;
  respaldo jsonb;
  conserva boolean;
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select * into me from public.materias_estudiante
   where usuario_id = u and materia_id = p_materia for update;
  if me.estado = 'aprobada' then
    raise exception 'Ya aprobaste esta materia';
  end if;
  if me.respaldo_recursada is not null and (me.estado = 'cursando' or coalesce(me.semestre_opuesto, false)) then
    raise exception 'Ya marcaste que volvés a cursar esta materia';
  end if;
  if exists (select 1 from public.examenes_finales
              where usuario_id = u and materia_id = p_materia and not cursada_anterior
                and llamado is null and tipo in ('final', 'pendiente')) then
    raise exception 'Tenés finales sin ubicar en esta materia. Indicá el semestre y el llamado de cada uno para saber cuántos te quedan.';
  end if;
  select count(*) into usados from public.examenes_finales
   where usuario_id = u and materia_id = p_materia and not cursada_anterior and llamado is not null and tipo in ('final', 'pendiente');
  if usados >= 3 then
    raise exception 'Ya rendiste los tres finales: tenés que volver a cursar en el semestre normal (Art. 62)';
  end if;

  -- Con la firma ya registrada se conserva (y sus parciales); sin firma se anulan los parciales.
  conserva := coalesce(me.estado = 'firmada', false);
  respaldo := jsonb_build_object(
    'modo', 'opuesto',
    'conserva_firma', conserva,
    'estado', coalesce(me.estado::text, 'pendiente'),
    'nota_final', me.nota_final,
    'nota_desde_final', coalesce(me.nota_desde_final, false),
    'promedio_firma', me.promedio_firma,
    'semestre_opuesto', coalesce(me.semestre_opuesto, false),
    'evaluaciones', case when conserva then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(e)) from public.evaluaciones e
                               where e.usuario_id = u and e.materia_id = p_materia and e.componente = 'teoria'), '[]'::jsonb) end,
    'finales', coalesce((select jsonb_agg(f.id) from public.examenes_finales f
                          where f.usuario_id = u and f.materia_id = p_materia and not f.cursada_anterior), '[]'::jsonb)
  );

  if conserva then
    update public.materias_estudiante
       set respaldo_recursada = respaldo, semestre_opuesto = true
     where usuario_id = u and materia_id = p_materia;
    return;
  end if;

  delete from public.evaluaciones where usuario_id = u and materia_id = p_materia and componente = 'teoria';

  insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, promedio_firma, nota_desde_final, respaldo_recursada, semestre_opuesto)
  values (u, p_materia, 'cursando', null, null, false, respaldo, true)
  on conflict (usuario_id, materia_id)
  do update set estado = 'cursando', nota_final = null, promedio_firma = null, nota_desde_final = false,
                respaldo_recursada = excluded.respaldo_recursada, semestre_opuesto = true;
end;
$$;

create or replace function public.deshacer_recursada(p_materia uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  r jsonb;
  opuesto boolean;
  conserva boolean;
  est public.estado_materia;
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select respaldo_recursada, estado into r, est from public.materias_estudiante
   where usuario_id = u and materia_id = p_materia for update;
  if r is null then
    raise exception 'No hay nada para deshacer en esta materia';
  end if;
  if est = 'aprobada' then
    raise exception 'La materia ya está aprobada: no se puede deshacer';
  end if;
  opuesto := coalesce(r->>'modo', '') = 'opuesto';
  conserva := coalesce(r->>'conserva_firma', '') = 'true';

  -- Con la firma conservada los parciales nunca se borraron: solo se mira que no haya finales nuevos.
  if (not conserva and exists (select 1 from public.evaluaciones where usuario_id = u and materia_id = p_materia and componente = 'teoria'))
     or (not opuesto and exists (select 1 from public.asistencias where usuario_id = u and materia_id = p_materia and componente = 'teoria'))
     or exists (select 1 from public.examenes_finales where usuario_id = u and materia_id = p_materia and not cursada_anterior
                  and id not in (select (x #>> '{}')::uuid from jsonb_array_elements(r->'finales') x)) then
    raise exception 'Ya cargaste parciales, asistencia o finales de la nueva cursada: no se puede deshacer';
  end if;
  if not conserva then
    insert into public.evaluaciones
      select * from jsonb_populate_recordset(null::public.evaluaciones, r->'evaluaciones') e
       where e.usuario_id = u and e.materia_id = p_materia and e.componente = 'teoria';
  end if;
  if not opuesto and jsonb_typeof(r->'asistencia') = 'object' then
    insert into public.asistencias
      select * from jsonb_populate_record(null::public.asistencias, r->'asistencia') a
       where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'teoria';
  end if;
  update public.examenes_finales set cursada_anterior = false
   where usuario_id = u and materia_id = p_materia
     and id in (select (x #>> '{}')::uuid from jsonb_array_elements(r->'finales') x);

  update public.materias_estudiante
     set estado = (r->>'estado')::public.estado_materia,
         nota_final = (r->>'nota_final')::numeric,
         nota_desde_final = coalesce((r->>'nota_desde_final')::boolean, false),
         promedio_firma = (r->>'promedio_firma')::numeric,
         semestre_opuesto = coalesce((r->>'semestre_opuesto')::boolean, false),
         respaldo_recursada = null
   where usuario_id = u and materia_id = p_materia;
end;
$$;

revoke execute on function public.cursar_semestre_opuesto(uuid) from public, anon;
grant execute on function public.cursar_semestre_opuesto(uuid) to authenticated;
revoke execute on function public.deshacer_recursada(uuid) from public, anon;
grant execute on function public.deshacer_recursada(uuid) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261204030000_opuesto_conserva_firma';
  end if;
end $control$;
