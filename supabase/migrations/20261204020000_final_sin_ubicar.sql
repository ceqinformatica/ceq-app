-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261204020000_final_sin_ubicar';
    if hay then
      raise exception 'La migración 20261204020000_final_sin_ubicar es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- "No recuerdo el llamado" (2026-12-04): un final con nota puede guardarse sin
-- semestre ni llamado (queda "sin ubicar", cuenta en el promedio pero no gasta
-- un llamado hasta que se ubique). Solo cambia guardar_final. Es re-ejecutable.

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

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261204020000_final_sin_ubicar';
  end if;
end $control$;
