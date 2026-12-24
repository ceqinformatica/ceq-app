-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261228020000_curie_calendario_ajuste';
    if hay then
      raise exception 'La migración 20261228020000_curie_calendario_ajuste es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- "¿Cuándo vence mi firma?" no pregunta por el calendario, pero "cuándo" lo activaba y ponía primero los vencimientos de cuotas.
-- Se excluye ese caso (habla de vencer y de la firma, sin nombrar cuota, arancel o calendario). Además "¿hasta cuándo me puedo
-- inscribir?" no traía las fechas: el diccionario deja "inscribir" como "inscrib" e "inscripción" como "inscripcion", y nunca coincidían;
-- ahora las filas de inscripción también se indexan como "inscribir" cuando la pregunta usa ese verbo. Parcha la función instalada; si ya está parchada no hace nada.
-- Requiere 20261228010000_curie_calendario.sql.
do $vence$
declare
  v_def text;
  v_ref constant text := $r$|proxim)';$r$;
  v_new constant text := $r$|proxim)'
    and not (v_nq ~ '\mvenc' and v_nq ~ '\mfirmas?\M' and v_nq !~ '\m(cuota|arancel|calendario)');$r$;
  v_ins_ref constant text := $r$then ' correlativas plan de estudios' else '' end)$r$;
  v_ins_new constant text := $r$then ' correlativas plan de estudios' when v.k = 'cal' and v_nq ~ '\minscrib' and v.c ~* 'inscripci' then ' inscribir' else '' end)$r$;
begin
  v_def := pg_get_functiondef('public.asistente_buscar(text, integer)'::regprocedure);
  if position('v_cal boolean' in v_def) = 0 then
    raise exception 'asistente_buscar no tiene el calendario: aplicá antes 20261228010000_curie_calendario.sql.';
  end if;
  if position('\mfirmas?' in v_def) > 0 then
    return;
  end if;
  if position(v_ref in v_def) = 0 or position(v_ins_ref in v_def) = 0 then
    raise exception 'asistente_buscar cambió: no se encontró la línea de v_cal. Revisá la función antes de aplicar esta migración.';
  end if;
  v_def := replace(v_def, v_ref, v_new);
  v_def := replace(v_def, v_ins_ref, v_ins_new);
  execute v_def;
end $vence$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261228020000_curie_calendario_ajuste';
  end if;
end $control$;
