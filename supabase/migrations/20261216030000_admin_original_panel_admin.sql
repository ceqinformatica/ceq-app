-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261216030000_admin_original_panel_admin';
    if hay then
      raise exception 'La migración 20261216030000_admin_original_panel_admin es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Solo un admin original puede quitarle el rol a otro admin.
--  * Admin original: su correo está en public.admins_por_correo (la lista
--    que se carga a mano desde el SQL Editor) y lo tiene confirmado. Es el
--    mismo criterio con el que la base da el rol de admin al crear la cuenta.
--  * Un admin que entró por invitación, o al que otro admin le dio el rol
--    desde la ficha, sigue pudiendo hacer todo lo demás del panel (también
--    invitar), pero no puede bajar a otro admin a estudiante ni a validador.
--  * Se frena en la base, no solo en la pantalla: en cambiar_rol() y en el
--    disparador que protege perfiles.rol (por si alguien edita la fila
--    directo con la API).
--  * Si algún día no queda ningún admin original, nadie puede quitar admins
--    desde la app: se arregla cargando el correo en admins_por_correo desde
--    el SQL Editor.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

-- ¿La cuenta de esta sesión es admin original?
create or replace function public.es_admin_original()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.perfiles p
      join auth.users u on u.id = p.id
      join public.admins_por_correo a on a.email = lower(u.email)
     where p.id = auth.uid() and p.rol = 'admin' and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.es_admin_original() from public, anon;
grant execute on function public.es_admin_original() to authenticated;

-- Para el panel: qué cuentas admin son originales (solo lo ve un admin).
create or replace function public.listar_admins_originales()
returns table (id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  return query
    select p.id
      from public.perfiles p
      join auth.users u on u.id = p.id
      join public.admins_por_correo a on a.email = lower(u.email)
     where p.rol = 'admin' and u.email_confirmed_at is not null;
end;
$$;
revoke all on function public.listar_admins_originales() from public, anon;
grant execute on function public.listar_admins_originales() to authenticated;

create or replace function public.cambiar_rol(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  if p_rol not in ('estudiante', 'validador', 'admin') then raise exception 'Rol inválido'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés cambiar tu propio rol'; end if;
  -- Serializa los cambios de rol: dos admins que se degradan a la vez no pueden dejar el panel sin admin.
  perform 1 from public.perfiles where rol = 'admin' for update;
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  if p_rol <> 'admin'
     and exists (select 1 from public.perfiles where id = p_usuario and rol = 'admin')
     and not public.es_admin_original() then
    raise exception 'Solo un admin original puede quitarle el rol a otro admin';
  end if;
  update public.perfiles set rol = p_rol::public.rol_usuario where id = p_usuario;
  if not found then raise exception 'No existe esa cuenta'; end if;
end $$;
revoke all on function public.cambiar_rol(uuid, text) from public, anon;
grant execute on function public.cambiar_rol(uuid, text) to authenticated;

-- Desde la app (anon / authenticated) nadie que no sea admin cambia roles, y
-- solo un admin original le saca el rol de admin a otra cuenta. Desde el SQL
-- Editor (sin sesión de app) se sigue pudiendo todo, para arreglar a mano.
create or replace function public.proteger_rol()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.rol is distinct from old.rol and current_user in ('authenticated', 'anon') then
    if not public.es_admin() then
      raise exception 'Solo un admin puede cambiar roles';
    end if;
    if old.rol = 'admin' and old.id <> auth.uid() and not public.es_admin_original() then
      raise exception 'Solo un admin original puede quitarle el rol a otro admin';
    end if;
  end if;
  return new;
end;
$$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261216030000_admin_original_panel_admin';
  end if;
end $control$;
