-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261222010000_contactos_buzon';
    if hay then
      raise exception 'La migración 20261222010000_contactos_buzon es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Contactos del CEQ y de los representantes + link al buzón de la facultad:
-- se guardan en textos_app con la clave 'contactos' y los edita el panel
-- (misma seguridad que el resto: leen todos, solo un admin escribe).
-- Se puede ejecutar más de una vez.
alter table public.textos_app drop constraint if exists textos_app_clave_check;
alter table public.textos_app add constraint textos_app_clave_check check (clave in ('glosario', 'recorrido', 'carnet', 'contactos'));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261222010000_contactos_buzon';
  end if;
end $control$;
