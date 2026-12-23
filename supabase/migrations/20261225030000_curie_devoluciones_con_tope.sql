-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261225030000_curie_devoluciones_con_tope';
    if hay then
      raise exception 'La migración 20261225030000_curie_devoluciones_con_tope es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Curie: la consulta que no pudo atenderse (la IA no respondió) se marca como devuelta en lugar de borrarse, y
-- no cuenta para los topes del día. Cada persona puede recibir hasta 5 devoluciones por día: si no, con la IA
-- caída alguien podría repetir búsquedas sin límite. Se puede ejecutar más de una vez.
alter table public.asistente_consultas add column if not exists devuelta_en timestamptz;

create or replace function public.asistente_turno(p_usuario uuid) returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  a public.asistente_ajustes;
  desde timestamptz := date_trunc('day', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion';
begin
  select * into a from public.asistente_ajustes where id;
  if not coalesce(a.activo, false) then return 'desactivado'; end if;
  perform pg_advisory_xact_lock(hashtext('asistente:total'));
  delete from public.asistente_consultas where creada_en < now() - interval '90 days';
  if (select count(*) from public.asistente_consultas where usuario_id = p_usuario and creada_en >= desde and devuelta_en is null) >= a.limite_usuario then
    return 'limite_usuario';
  end if;
  if (select count(*) from public.asistente_consultas where creada_en >= desde and devuelta_en is null) >= a.limite_total then
    return 'limite_total';
  end if;
  insert into public.asistente_consultas (usuario_id) values (p_usuario);
  return 'ok';
end;
$$;
revoke all on function public.asistente_turno(uuid) from public, anon, authenticated;
grant execute on function public.asistente_turno(uuid) to service_role;

create or replace function public.asistente_devolver_turno(p_usuario uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  desde timestamptz := date_trunc('day', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion';
begin
  perform pg_advisory_xact_lock(hashtext('asistente:total'));
  if (select count(*) from public.asistente_consultas where usuario_id = p_usuario and creada_en >= desde and devuelta_en is not null) >= 5 then
    return;
  end if;
  update public.asistente_consultas set devuelta_en = now()
   where id = (select id from public.asistente_consultas where usuario_id = p_usuario and devuelta_en is null order by creada_en desc, id desc limit 1);
end;
$$;
revoke all on function public.asistente_devolver_turno(uuid) from public, anon, authenticated;
grant execute on function public.asistente_devolver_turno(uuid) to service_role;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261225030000_curie_devoluciones_con_tope';
  end if;
end $control$;
