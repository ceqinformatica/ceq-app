-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261204030000_catalogo_editable';
    if hay then
      raise exception 'La migración 20261204030000_catalogo_editable es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Panel de administración "todo editable":
--  * materias: horas por tipo (teoría / resolución de problemas / práctica) y notas.
--  * reglas_firma: peso del laboratorio en el promedio de firma.
--  * reglamento_ajustes: números del reglamento que estaban fijos en el código.
--  * materia_en_uso(): cuántos estudiantes tienen cargada una materia (para avisar antes de borrarla).
-- Se puede ejecutar más de una vez. Las escrituras de materias, planes, carreras,
-- correlativas, optativas y reglas de firma ya las permite la política
-- "admin edita ..." de la migración inicial.

alter table public.materias
  add column if not exists horas_teoria smallint check (horas_teoria >= 0),
  add column if not exists horas_rp     smallint check (horas_rp >= 0),
  add column if not exists horas_lab    smallint check (horas_lab >= 0),
  add column if not exists notas        text;

alter table public.reglas_firma
  add column if not exists peso_lab_promedio numeric(5,2) check (peso_lab_promedio between 0 and 100);

-- Una sola fila (id = true).
create table if not exists public.reglamento_ajustes (
  id                    boolean primary key default true check (id),
  -- Art. 46: recuperación para quien tiene la teoría entre "desde" y el mínimo.
  recuperacion_desde    numeric(5,2) not null default 30 check (recuperacion_desde between 0 and 100),
  recuperacion_minimo   numeric(5,2) not null default 60 check (recuperacion_minimo between 0 and 100),
  -- Tras recuperar se pide PG >= este valor.
  pg_minimo_recuperado  numeric(5,2) not null default 50 check (pg_minimo_recuperado between 0 and 100),
  -- Art. 57: el final tiene que llegar a este porcentaje y CF = peso_firma % PG + peso_final % EF.
  final_minimo          numeric(5,2) not null default 60 check (final_minimo between 0 and 100),
  peso_firma            numeric(5,2) not null default 40 check (peso_firma between 0 and 100),
  peso_final            numeric(5,2) not null default 60 check (peso_final between 0 and 100),
  actualizado_en        timestamptz not null default now(),
  check (peso_firma + peso_final = 100)
);
insert into public.reglamento_ajustes (id) values (true) on conflict (id) do nothing;

alter table public.reglamento_ajustes enable row level security;
drop policy if exists "leer reglamento_ajustes" on public.reglamento_ajustes;
create policy "leer reglamento_ajustes" on public.reglamento_ajustes for select to authenticated using (true);
drop policy if exists "admin edita reglamento_ajustes" on public.reglamento_ajustes;
drop policy if exists "admin inserta reglamento_ajustes" on public.reglamento_ajustes;
drop policy if exists "admin modifica reglamento_ajustes" on public.reglamento_ajustes;
create policy "admin inserta reglamento_ajustes" on public.reglamento_ajustes for insert to authenticated
  with check ((select public.es_admin()));
create policy "admin modifica reglamento_ajustes" on public.reglamento_ajustes for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create or replace function public.reglamento_ajustes_actualizado()
returns trigger language plpgsql set search_path = public as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;
drop trigger if exists reglamento_ajustes_actualizado on public.reglamento_ajustes;
create trigger reglamento_ajustes_actualizado before update on public.reglamento_ajustes
  for each row execute function public.reglamento_ajustes_actualizado();

-- Cuántos estudiantes tienen algo cargado en una materia. Solo admin.
create or replace function public.materia_en_uso(p_materia uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo una cuenta de administración puede consultar esto';
  end if;
  return (
    select count(distinct u) from (
      select usuario_id as u from public.materias_estudiante where materia_id = p_materia
      union select usuario_id from public.evaluaciones where materia_id = p_materia
      union select usuario_id from public.horario where materia_id = p_materia
      union select usuario_id from public.asistencias where materia_id = p_materia
      union select usuario_id from public.examenes_finales where materia_id = p_materia
    ) x
  );
end;
$$;
revoke all on function public.materia_en_uso(uuid) from public, anon;
grant execute on function public.materia_en_uso(uuid) to authenticated;

-- Guarda una materia con sus correlativas y su regla de firma propia en una
-- sola transacción (si algo falla no queda a medias). Solo admin.
--   p_materia: {plan_id, nombre, codigo, semestre, horas, creditos, tiene_laboratorio,
--               grupo_optativa_id, orden, horas_teoria, horas_rp, horas_lab, notas}
--   p_pre:     [{requiere_id, tipo}]  (tipo: 'firmada' | 'aprobada')
--   p_regla:   null = usa la regla del plan; o {minimo_teoria, minimo_laboratorio,
--              minimo_asistencia, minimo_asistencia_lab, modo_laboratorio,
--              peso_laboratorio, peso_lab_promedio, notas}
create or replace function public.guardar_materia_admin(p_id uuid, p_materia jsonb, p_pre jsonb, p_regla jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_plan uuid := (p_materia->>'plan_id')::uuid;
  v_ciclo boolean;
begin
  if not public.es_admin() then
    raise exception 'Solo una cuenta de administración puede editar materias';
  end if;
  if coalesce(trim(p_materia->>'nombre'), '') = '' then
    raise exception 'La materia necesita un nombre';
  end if;
  if p_id is not null and not exists (select 1 from public.materias where id = p_id and plan_id = v_plan) then
    raise exception 'Esa materia no pertenece a este plan';
  end if;

  insert into public.materias (id, plan_id, codigo, nombre, semestre, horas, creditos, tiene_laboratorio,
                               grupo_optativa_id, orden, horas_teoria, horas_rp, horas_lab, notas)
  values (v_id, v_plan, nullif(trim(p_materia->>'codigo'), ''), trim(p_materia->>'nombre'),
          (p_materia->>'semestre')::smallint, (p_materia->>'horas')::smallint, (p_materia->>'creditos')::numeric,
          coalesce((p_materia->>'tiene_laboratorio')::boolean, false),
          (p_materia->>'grupo_optativa_id')::uuid, coalesce((p_materia->>'orden')::smallint, 0),
          (p_materia->>'horas_teoria')::smallint, (p_materia->>'horas_rp')::smallint,
          (p_materia->>'horas_lab')::smallint, nullif(trim(p_materia->>'notas'), ''))
  on conflict (id) do update set
    codigo = excluded.codigo, nombre = excluded.nombre, semestre = excluded.semestre, horas = excluded.horas,
    creditos = excluded.creditos, tiene_laboratorio = excluded.tiene_laboratorio,
    grupo_optativa_id = excluded.grupo_optativa_id, orden = excluded.orden,
    horas_teoria = excluded.horas_teoria, horas_rp = excluded.horas_rp, horas_lab = excluded.horas_lab,
    notas = excluded.notas;

  if p_pre is not null then
    delete from public.prerrequisitos where materia_id = v_id;
    insert into public.prerrequisitos (materia_id, requiere_id, tipo)
    select v_id, (x->>'requiere_id')::uuid, coalesce(x->>'tipo', 'aprobada')::public.requisito_tipo
    from jsonb_array_elements(p_pre) x
    where (x->>'requiere_id')::uuid <> v_id
      and exists (select 1 from public.materias m where m.id = (x->>'requiere_id')::uuid and m.plan_id = v_plan)
    on conflict do nothing;

    -- Una correlativa no puede cerrar un ciclo (A pide B y B pide A, directa o indirectamente).
    with recursive alcanza(id) as (
      select requiere_id from public.prerrequisitos where materia_id = v_id
      union
      select p.requiere_id from public.prerrequisitos p join alcanza a on p.materia_id = a.id
    )
    select exists (select 1 from alcanza where id = v_id) into v_ciclo;
    if v_ciclo then
      raise exception 'Esas correlativas se piden entre sí (ciclo): revisalas';
    end if;
  end if;

  if p_regla is null then
    delete from public.reglas_firma where materia_id = v_id;
  else
    insert into public.reglas_firma (plan_id, materia_id, minimo_teoria, minimo_laboratorio, minimo_asistencia,
                                     minimo_asistencia_lab, modo_laboratorio, peso_laboratorio, peso_lab_promedio, notas)
    values (v_plan, v_id, (p_regla->>'minimo_teoria')::numeric, (p_regla->>'minimo_laboratorio')::numeric,
            (p_regla->>'minimo_asistencia')::numeric, (p_regla->>'minimo_asistencia_lab')::numeric,
            coalesce(p_regla->>'modo_laboratorio', 'separado'), (p_regla->>'peso_laboratorio')::numeric,
            (p_regla->>'peso_lab_promedio')::numeric, nullif(trim(p_regla->>'notas'), ''))
    on conflict (materia_id) where materia_id is not null do update set
      minimo_teoria = excluded.minimo_teoria, minimo_laboratorio = excluded.minimo_laboratorio,
      minimo_asistencia = excluded.minimo_asistencia, minimo_asistencia_lab = excluded.minimo_asistencia_lab,
      modo_laboratorio = excluded.modo_laboratorio, peso_laboratorio = excluded.peso_laboratorio,
      peso_lab_promedio = excluded.peso_lab_promedio, notas = excluded.notas;
  end if;
  return v_id;
end;
$$;
revoke all on function public.guardar_materia_admin(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.guardar_materia_admin(uuid, jsonb, jsonb, jsonb) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261204030000_catalogo_editable';
  end if;
end $control$;
