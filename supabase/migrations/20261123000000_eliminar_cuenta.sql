-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261123000000_eliminar_cuenta';
    if hay then
      raise exception 'La migración 20261123000000_eliminar_cuenta es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Borrar mi cuenta desde la app (requisito de Google Play).
-- Borra al usuario de auth.users; todas sus tablas personales tienen
-- "on delete cascade" (perfil, materias, notas, agenda, finales,
-- celulares, notificaciones), y lo anónimo o compartido (sugerencias,
-- votos, avisos que creó un admin) queda con usuario nulo.
-- Solo puede borrarse a sí mismo: no recibe ningún id.
create or replace function public.eliminar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null then
    raise exception 'Tenés que iniciar sesión para borrar tu cuenta.';
  end if;
  delete from auth.users where id = yo;
end $$;

revoke all on function public.eliminar_mi_cuenta() from public, anon;
grant execute on function public.eliminar_mi_cuenta() to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261123000000_eliminar_cuenta';
  end if;
end $control$;
