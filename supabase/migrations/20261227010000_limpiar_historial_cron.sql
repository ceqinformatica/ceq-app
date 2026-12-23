-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261227010000_limpiar_historial_cron';
    if hay then
      raise exception 'La migración 20261227010000_limpiar_historial_cron es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Auditoría de la base (23/12): cron.job_run_details guarda una fila por cada corrida de cada cron y nunca se
-- purga. Con dos crons por minuto crece unos 0,4 MB por día (87.000 filas y 15 MB el 23/12, casi la mitad de la base).
-- Esta migración borra todos los días (00:30 de Paraguay) las corridas de más de 7 días. Solo toca ese historial:
-- no afecta ningún dato de la app. Se puede ejecutar más de una vez.
create or replace function public.limpiar_historial_cron() returns void
language plpgsql security definer set search_path = public, pg_temp
as $$ begin
  -- plpgsql (no sql): así no se comprueba la tabla al crear la función, y la migración también corre donde no hay pg_cron.
  delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '7 days';
end $$;
revoke all on function public.limpiar_historial_cron() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ceq-limpiar-historial-cron', '30 3 * * *', 'select public.limpiar_historial_cron()');
  end if;
end $$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261227010000_limpiar_historial_cron';
  end if;
end $control$;
