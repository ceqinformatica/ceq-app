-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261227010000_recorrido_editable_admin_original';
    if hay then
      raise exception 'La migración 20261227010000_recorrido_editable_admin_original es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Recorrido de bienvenida armado desde el editor web: se guarda en textos_app con
-- la clave 'recorrido_pasos' (la clave ya entra en el formato permitido). Esa clave
-- solo la escribe un admin ORIGINAL: el control está acá, en la base, porque el
-- editor web queda publicado y cualquiera podría saltear lo que diga la página.
-- Las demás claves de textos_app siguen como antes (cualquier admin).
-- Se puede ejecutar más de una vez.
drop policy if exists "recorrido_pasos solo admin original (insert)" on public.textos_app;
drop policy if exists "recorrido_pasos solo admin original (update)" on public.textos_app;
drop policy if exists "recorrido_pasos solo admin original (delete)" on public.textos_app;

create policy "recorrido_pasos solo admin original (insert)" on public.textos_app as restrictive for insert to authenticated
  with check (clave <> 'recorrido_pasos' or (select public.es_admin_original()));
create policy "recorrido_pasos solo admin original (update)" on public.textos_app as restrictive for update to authenticated
  using (clave <> 'recorrido_pasos' or (select public.es_admin_original()))
  with check (clave <> 'recorrido_pasos' or (select public.es_admin_original()));
create policy "recorrido_pasos solo admin original (delete)" on public.textos_app as restrictive for delete to authenticated
  using (clave <> 'recorrido_pasos' or (select public.es_admin_original()));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261227010000_recorrido_editable_admin_original';
  end if;
end $control$;
