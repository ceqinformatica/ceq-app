-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261205020000_roles_y_textos_carnet';
    if hay then
      raise exception 'La migración 20261205020000_roles_y_textos_carnet es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Panel admin (2026-12-05):
--  * cambiar_rol(): el admin da o quita el rol de administración / validador
--    de carnets desde la ficha del estudiante, sin tocar la base a mano.
--    No puede cambiar su propio rol (así nunca se queda sin admins).
--  * textos_app admite la clave 'carnet' (texto que explica el costo del carnet).
-- Se puede ejecutar más de una vez.

create or replace function public.cambiar_rol(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  if p_rol not in ('estudiante', 'validador', 'admin') then raise exception 'Rol inválido'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés cambiar tu propio rol'; end if;
  -- Serializa los cambios de rol: dos admins que se degradan a la vez no pueden dejar el panel sin admin.
  perform 1 from public.perfiles where rol = 'admin' for update;
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  update public.perfiles set rol = p_rol::public.rol_usuario where id = p_usuario;
  if not found then raise exception 'No existe esa cuenta'; end if;
end $$;
revoke all on function public.cambiar_rol(uuid, text) from public, anon;
grant execute on function public.cambiar_rol(uuid, text) to authenticated;

alter table public.textos_app drop constraint if exists textos_app_clave_check;
alter table public.textos_app add constraint textos_app_clave_check check (clave in ('glosario', 'recorrido', 'carnet'));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261205020000_roles_y_textos_carnet';
  end if;
end $control$;
