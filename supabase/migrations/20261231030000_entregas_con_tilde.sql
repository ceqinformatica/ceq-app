-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231030000_entregas_con_tilde';
    if hay then
      raise exception 'La migración 20261231030000_entregas_con_tilde es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Entregas con tilde ("Ya lo entregué" en Agenda).
--  * eventos.entregado_el: cuándo la persona marcó la entrega como hecha. null = pendiente.
--    El momento lo pone la base, no el celular. Solo vale para el tipo "entrega": si la fecha
--    pasa a ser un examen o un recordatorio, la marca se borra.
--  * Una entrega hecha no manda recordatorio. Con Deshacer vuelve a avisar como antes.
--  * La app instalada (0.1.296) no usa la columna y sigue igual: allí la entrega se ve como siempre.
--    La app nueva, mientras esto no esté aplicado, no recibe la columna y no muestra el botón.
-- ORDEN: después de 20261231010000 y 20261231020000.
-- No borra ni cambia fechas. Se puede volver a ejecutar.
-- =============================================================

alter table public.eventos add column if not exists entregado_el timestamptz;
comment on column public.eventos.entregado_el is
  'Cuándo marcó la entrega como hecha (lo pone la base). null = pendiente. Solo para tipo entrega';

-- Los permisos de eventos van por columna desde 20261213010000.
grant update (entregado_el) on public.eventos to authenticated;

create or replace function public.fechar_entrega()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.tipo <> 'entrega' then
    new.entregado_el := null;
  elsif new.entregado_el is not null then
    -- Marcar de nuevo una que ya estaba no le cambia el día.
    new.entregado_el := case when tg_op = 'UPDATE' then coalesce(old.entregado_el, now()) else now() end;
  end if;
  return new;
end;
$$;
revoke execute on function public.fechar_entrega() from public, anon, authenticated;

drop trigger if exists eventos_fechar_entrega on public.eventos;
create trigger eventos_fechar_entrega before insert or update on public.eventos
  for each row execute function public.fechar_entrega();

-- El cartero es el de 20261214010000 con dos cambios: el paso 0 y la condición de entregado_el en el a).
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
  errores  jsonb;
  propios  text[];
  noti     record;
begin
  -- 0) Entregas que se marcaron como hechas con el recordatorio todavía en la cola: no sale.
  --    Vuelven a "sin avisar" por si después tocan Deshacer.
  with quitados as (
    delete from public.notificaciones q using public.eventos e
     where q.evento_id = e.id and q.estado = 'pendiente' and e.entregado_el is not null
    returning e.id
  )
  update public.eventos set notificado = false where id in (select id from quitados);

  -- a) Recordatorios de la agenda que ya toca avisar (y que todavía no pasaron).
  --    Por persona: hasta 10 por pasada, sin pasar de 10 pendientes en la cola
  --    ni de 100 recordatorios de fechas por día. Lo que queda sale después.
  with carga as (
    select q.usuario_id,
           count(*) filter (where q.estado = 'pendiente') as pendientes,
           count(*) filter (where q.evento_id is not null and q.created_at > now() - interval '1 day') as hoy
    from public.notificaciones q
    where q.usuario_id is not null
      and (q.estado = 'pendiente' or q.created_at > now() - interval '1 day')
    group by q.usuario_id
  ),
  vencidos as (
    update public.eventos e set notificado = true
    where e.id in (
      select x.id from (
        select e2.id, e2.usuario_id, row_number() over (partition by e2.usuario_id order by e2.fecha) as nro
        from public.eventos e2
        where not e2.notificado
          and e2.entregado_el is null  -- ya lo entregó: no hay nada que recordar
          and e2.fecha > now()
          and e2.fecha - make_interval(mins => least(greatest(e2.aviso_minutos, 0), 10080)) <= now()
      ) x
      left join carga c on c.usuario_id = x.usuario_id
      where x.nro <= least(10, 10 - coalesce(c.pendientes, 0), 100 - coalesce(c.hoy, 0))
    )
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
    where id in (
      -- Primero las generales; después, por turnos: la primera pendiente de
      -- cada persona, empezando por quien hace más tiempo que no recibe nada;
      -- luego la segunda… Así muchas cuentas con la cola llena no atrasan a
      -- quien tiene un solo recordatorio.
      select x.id from (
        select q.id, q.usuario_id, q.programada_para,
               row_number() over (partition by q.usuario_id order by q.programada_para) as turno
        from public.notificaciones q
        where q.estado = 'pendiente' and q.programada_para <= now()
      ) x
      left join lateral (
        select max(u.enviada_en) as ultimo
        from public.notificaciones u
        where x.usuario_id is not null and u.usuario_id = x.usuario_id
          and u.estado <> 'pendiente' and u.enviada_en > now() - interval '1 day'
      ) ult on true
      order by (x.usuario_id is not null), x.turno, ult.ultimo nulls first, x.programada_para
      limit 50
    )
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

  -- c) Respuestas de Expo.
  for r in
    select e.id, e.notificacion_id, e.tokens, e.reintento, h.status_code, h.content
    from public.envios_push e join net._http_response h on h.id = e.request_id
    where not e.revisado
  loop
    begin
      if r.status_code = 200 then
        -- Celulares dados de baja.
        delete from public.dispositivos where token in (
          select r.tokens[t.ord::int]
          from jsonb_array_elements(r.content::jsonb -> 'data') with ordinality as t(ticket, ord)
          where t.ticket ->> 'status' = 'error' and t.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
        );
      else
        errores := case when r.content is not null then r.content::jsonb -> 'errors' end;
        if not r.reintento and jsonb_typeof(errores) = 'array' and exists (
             select 1 from jsonb_array_elements(errores) x where x ->> 'code' = 'PUSH_TOO_MANY_EXPERIENCE_IDS') then
          -- El lote mezcla celulares de varias apps de Expo y se rechazó entero.
          -- Se quedan solo los de la app del CEQ (@ceq-una/ceq-app, el dueño y el
          -- slug de app.json), los demás se borran y el lote se reenvía una sola
          -- vez con los que quedan.
          select array_agg(t) into propios
          from (
            select x.key, array_agg(tok) as toks
            from jsonb_array_elements(errores) e2,
                 jsonb_each(e2 -> 'details') x,
                 jsonb_array_elements_text(case when jsonb_typeof(x.value) = 'array' then x.value else '[]'::jsonb end) tok
            where e2 ->> 'code' = 'PUSH_TOO_MANY_EXPERIENCE_IDS' and x.key = '@ceq-una/ceq-app'
            group by x.key
          ) mayor, unnest(mayor.toks) t
          where t = any (r.tokens);
          if propios is not null then
            delete from public.dispositivos
              where token = any (r.tokens) and not (token = any (propios));
            select * into noti from public.notificaciones where id = r.notificacion_id;
            if found then
              select jsonb_agg(jsonb_build_object(
                       'to', u.t, 'title', noti.titulo, 'body', noti.cuerpo, 'sound', 'default', 'priority', 'high',
                       'channelId', case when noti.tipo = 'recordatorio' then 'recordatorios' else 'avisos' end,
                       'data', jsonb_build_object('ruta', noti.ruta)) order by u.ord)
                into mensajes
                from unnest(propios) with ordinality as u(t, ord);
              req := net.http_post(
                url := 'https://exp.host/--/api/v2/push/send',
                body := mensajes,
                headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
                timeout_milliseconds := 10000
              );
              insert into public.envios_push (notificacion_id, request_id, tokens, reintento)
                values (r.notificacion_id, req, propios, true);
            end if;
          else
            update public.notificaciones set estado = 'error' where id = r.notificacion_id;
          end if;
        else
          -- Cualquier otro rechazo: el panel muestra la notificación con error.
          update public.notificaciones set estado = 'error' where id = r.notificacion_id;
        end if;
      end if;
    exception when others then
      -- Respuesta que no es JSON o con otra forma.
      if r.status_code is distinct from 200 then
        update public.notificaciones set estado = 'error' where id = r.notificacion_id;
      end if;
    end;
    update public.envios_push set revisado = true where id = r.id;
  end loop;

  -- d) Limpieza. Las personales ya enviadas no las lee nadie: se borran a los
  --    2 días (N2-B1). Las generales quedan 30 días en el panel.
  delete from public.envios_push where created_at < now() - interval '2 days';
  delete from public.notificaciones
    where usuario_id is not null and estado <> 'pendiente' and created_at < now() - interval '2 days';
  delete from public.notificaciones where usuario_id is not null and created_at < now() - interval '30 days';

  return enviadas;
end;
$$;
revoke execute on function public.procesar_notificaciones() from public, anon, authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231030000_entregas_con_tilde';
  end if;
end $control$;
