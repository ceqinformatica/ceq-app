-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261205020000_recordatorio_sin_hora';
    if hay then
      raise exception 'La migración 20261205020000_recordatorio_sin_hora es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Fechas de la agenda cargadas sin hora se guardan a las 12:00:01 (hora de Paraguay): el recordatorio no dice "a las 12:00".
create or replace function public.procesar_notificaciones()
returns integer language plpgsql security definer set search_path = public as $$
declare
  n        record;
  r        record;
  tokens   text[];
  lote     text[];
  mensajes jsonb;
  req      bigint;
  i        integer;
  enviadas integer := 0;
begin
  -- a) Recordatorios de la agenda que ya toca avisar (y que todavía no pasaron).
  with vencidos as (
    update public.eventos e set notificado = true
    where not e.notificado
      and e.fecha > now()
      and e.fecha - make_interval(mins => greatest(e.aviso_minutos, 0)) <= now()
    returning e.id, e.usuario_id, e.plan_id, e.titulo, e.fecha
  )
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, evento_id, usuario_id, plan_id, programada_para, creada_por)
  select 'recordatorio', coalesce(nullif(btrim(left(v.titulo, 120)), ''), 'Recordatorio'),
         'Es el ' || to_char(v.fecha at time zone 'America/Asuncion', 'DD/MM')
                  || case when to_char(v.fecha at time zone 'America/Asuncion', 'HH24:MI:SS') = '12:00:01' then ''
                          else ' a las ' || to_char(v.fecha at time zone 'America/Asuncion', 'HH24:MI') end || '.',
         '/agenda', v.id, v.usuario_id, v.plan_id, now(), null
  from vencidos v;

  -- b) Enviar lo que ya venció, en lotes de 100 (límite de Expo).
  for n in
    select * from public.notificaciones
    where estado = 'pendiente' and programada_para <= now()
    -- Primero las generales: muchos recordatorios personales no las atrasan.
    order by (usuario_id is not null), programada_para
    limit 50
    for update skip locked
  loop
    begin
    select array_agg(distinct d.token) into tokens
    from public.dispositivos d
    join public.perfiles p on p.id = d.usuario_id
    where (n.usuario_id is null or d.usuario_id = n.usuario_id)
      and (n.carrera_id is null or p.carrera_id = n.carrera_id)
      and (n.plan_id is null or p.plan_id = n.plan_id)
      and case when n.tipo = 'recordatorio' then p.notif_recordatorios else p.notif_avisos end;

    if tokens is null then
      update public.notificaciones set estado = 'sin_destinatarios', enviada_en = now(), destinatarios = 0 where id = n.id;
      continue;
    end if;

    for i in 0 .. (array_length(tokens, 1) - 1) / 100 loop
      lote := tokens[i * 100 + 1 : i * 100 + 100];
      select jsonb_agg(jsonb_build_object(
               'to', u.t, 'title', n.titulo, 'body', n.cuerpo, 'sound', 'default', 'priority', 'high',
               'channelId', case when n.tipo = 'recordatorio' then 'recordatorios' else 'avisos' end,
               'data', jsonb_build_object('ruta', n.ruta)) order by u.ord)
        into mensajes
        from unnest(lote) with ordinality as u(t, ord);
      req := net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := mensajes,
        headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
        timeout_milliseconds := 10000
      );
      insert into public.envios_push (notificacion_id, request_id, tokens) values (n.id, req, lote);
    end loop;

    update public.notificaciones
      set estado = 'enviada', enviada_en = now(), destinatarios = array_length(tokens, 1)
      where id = n.id;
    enviadas := enviadas + 1;
    exception when others then
      -- Una notificación con problemas no frena a las demás.
      update public.notificaciones set estado = 'error', enviada_en = now() where id = n.id;
    end;
  end loop;

  -- c) Borrar los celulares que Expo informa como dados de baja.
  for r in
    select e.id, e.tokens, h.status_code, h.content
    from public.envios_push e join net._http_response h on h.id = e.request_id
    where not e.revisado
  loop
    begin
      if r.status_code = 200 then
        delete from public.dispositivos where token in (
          select r.tokens[t.ord::int]
          from jsonb_array_elements(r.content::jsonb -> 'data') with ordinality as t(ticket, ord)
          where t.ticket ->> 'status' = 'error' and t.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
        );
      end if;
    exception when others then
      null;  -- respuesta que no es JSON: se ignora
    end;
    update public.envios_push set revisado = true where id = r.id;
  end loop;

  -- d) Limpieza.
  delete from public.envios_push where created_at < now() - interval '2 days';
  delete from public.notificaciones where usuario_id is not null and created_at < now() - interval '30 days';

  return enviadas;
end;
$$;
revoke execute on function public.procesar_notificaciones() from public, anon, authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261205020000_recordatorio_sin_hora';
  end if;
end $control$;
