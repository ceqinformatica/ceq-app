-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261223020000_ajustes_app';
    if hay then
      raise exception 'La migración 20261223020000_ajustes_app es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Ajustes de la app (funciones que se muestran, textos de títulos, redes del CEQ):
-- se guardan en textos_app con la clave 'ajustes'. Para que las próximas claves
-- no pidan otra migración, la clave pasa a ser cualquier nombre corto en
-- minúsculas (solo un admin escribe; la app ignora lo que no conoce).
-- Se puede ejecutar más de una vez.
alter table public.textos_app drop constraint if exists textos_app_clave_check;
alter table public.textos_app add constraint textos_app_clave_check check (clave ~ '^[a-z][a-z0-9_]{1,39}$');

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261223020000_ajustes_app';
  end if;
end $control$;
