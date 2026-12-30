-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231060000_avisos_de_todas_las_carreras';
    if hay then
      raise exception 'La migración 20261231060000_avisos_de_todas_las_carreras es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Avisos y recordatorios de TODAS las carreras de la lista (pedido de Josie, 30/12/2026).
-- Va después de 20261231050000_varias_carreras (tabla carreras_estudiante).
--
-- Antes todo miraba solo la carrera que la persona tiene a la vista (perfiles.carrera_id / plan_id). Ahora:
--   * Un aviso o una ventana del CEQ para una carrera lo ve quien tiene esa carrera a la vista o en su lista.
--   * Una notificación dirigida a una carrera o a un plan le llega a quien la tiene a la vista o en su lista.
--   * El recordatorio de una clase de otra carrera de la lista se avisa (antes se descartaba por ser de otro plan).
--   * "A cuántos celulares llegaría" del panel cuenta igual.
-- Las funciones procesar_notificaciones y encolar_recordatorios_clases las reescribieron varias migraciones
-- (y ramas todavía sin unir): en vez de copiar una versión y pisar las otras, se parte de la que esté
-- instalada en este momento y se cambian solo las condiciones de carrera y plan.
-- Se puede ejecutar más de una vez.

-- Las carreras de una persona: la que tiene a la vista y las de su lista.
create or replace function public.mis_carreras()
returns setof uuid language sql stable security definer set search_path = public as $$
  select carrera_id from public.perfiles where id = auth.uid() and carrera_id is not null
  union
  select carrera_id from public.carreras_estudiante where usuario_id = auth.uid();
$$;
revoke execute on function public.mis_carreras() from public, anon;
grant execute on function public.mis_carreras() to authenticated;

drop policy if exists "leer avisos" on public.avisos;
create policy "leer avisos" on public.avisos for select to authenticated
  using (
    (select public.es_admin())
    or (publicado and publicar_en <= now() and (carrera_id is null or carrera_id in (select public.mis_carreras())))
  );

drop policy if exists "ver ventanas" on public.ventanas;
create policy "ver ventanas" on public.ventanas for select to authenticated
  using (
    (select public.es_admin())
    or (activa and desde <= now() and (hasta is null or hasta > now())
        and (carrera_id is null or carrera_id in (select public.mis_carreras())))
  );

create or replace function public.alcance_notificacion(p_carrera uuid default null)
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo para administradores';
  end if;
  return (
    select count(distinct d.token)::int
    from public.dispositivos d join public.perfiles p on p.id = d.usuario_id
    where p.notif_avisos
      and (p_carrera is null or p.carrera_id = p_carrera
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.carrera_id = p_carrera))
  );
end;
$$;
revoke execute on function public.alcance_notificacion(uuid) from public, anon;
grant execute on function public.alcance_notificacion(uuid) to authenticated;

-- Cambia las condiciones dentro de la versión instalada de una función. Si ya está cambiada, no hace nada;
-- si no encuentra el texto esperado, frena (alguien la reescribió: hay que revisarla a mano).
do $parche$
declare
  def text;
  nuevo text;
begin
  def := pg_get_functiondef('public.procesar_notificaciones()'::regprocedure);
  if position('carreras_estudiante' in def) = 0 then
    nuevo := replace(def,
      'and (n.carrera_id is null or p.carrera_id = n.carrera_id)',
      'and (n.carrera_id is null or p.carrera_id = n.carrera_id or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.carrera_id = n.carrera_id))');
    -- Las dos condiciones tienen que haber cambiado: con una sola quedaría a medias y no se volvería a corregir.
    if position('ce.carrera_id = n.carrera_id' in nuevo) = 0 or nuevo = def then
      raise exception 'procesar_notificaciones cambió y no se pudo adaptar sola: revisar la condición de carrera a mano.';
    end if;
    def := nuevo;
    nuevo := replace(def,
      'and (n.plan_id is null or p.plan_id = n.plan_id)',
      'and (n.plan_id is null or p.plan_id = n.plan_id or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.plan_id = n.plan_id))');
    if position('ce.plan_id = n.plan_id' in nuevo) = 0 then
      raise exception 'procesar_notificaciones cambió y no se pudo adaptar sola: revisar la condición de plan a mano.';
    end if;
    execute nuevo;
  end if;

  def := pg_get_functiondef('public.encolar_recordatorios_clases(timestamptz)'::regprocedure);
  if position('carreras_estudiante' in def) = 0 then
    nuevo := replace(def,
      'and p.plan_id is not null and m.plan_id <> p.plan_id)',
      'and p.plan_id is not null and m.plan_id <> p.plan_id
                        and not exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.plan_id = m.plan_id))');
    if nuevo = def then
      raise exception 'encolar_recordatorios_clases cambió y no se pudo adaptar sola: revisar la condición del plan a mano.';
    end if;
    execute nuevo;
  end if;
end
$parche$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231060000_avisos_de_todas_las_carreras';
  end if;
end $control$;
