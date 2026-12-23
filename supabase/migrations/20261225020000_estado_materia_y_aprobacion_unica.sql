-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261225020000_estado_materia_y_aprobacion_unica';
    if hay then
      raise exception 'La migración 20261225020000_estado_materia_y_aprobacion_unica es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Auditorías del 23/12:
--  1. Cambiar el estado de una materia era una serie de pedidos sueltos (borrar finales aprobados, borrar o guardar
--     la materia): si fallaba uno quedaba a medias. Ahora es una sola función, todo o nada.
--  2. Dos aprobaciones en la misma cursada: la base las rechaza (solo las cargadas a mano; las importadas del
--     extracto no se frenan para no trabar una importación) y una aprobación saca el "resultado pendiente".
-- Se puede ejecutar más de una vez.

create or replace function public.cambiar_estado_materia(p_materia uuid, p_estado public.estado_materia, p_nota smallint, p_periodo text)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  -- Un seminario se aprueba sin nota: la app exige la nota en las demás materias.
  if p_nota is not null and (p_nota < 2 or p_nota > 5) then
    raise exception 'La nota final va de 2 a 5.';
  end if;
  -- Mismo bloqueo que usan los finales: dos cambios a la vez de la misma materia se hacen de a uno.
  perform pg_advisory_xact_lock(hashtext('finales:' || u::text || ':' || p_materia::text));

  -- Si deja de estar aprobada, se borran los finales aprobados de esta cursada (los aplazos se conservan).
  if p_estado <> 'aprobada' then
    delete from public.examenes_finales
     where usuario_id = u and materia_id = p_materia and not cursada_anterior and tipo = 'final' and nota >= 2;
  end if;

  if p_estado = 'pendiente' then
    delete from public.materias_estudiante where usuario_id = u and materia_id = p_materia;
    return;
  end if;

  insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, nota_desde_final, respaldo_recursada, periodo)
  values (u, p_materia, p_estado, case when p_estado = 'aprobada' then p_nota end, false, null, p_periodo)
  on conflict (usuario_id, materia_id)
  do update set estado = excluded.estado, nota_final = excluded.nota_final, nota_desde_final = false,
                respaldo_recursada = null, periodo = excluded.periodo;
end;
$$;
revoke all on function public.cambiar_estado_materia(uuid, public.estado_materia, smallint, text) from public, anon;
grant execute on function public.cambiar_estado_materia(uuid, public.estado_materia, smallint, text) to authenticated;

-- Una sola aprobación por cursada (cargada a mano).
create or replace function public.examenes_finales_aprobacion_unica()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.cursada_anterior or new.tipo is distinct from 'final' or new.nota is null or new.nota < 2 or new.origen = 'extracto' then
    return new;
  end if;
  -- Corregir una fila que ya estaba aprobada (fecha, semestre, nota) no se frena, aunque de antes hubiera dos.
  if tg_op = 'UPDATE' and not old.cursada_anterior and old.tipo = 'final' and old.nota >= 2
     and old.usuario_id = new.usuario_id and old.materia_id = new.materia_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('finales:' || new.usuario_id::text || ':' || new.materia_id::text));
  if exists (select 1 from public.examenes_finales
              where usuario_id = new.usuario_id and materia_id = new.materia_id and id <> new.id
                and not cursada_anterior and tipo = 'final' and nota >= 2) then
    raise exception 'Esta materia ya tiene una nota aprobada en esta cursada. Corregí esa en lugar de cargar otra.'
      using errcode = 'P0001', hint = 'ya_aprobada';
  end if;
  return new;
end;
$$;
-- Corre después de examenes_finales_origen (los disparadores van en orden alfabético): así las filas de un APK viejo
-- que se importan sin decir el origen ya llegan marcadas como 'extracto'.
drop trigger if exists examenes_finales_aprobacion_unica on public.examenes_finales;
drop trigger if exists examenes_finales_z_aprobacion_unica on public.examenes_finales;
create trigger examenes_finales_z_aprobacion_unica before insert or update on public.examenes_finales
  for each row execute function public.examenes_finales_aprobacion_unica();

-- Aprobar saca el "resultado pendiente" de la misma cursada: ya no se espera ninguna nota.
create or replace function public.examenes_finales_sin_pendientes()
returns trigger language plpgsql set search_path = public as $$
begin
  if not new.cursada_anterior and new.tipo = 'final' and new.nota >= 2 then
    delete from public.examenes_finales
     where usuario_id = new.usuario_id and materia_id = new.materia_id and id <> new.id
       and not cursada_anterior and tipo = 'pendiente';
  end if;
  return null;
end;
$$;
drop trigger if exists examenes_finales_sin_pendientes on public.examenes_finales;
create trigger examenes_finales_sin_pendientes after insert or update on public.examenes_finales
  for each row execute function public.examenes_finales_sin_pendientes();

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261225020000_estado_materia_y_aprobacion_unica';
  end if;
end $control$;
