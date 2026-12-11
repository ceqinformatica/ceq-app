-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261205010000_recursar_tras_opuesto';
    if hay then
      raise exception 'La migración 20261205010000_recursar_tras_opuesto es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Volver a cursar (semestre normal) después de haber tomado el semestre
-- opuesto sin firma: antes se rechazaba con "Ya marcaste que volvés a cursar".
-- Ahora se permite si lo marcado fue el opuesto (semestre_opuesto = true); los
-- finales y Recu anteriores quedan en el historial como de cuando cursó antes.
-- Es re-ejecutable.

create or replace function public.recursar_materia(p_materia uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  me public.materias_estudiante;
  respaldo jsonb;
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select * into me from public.materias_estudiante
   where usuario_id = u and materia_id = p_materia for update;
  if me.estado = 'aprobada' then
    raise exception 'Ya aprobaste esta materia';
  end if;
  if me.estado = 'cursando' and me.respaldo_recursada is not null and not coalesce(me.semestre_opuesto, false) then
    raise exception 'Ya marcaste que volvés a cursar esta materia';
  end if;

  respaldo := jsonb_build_object(
    'estado', coalesce(me.estado::text, 'pendiente'),
    'nota_final', me.nota_final,
    'nota_desde_final', coalesce(me.nota_desde_final, false),
    'promedio_firma', me.promedio_firma,
    'semestre_opuesto', coalesce(me.semestre_opuesto, false),
    'evaluaciones', coalesce((select jsonb_agg(to_jsonb(e)) from public.evaluaciones e
                               where e.usuario_id = u and e.materia_id = p_materia and e.componente = 'teoria'), '[]'::jsonb),
    'asistencia', (select to_jsonb(a) from public.asistencias a
                    where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'teoria'),
    'finales', coalesce((select jsonb_agg(f.id) from public.examenes_finales f
                          where f.usuario_id = u and f.materia_id = p_materia and not f.cursada_anterior), '[]'::jsonb)
  );

  delete from public.evaluaciones where usuario_id = u and materia_id = p_materia and componente = 'teoria';
  delete from public.asistencias where usuario_id = u and materia_id = p_materia and componente = 'teoria';
  update public.examenes_finales set cursada_anterior = true
   where usuario_id = u and materia_id = p_materia and not cursada_anterior;

  insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, promedio_firma, nota_desde_final, respaldo_recursada, semestre_opuesto)
  values (u, p_materia, 'cursando', null, null, false, respaldo, false)
  on conflict (usuario_id, materia_id)
  do update set estado = 'cursando', nota_final = null, promedio_firma = null, nota_desde_final = false,
                respaldo_recursada = excluded.respaldo_recursada, semestre_opuesto = false;
end;
$$;

revoke execute on function public.recursar_materia(uuid) from public, anon;
grant execute on function public.recursar_materia(uuid) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261205010000_recursar_tras_opuesto';
  end if;
end $control$;
