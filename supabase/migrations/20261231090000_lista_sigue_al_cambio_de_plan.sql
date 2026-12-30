-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231090000_lista_sigue_al_cambio_de_plan';
    if hay then
      raise exception 'La migración 20261231090000_lista_sigue_al_cambio_de_plan es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Arreglos de llevar dos carreras (auditoría del 30/12/2026, M1 y M2).
-- Va después de 20261231060000_avisos_de_todas_las_carreras.
-- Se puede ejecutar más de una vez.

-- M1. La lista de carreras sigue al perfil, aunque el cambio venga de una app que no conoce la lista (la 0.1.296
-- cambia solo perfiles) o se corte la señal entre un guardado y el otro. Antes quedaba la carrera vieja y
-- seguían llegando sus avisos.
--   * El plan nuevo ya está en la lista: es pasar de una carrera a otra. No se toca nada.
--   * El plan nuevo no está: es "Cambiar carrera o plan". La fila del plan anterior pasa a ser la del nuevo.
-- La carrera sale del plan y no del perfil, para que un perfil con la carrera mal puesta no trabe el guardado.
create or replace function public.lista_sigue_al_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.plan_id is null or new.plan_id is null or new.plan_id = old.plan_id then
    return null;
  end if;
  if exists (select 1 from public.carreras_estudiante where usuario_id = new.id and plan_id = new.plan_id) then
    return null;
  end if;
  update public.carreras_estudiante ce
     set plan_id = pl.id, carrera_id = pl.carrera_id
    from public.planes pl
   where ce.usuario_id = new.id and ce.plan_id = old.plan_id and pl.id = new.plan_id;
  return null;
end;
$$;
revoke execute on function public.lista_sigue_al_perfil() from public, anon, authenticated;
drop trigger if exists lista_sigue_al_perfil on public.perfiles;
create trigger lista_sigue_al_perfil after update of plan_id on public.perfiles
  for each row execute function public.lista_sigue_al_perfil();

-- M2. La notificación dirigida a una carrera dice cuál es, para que la app abra esa y no la que está a la vista
-- ("Ya está el horario de finales de Farmacia" abría los finales de Química). Las apps viejas ignoran el dato.
-- Como en 20261231060000: se parte de la función instalada y se cambia solo eso, para no pisar otras versiones.
do $parche$
declare
  def text;
  nuevo text;
begin
  def := pg_get_functiondef('public.procesar_notificaciones()'::regprocedure);
  if position('n.carrera_id)) order by u.ord' in def) = 0 then
    nuevo := replace(def,
      $a$'data', jsonb_build_object('ruta', n.ruta)) order by u.ord$a$,
      $b$'data', jsonb_build_object('ruta', n.ruta, 'carrera', n.carrera_id)) order by u.ord$b$);
    -- El reenvío de un lote rechazado arma el mensaje aparte: tiene que decir lo mismo.
    nuevo := replace(nuevo,
      $a$'data', jsonb_build_object('ruta', noti.ruta)) order by u.ord$a$,
      $b$'data', jsonb_build_object('ruta', noti.ruta, 'carrera', noti.carrera_id)) order by u.ord$b$);
    if position('n.carrera_id)) order by u.ord' in nuevo) = 0 or position('noti.carrera_id)) order by u.ord' in nuevo) = 0 then
      raise exception 'procesar_notificaciones cambió y no se pudo adaptar sola: revisar los datos del mensaje a mano.';
    end if;
    execute nuevo;
  end if;
end
$parche$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231090000_lista_sigue_al_cambio_de_plan';
  end if;
end $control$;
