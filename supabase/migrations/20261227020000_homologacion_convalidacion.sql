-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261227020000_homologacion_convalidacion';
    if hay then
      raise exception 'La migración 20261227020000_homologacion_convalidacion es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Homologación y convalidación por separado (2026-12-26).
--  * homologación: materias aprobadas en otro plan de la carrera o en otra carrera de la FCQ.
--  * convalidación: materias aprobadas en otra facultad o universidad.
-- Las filas que ya existen (carga oficial 2008 a 2018) quedan como homologación.
-- En una convalidación, "plan_origen" guarda de dónde viene (facultad o carrera de origen), por eso
-- el largo máximo sube a 80. Se puede ejecutar más de una vez. Requiere 20261222080000_homologaciones.sql y 20261222090000_asistente_reglamentos.sql.

alter table public.homologaciones add column if not exists tipo text not null default 'homologacion';
alter table public.homologaciones drop constraint if exists homologaciones_tipo_check;
alter table public.homologaciones add constraint homologaciones_tipo_check check (tipo in ('homologacion', 'convalidacion'));

alter table public.homologaciones drop constraint if exists homologaciones_plan_origen_check;
alter table public.homologaciones add constraint homologaciones_plan_origen_check check (char_length(plan_origen) between 1 and 80);

create index if not exists homologaciones_tipo_idx on public.homologaciones (tipo, carrera, orden);


-- Curie (asistente_buscar) lee esta tabla: la función ya existe, así que se le agrega el tipo con un reemplazo
-- de texto sobre su propia definición (no se copia entera, para no pisar cambios de otras migraciones).
--  * La rama de homologaciones y el aviso "2018 a 2026 no publicado" miran solo tipo = 'homologacion':
--    una convalidación guarda en plan_origen una facultad, no un plan, y no debe contar como plan.
--  * Una rama nueva responde por las convalidaciones, con su propio título.
-- Si el texto de la función cambió y no se puede aplicar el reemplazo, la migración falla a propósito.
do $parche$
declare
  d text;
  nuevo text;
  marca text := 'h.tipo = ''homologacion''';
  rama text := $r$    union all
    -- Convalidaciones (materias de otra facultad o universidad; las carga el panel)
    select 'Convalidación de materias, carrera ' || coalesce(ca.nombre, h.carrera) || ': ' || h.plan_origen || ' a plan ' || h.plan_destino, null,
      format('Convalidación de materias aprobadas en otra facultad o universidad, carrera %s: la materia "%s" de %s se reconoce en el plan %s como "%s".%s Fuente: %s.',
        coalesce(ca.nombre, h.carrera), h.materia_origen, h.plan_origen, h.plan_destino, h.materia_destino,
        case when h.nota is not null then ' ' || h.nota else '' end, h.fuente),
      null::uuid, 'hom', 0
    from public.homologaciones h left join public.carreras ca on upper(ca.sigla) = upper(h.carrera)
    where h.publicado and h.tipo = 'convalidacion' and v_hom
$r$;
begin
  select pg_get_functiondef('public.asistente_buscar(text, integer)'::regprocedure) into d;
  if position(marca in d) > 0 then
    return; -- ya aplicado
  end if;
  nuevo := d;
  nuevo := replace(nuevo, E'left join public.carreras ca on upper(ca.sigla) = upper(h.carrera)\n    where h.publicado and v_hom\n',
                          E'left join public.carreras ca on upper(ca.sigla) = upper(h.carrera)\n    where h.publicado and ' || marca || E' and v_hom\n');
  nuevo := replace(nuevo, 'where ca.activa and not exists (select 1 from public.homologaciones h where h.publicado and upper(h.carrera)',
                          'where ca.activa and not exists (select 1 from public.homologaciones h where h.publicado and ' || marca || ' and upper(h.carrera)');
  nuevo := replace(nuevo, E'exists (select 1 from public.homologaciones h where h.publicado\n                    and regexp_replace',
                          E'exists (select 1 from public.homologaciones h where h.publicado and ' || marca || E'\n                    and regexp_replace');
  nuevo := replace(nuevo, E'    union all\n    -- Mientras la FCQ no publique', rama || E'    union all\n    -- Mientras la FCQ no publique');
  if (length(nuevo) - length(replace(nuevo, marca, ''))) / length(marca) <> 3
     or position('h.tipo = ''convalidacion''' in nuevo) = 0 then
    raise exception 'asistente_buscar cambió y no se pudo agregar el tipo de homologación: revisá el parche de esta migración';
  end if;
  execute nuevo;
end $parche$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261227020000_homologacion_convalidacion';
  end if;
end $control$;
