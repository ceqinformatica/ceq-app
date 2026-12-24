-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261228020000_curie_calendario_vence';
    if hay then
      raise exception 'La migración 20261228020000_curie_calendario_vence es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- "¿Cuándo vence mi firma?" no pregunta por el calendario: la palabra "vence" activaba la búsqueda de fechas y ponía primero
-- los vencimientos de cuotas. Se la saca de la lista de palabras que activan el calendario (siguen "inscripci", "plazo", "cierre"…).
-- Parcha la función instalada; si ya no tiene la palabra no hace nada. Requiere 20261228010000_curie_calendario.sql.
do $vence$
declare
  v_def text;
  v_ref constant text := '|plazo|vence|cierre|';
begin
  v_def := pg_get_functiondef('public.asistente_buscar(text, integer)'::regprocedure);
  if position('v_cal boolean' in v_def) = 0 then
    raise exception 'asistente_buscar no tiene el calendario: aplicá antes 20261228010000_curie_calendario.sql.';
  end if;
  if position(v_ref in v_def) = 0 then
    return;
  end if;
  v_def := replace(v_def, v_ref, '|plazo|cierre|');
  execute v_def;
end $vence$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261228020000_curie_calendario_vence';
  end if;
end $control$;
