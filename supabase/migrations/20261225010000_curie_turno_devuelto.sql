-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261225010000_curie_turno_devuelto';
    if hay then
      raise exception 'La migración 20261225010000_curie_turno_devuelto es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Curie: si la IA falla, la consulta no se descuenta del cupo del día (la persona solo recibe extractos).
-- Quita la consulta más reciente de esa persona. Solo la usa la función de Supabase (clave de servicio).
create or replace function public.asistente_devolver_turno(p_usuario uuid) returns void
language sql security definer set search_path = public, pg_temp
as $$
  delete from public.asistente_consultas
  where id = (select id from public.asistente_consultas where usuario_id = p_usuario order by creada_en desc, id desc limit 1)
$$;
revoke all on function public.asistente_devolver_turno(uuid) from public, anon, authenticated;
grant execute on function public.asistente_devolver_turno(uuid) to service_role;

-- Los textos editables del panel no pasan de 50.000 caracteres (para no llenar el plan gratuito).
alter table public.textos_app drop constraint if exists textos_app_valor_tamano;
alter table public.textos_app add constraint textos_app_valor_tamano check (length(valor::text) <= 50000) not valid;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261225010000_curie_turno_devuelto';
  end if;
end $control$;
