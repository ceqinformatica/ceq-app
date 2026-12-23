-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261227020000_contactos_seccion_asistente';
    if hay then
      raise exception 'La migración 20261227020000_contactos_seccion_asistente es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Curie conoce la sección de cada contacto ("Finanzas", "Consejo Superior Universitario"…).
-- En vez de copiar entera la función del asistente (y pisar lo que otros cambios le hayan
-- sumado), se toma la versión que esté instalada y se le agrega solo la línea de la sección.
-- Si la función ya la tiene no hace nada; si la línea de referencia cambió, se frena con un
-- error claro en vez de dejarla a medias. Se puede ejecutar más de una vez.
-- Requiere 20261222090000_asistente_reglamentos.sql.
do $seccion$
declare
  v_def text;
  v_ref constant text := $r$nullif('Cargo: ' || coalesce(e->>'cargo', ''), 'Cargo: '),$r$;
  v_nuevo constant text := $r$nullif('Cargo: ' || coalesce(e->>'cargo', ''), 'Cargo: '), nullif('Sección: ' || coalesce(e->>'seccion', ''), 'Sección: '),$r$;
begin
  v_def := pg_get_functiondef('public.asistente_buscar(text, integer)'::regprocedure);
  if position('Sección: ' in v_def) > 0 then
    return;
  end if;
  if position(v_ref in v_def) = 0 then
    raise exception 'No se encontró la línea del cargo en asistente_buscar: revisá la función antes de aplicar esta migración.';
  end if;
  execute replace(v_def, v_ref, v_nuevo);
end $seccion$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261227020000_contactos_seccion_asistente';
  end if;
end $control$;
