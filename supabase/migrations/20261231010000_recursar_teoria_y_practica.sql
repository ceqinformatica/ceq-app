-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231010000_recursar_teoria_y_practica';
    if hay then
      raise exception 'La migración 20261231010000_recursar_teoria_y_practica es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Volver a cursar y finales importados (auditorías del 26/12/2026).
--
-- 1) Art. 62: con tres aplazos, o con la firma vencida, la materia se cursa de nuevo "(teoría y práctica)". Hasta
--    ahora recursar_materia conservaba siempre el laboratorio, que es lo que dice el Art. 45 para quien no llegó a
--    la firma. Ahora recibe p_laboratorio: con true también borra las notas y la asistencia de laboratorio. Queda
--    todo en el respaldo y Deshacer lo devuelve. Sin ese dato (app ya instalada) hace lo mismo que antes.
-- 2) Quien vuelve a cursar y tampoco llega a la firma puede marcarlo otra vez: antes el respaldo de la primera
--    recursada lo frenaba para siempre. Se frena solo mientras no haya cargado nada nuevo (se puede deshacer).
-- 3) Un final importado y aprobado no se puede pasar a "cuando cursaste antes": la materia dejaba de estar aprobada.
-- 4) periodo_actual(): febrero es del 2.º semestre del año anterior (3.er período de finales), igual que la app.
-- 5) El resumen del reglamento que lee Curie nombra el Art. 62 junto al 45.
-- No cambia notas ni materias ya guardadas. Se puede ejecutar más de una vez.

-- 1 y 2) ¿Ya se cargó algo de la cursada nueva? Es lo que impide deshacer y lo que permite volver a recursar.
create or replace function public.recursada_con_datos(p_materia uuid, r jsonb)
returns boolean language sql stable security invoker set search_path = public as $$
  -- Con la firma conservada los parciales nunca se borraron: solo se mira que no haya finales nuevos.
  select (coalesce(r->>'conserva_firma', '') <> 'true' and exists (
            select 1 from public.evaluaciones e
             where e.usuario_id = auth.uid() and e.materia_id = p_materia
               and (e.componente = 'teoria' or coalesce(r->>'laboratorio', '') = 'true')))
      or (coalesce(r->>'modo', '') <> 'opuesto' and exists (
            select 1 from public.asistencias a
             where a.usuario_id = auth.uid() and a.materia_id = p_materia
               and (a.componente = 'teoria' or coalesce(r->>'laboratorio', '') = 'true')))
      or exists (
            select 1 from public.examenes_finales f
             where f.usuario_id = auth.uid() and f.materia_id = p_materia and not f.cursada_anterior
               and f.id not in (select (x #>> '{}')::uuid from jsonb_array_elements(r->'finales') x));
$$;
revoke all on function public.recursada_con_datos(uuid, jsonb) from public, anon;
grant execute on function public.recursada_con_datos(uuid, jsonb) to authenticated;

-- La versión de un solo dato se reemplaza: con las dos, la app ya instalada no sabría cuál llamar.
drop function if exists public.recursar_materia(uuid);
create or replace function public.recursar_materia(p_materia uuid, p_laboratorio boolean default false)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  me public.materias_estudiante;
  respaldo jsonb;
  con_lab boolean := coalesce(p_laboratorio, false);
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select * into me from public.materias_estudiante
   where usuario_id = u and materia_id = p_materia for update;
  if me.estado = 'aprobada' then
    raise exception 'Ya aprobaste esta materia';
  end if;
  if me.estado = 'cursando' and me.respaldo_recursada is not null and not coalesce(me.semestre_opuesto, false)
     and not public.recursada_con_datos(p_materia, me.respaldo_recursada) then
    raise exception 'Ya marcaste que volvés a cursar esta materia';
  end if;

  respaldo := jsonb_build_object(
    'estado', coalesce(me.estado::text, 'pendiente'),
    'nota_final', me.nota_final,
    'nota_desde_final', coalesce(me.nota_desde_final, false),
    'promedio_firma', me.promedio_firma,
    'semestre_opuesto', coalesce(me.semestre_opuesto, false),
    'evaluaciones', coalesce((select jsonb_agg(to_jsonb(e)) from public.evaluaciones e
                               where e.usuario_id = u and e.materia_id = p_materia and (e.componente = 'teoria' or con_lab)), '[]'::jsonb),
    'asistencia', (select to_jsonb(a) from public.asistencias a
                    where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'teoria'),
    'laboratorio', con_lab,
    'asistencia_lab', (select to_jsonb(a) from public.asistencias a
                        where con_lab and a.usuario_id = u and a.materia_id = p_materia and a.componente = 'laboratorio'),
    'finales', coalesce((select jsonb_agg(f.id) from public.examenes_finales f
                          where f.usuario_id = u and f.materia_id = p_materia and not f.cursada_anterior), '[]'::jsonb)
  );

  delete from public.evaluaciones where usuario_id = u and materia_id = p_materia and (componente = 'teoria' or con_lab);
  delete from public.asistencias where usuario_id = u and materia_id = p_materia and (componente = 'teoria' or con_lab);
  update public.examenes_finales set cursada_anterior = true
   where usuario_id = u and materia_id = p_materia and not cursada_anterior;

  insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, promedio_firma, nota_desde_final, respaldo_recursada, semestre_opuesto)
  values (u, p_materia, 'cursando', null, null, false, respaldo, false)
  on conflict (usuario_id, materia_id)
  do update set estado = 'cursando', nota_final = null, promedio_firma = null, nota_desde_final = false,
                respaldo_recursada = excluded.respaldo_recursada, semestre_opuesto = false;
end;
$$;
revoke execute on function public.recursar_materia(uuid, boolean) from public, anon;
grant execute on function public.recursar_materia(uuid, boolean) to authenticated;

-- Igual que en 20261204030000_opuesto_conserva_firma, salvo el freno por la recursada anterior.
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
  if me.respaldo_recursada is not null
     and (coalesce(me.semestre_opuesto, false)
          or (me.estado = 'cursando' and not public.recursada_con_datos(p_materia, me.respaldo_recursada))) then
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
revoke execute on function public.cursar_semestre_opuesto(uuid) from public, anon;
grant execute on function public.cursar_semestre_opuesto(uuid) to authenticated;

-- Igual que en 20261214010000_avisos_y_celulares, más el laboratorio cuando se borró.
create or replace function public.deshacer_recursada(p_materia uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  r jsonb;
  opuesto boolean;
  conserva boolean;
  con_lab boolean;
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
  con_lab := coalesce(r->>'laboratorio', '') = 'true';

  if public.recursada_con_datos(p_materia, r) then
    raise exception 'Ya cargaste parciales, asistencia o finales de la nueva cursada: no se puede deshacer';
  end if;
  perform set_config('ceq.restaurando', 'si', true);
  if not conserva then
    insert into public.evaluaciones
      select * from jsonb_populate_recordset(null::public.evaluaciones, (
        select jsonb_agg(case when x ? 'nombre' and jsonb_typeof(x->'nombre') = 'string'
                              then x || jsonb_build_object('nombre', left(x->>'nombre', 120)) else x end)
        from jsonb_array_elements(case when jsonb_typeof(r->'evaluaciones') = 'array' then r->'evaluaciones' else '[]'::jsonb end) x
      )) e
       where e.usuario_id = u and e.materia_id = p_materia and (e.componente = 'teoria' or con_lab);
  end if;
  perform set_config('ceq.restaurando', '', true);
  if not opuesto and jsonb_typeof(r->'asistencia') = 'object' then
    insert into public.asistencias
      select * from jsonb_populate_record(null::public.asistencias, r->'asistencia') a
       where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'teoria';
  end if;
  if con_lab and jsonb_typeof(r->'asistencia_lab') = 'object' then
    insert into public.asistencias
      select * from jsonb_populate_record(null::public.asistencias, r->'asistencia_lab') a
       where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'laboratorio';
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
revoke execute on function public.deshacer_recursada(uuid) from public, anon;
grant execute on function public.deshacer_recursada(uuid) to authenticated;

-- 3) Igual que en 20261204020000_final_sin_ubicar, más el control de la nota.
create or replace function public.guardar_final(
  p_materia uuid, p_id uuid, p_version integer, p_fila jsonb,
  p_reemplaza uuid default null, p_reemplaza_version integer default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  actual public.examenes_finales;
  ocupante public.examenes_finales;
  v_periodo text := nullif(p_fila->>'periodo', '');
  v_llamado smallint := (p_fila->>'llamado')::smallint;
  v_tipo text := coalesce(p_fila->>'tipo', 'final');
  v_nota smallint := (p_fila->>'nota')::smallint;
  v_pct numeric := (p_fila->>'porcentaje')::numeric;
  v_fecha date := nullif(p_fila->>'fecha', '')::date;
  v_opuesto boolean := coalesce((p_fila->>'semestre_opuesto')::boolean, false);
  v_anterior boolean := coalesce((p_fila->>'cursada_anterior')::boolean, false);
  nuevo uuid;
  sin_ubicar boolean := false;
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  if v_tipo in ('recuperatorio', 'regularizacion') then
    raise exception 'El Recu y la Regu se cargan desde Parciales.';
  end if;
  perform pg_advisory_xact_lock(hashtext('finales:' || u::text || ':' || p_materia::text));

  if p_id is not null then
    select * into actual from public.examenes_finales
     where id = p_id and usuario_id = u and materia_id = p_materia for update;
    if not found then
      raise exception 'Ese resultado ya no está: se borró desde otro dispositivo. Volvé a abrir la materia.'
        using errcode = 'P0001', hint = 'desactualizado';
    end if;
    if actual.version is distinct from p_version then
      raise exception 'Ese resultado cambió en otro dispositivo. Volvé a abrir la materia para ver lo último.'
        using errcode = 'P0001', hint = 'desactualizado';
    end if;
    if actual.cursada_anterior then
      raise exception 'Los resultados de una cursada anterior no se editan.';
    end if;
    if actual.tipo in ('recuperatorio', 'regularizacion') then
      raise exception 'El Recu y la Regu se cambian desde Parciales.';
    end if;
    if v_anterior and actual.origen <> 'extracto' then
      raise exception 'Solo un final importado del extracto se puede pasar a una cursada anterior.';
    end if;
    -- Con la materia aprobada no hay una cursada posterior: solo un aplazo puede ser de antes.
    if v_anterior and coalesce(actual.nota, 0) >= 2 then
      raise exception 'Con ese final aprobaste la materia: no puede ser de una cursada anterior.';
    end if;
  elsif v_anterior then
    raise exception 'Un resultado nuevo es de esta cursada.';
  end if;

  if not v_anterior then
    -- "No recuerdo el llamado": un final con nota puede guardarse sin semestre
    -- ni llamado. Queda "sin ubicar": no gasta un llamado hasta que se ubique.
    sin_ubicar := v_periodo is null and v_llamado is null and v_tipo = 'final' and v_nota is not null;
    if not sin_ubicar and (v_periodo is null or v_llamado is null) then
      raise exception 'Elegí el semestre y el llamado.';
    end if;
    -- El tope de 3 también rige para un final sin ubicar (el disparador solo mira los ubicados).
    if sin_ubicar and (select count(*) from public.examenes_finales
                        where usuario_id = u and materia_id = p_materia and not cursada_anterior
                          and tipo in ('final', 'pendiente') and id is distinct from p_id) >= 3 then
      raise exception 'Ya registraste los 3 finales de esta materia en esta cursada (Art. 62).'
        using errcode = 'P0001', hint = 'tope_finales';
    end if;
    if not sin_ubicar then
      select * into ocupante from public.examenes_finales
       where usuario_id = u and materia_id = p_materia and not cursada_anterior
         and periodo = v_periodo and llamado = v_llamado and id is distinct from p_id
       for update;
    end if;
    if not sin_ubicar and found then
      if ocupante.tipo in ('recuperatorio', 'regularizacion') then
        raise exception 'Ese llamado lo usaste para el Recu o la Regu. Elegí otro, o cambialo desde Parciales.';
      end if;
      if ocupante.id is distinct from p_reemplaza or ocupante.version is distinct from p_reemplaza_version then
        raise exception 'En ese llamado hay otro resultado que cambió en otro dispositivo. Volvé a abrir la materia.'
          using errcode = 'P0001', hint = 'desactualizado';
      end if;
      delete from public.examenes_finales where id = ocupante.id;
    end if;
  end if;

  if p_id is not null then
    update public.examenes_finales
       set periodo = case when v_anterior then actual.periodo else v_periodo end,
           llamado = case when v_anterior then actual.llamado else v_llamado end,
           tipo = case when v_anterior then actual.tipo else v_tipo end,
           nota = case when v_anterior then actual.nota else v_nota end,
           porcentaje = case when v_anterior then actual.porcentaje else v_pct end,
           fecha = case when v_anterior then actual.fecha else v_fecha end,
           semestre_opuesto = case when v_anterior then actual.semestre_opuesto else v_opuesto end,
           cursada_anterior = v_anterior
     where id = p_id;
    nuevo := p_id;
  else
    insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota, porcentaje, fecha, semestre_opuesto)
    values (p_materia, v_periodo, v_llamado, v_tipo, v_nota, v_pct, v_fecha, v_opuesto)
    returning id into nuevo;
    -- El disparador de origen toma por importado a todo final con nota y sin
    -- semestre ni llamado (APK viejo): este lo cargó la persona a mano.
    if sin_ubicar then
      update public.examenes_finales set origen = 'manual', nota_extracto = null where id = nuevo;
    end if;
  end if;

  perform public.validar_orden_llamados(u, p_materia);
  return nuevo;
end;
$$;
revoke execute on function public.guardar_final(uuid, uuid, integer, jsonb, uuid, integer) from public, anon;
grant execute on function public.guardar_final(uuid, uuid, integer, jsonb, uuid, integer) to authenticated;

-- 4) Periodo académico de hoy en Asunción: "2027-1" (mar a jul) o "2026-2" (ago a feb).
create or replace function public.periodo_actual()
returns text language sql stable set search_path = public as $$
  select case when mes <= 2 then (anio - 1) || '-2' when mes <= 7 then anio || '-1' else anio || '-2' end
  from (select extract(month from (now() at time zone 'America/Asuncion'))::int as mes,
               extract(year from (now() at time zone 'America/Asuncion'))::int as anio) h;
$$;

-- 5) Solo si esa línea sigue como la cargamos: lo que el CEQ haya editado en el panel no se toca.
update public.asistente_documentos
   set texto = replace(texto, linea, linea || E'\n- Art. 62: quien reprobó tres veces la asignatura, o no la aprobó en 2 periodos académicos consecutivos en que se ofrece, debe cursarla de nuevo (teoría y práctica) y pierde el semestre opuesto. En ese caso el reglamento no dice que se conserve el laboratorio.')
  from (select '- Art. 45: quien no logró la firma (parciales, regularización o recuperación) debe recursar, conservando el promedio de prácticas (laboratorio), no así la asistencia a clases teóricas.'::text as linea) l
 where position(linea in texto) > 0 and texto not like '%Art. 62%';

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231010000_recursar_teoria_y_practica';
  end if;
end $control$;
