-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261226010000_borrar_historial_notificaciones';
    if hay then
      raise exception 'La migración 20261226010000_borrar_historial_notificaciones es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Borrar el historial de notificaciones desde el panel.
-- Lo que ya llegó a los celulares no se toca: se saca solo el registro del panel.
-- Ojo con las notificaciones de AVISOS: la fila enviada es la que evita que editar el aviso
-- vuelva a mandar la notificación a todos. Por eso esas no se borran: se ocultan (oculta = true).
-- Las de mensajes y fechas oficiales sí se borran, y también las de avisos cancelados. Las programadas (pendientes) no se tocan.
-- Se puede ejecutar más de una vez.
alter table public.notificaciones add column if not exists oculta boolean not null default false;
-- Por si algún aviso republicado quedó pendiente y oculto: tiene que verse.
update public.notificaciones set oculta = false where estado = 'pendiente' and oculta;

-- Borrar a mano por la API ya no puede sacar la fila de un aviso (reenviaría la notificación al editarlo).
drop policy if exists "admin borra notificaciones" on public.notificaciones;
create policy "admin borra notificaciones" on public.notificaciones for delete to authenticated
  using ((select public.es_admin()) and usuario_id is null and (tipo <> 'aviso' or estado = 'cancelada'));

-- p_ids nulo = todo el historial (lo que ya salió, se canceló o falló). Devuelve cuántas quitó del panel.
create or replace function public.borrar_historial_notificaciones(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = public as $f$
declare a integer; b integer;
begin
  if not (select public.es_admin()) then
    raise exception 'Solo la administración puede hacer esto.';
  end if;
  -- Avisos ya enviados (o sin destinatarios/error): se ocultan. Las canceladas sí se borran: al republicar
  -- el aviso se crea una fila nueva y no hay nada que reenviar.
  update public.notificaciones set oculta = true
  where usuario_id is null and estado not in ('pendiente', 'cancelada') and tipo = 'aviso' and not oculta
    and (p_ids is null or id = any(p_ids));
  get diagnostics a = row_count;
  delete from public.notificaciones
  where usuario_id is null and estado <> 'pendiente' and (tipo <> 'aviso' or estado = 'cancelada')
    and (p_ids is null or id = any(p_ids));
  get diagnostics b = row_count;
  return a + b;
end $f$;
revoke execute on function public.borrar_historial_notificaciones(uuid[]) from public, anon;
grant execute on function public.borrar_historial_notificaciones(uuid[]) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261226010000_borrar_historial_notificaciones';
  end if;
end $control$;
