-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261228010000_curie_calendario';
    if hay then
      raise exception 'La migración 20261228010000_curie_calendario es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Curie conoce el calendario académico (clases, inscripciones, períodos de exámenes, aranceles, feriados…) que el CEQ
-- carga en el panel. Igual que con las secciones de contactos, no se copia la función entera: se toma la versión instalada
-- y se le agregan tres piezas. Si ya las tiene no hace nada; si cambió alguna línea de referencia se frena con un error claro.
-- Se puede ejecutar más de una vez. Requiere 20261222090000_asistente_reglamentos.sql y 20261123120000_calendario_academico.sql.
do $cal$
declare
  v_def text;
  v_decl_ref constant text := $r$  v_cont boolean;
$r$;
  v_decl_new constant text := $r$  v_cont boolean;
  v_cal boolean;
$r$;
  v_int_ref constant text := $r$  select coalesce(array_agg(distinct m[1]), '{}') into v_anios$r$;
  v_int_new constant text := $r$  v_cal := v_nq ~ '\m(calendario|fecha|cuando|inscripci|feriado|asueto|vacar|vacacion|receso|periodo|inicio de clases|fin de clases|comienz|empiez|termin|plazo|vence|cierre|proxim)';
  select coalesce(array_agg(distinct m[1]), '{}') into v_anios$r$;
  v_bloque_ref constant text := $r$    union all
    -- Plan de estudios: materias, nivel y correlativas$r$;
  v_bloque_new constant text := $r$    union all
    -- Calendario académico (lo carga el panel): fechas de clases, inscripciones, exámenes, aranceles y feriados
    select 'Calendario académico ' || c.anio || ': ' || c.titulo, null,
      'Calendario académico de la FCQ, fechas del año ' || c.anio || coalesce(', semestre ' || c.semestre, '') || ' (' || c.categoria || '): ' || c.titulo || ', ' ||
        case when c.desde = c.hasta then 'el ' || extract(day from c.desde)::int || ' de ' || (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from c.desde)::int] || ' de ' || extract(year from c.desde)::int
          else 'del ' || extract(day from c.desde)::int || ' de ' || (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from c.desde)::int] || ' de ' || extract(year from c.desde)::int ||
            ' al ' || extract(day from c.hasta)::int || ' de ' || (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from c.hasta)::int] || ' de ' || extract(year from c.hasta)::int end ||
        '.' || coalesce(' ' || c.detalle, ''),
      null::uuid, 'cal', 0
    from (select c0.*, row_number() over (partition by c0.categoria order by c0.desde, c0.hasta) as rn
          from public.calendario_academico c0
          where v_cal and (c0.categoria <> 'horarios' or v_nq ~ '(horario|anteproyecto)') and c0.hasta >= (now() at time zone 'America/Asuncion')::date) c where c.rn <= 3
    union all
    -- Plan de estudios: materias, nivel y correlativas$r$;
  v_ord_ref constant text := $r$  order by y.pri desc, y.na desc, y.n desc, y.nt desc, y.r desc$r$;
  v_ord_new constant text := $r$  order by (y.k = 'cal') desc, y.pri desc, y.na desc, y.n desc, y.nt desc, y.r desc$r$;
begin
  v_def := pg_get_functiondef('public.asistente_buscar(text, integer)'::regprocedure);
  if position('v_cal boolean' in v_def) > 0 then
    return;
  end if;
  if position(v_decl_ref in v_def) = 0 or position(v_int_ref in v_def) = 0 or position(v_bloque_ref in v_def) = 0 or position(v_ord_ref in v_def) = 0 then
    raise exception 'asistente_buscar cambió: no se encontró una de las líneas de referencia. Revisá la función antes de aplicar esta migración.';
  end if;
  v_def := replace(v_def, v_decl_ref, v_decl_new);
  v_def := replace(v_def, v_int_ref, v_int_new);
  v_def := replace(v_def, v_bloque_ref, v_bloque_new);
  -- Las fechas que coinciden con la pregunta van primero: si no, los pasajes del reglamento las dejan fuera del tope.
  v_def := replace(v_def, v_ord_ref, v_ord_new);
  execute v_def;
end $cal$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261228010000_curie_calendario';
  end if;
end $control$;
