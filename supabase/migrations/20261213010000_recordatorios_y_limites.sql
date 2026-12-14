-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261213010000_recordatorios_y_limites';
    if hay then
      raise exception 'La migración 20261213010000_recordatorios_y_limites es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Arreglos de la auditoría completa del 13/12.
--
-- N-M1: una sola cuenta podía trabar los recordatorios de toda la facultad
--   (aviso_minutos enorme + reactivar "notificado" en cada pasada).
--   a) eventos.aviso_minutos entre 0 y 10080 (una semana, el mayor que ofrece la app).
--   b) El estudiante ya no puede escribir eventos.notificado ni horario.avisado_el:
--      se quitan con permisos por columna (la app nunca los escribe).
--   c) Cambiar la fecha o el aviso vuelve a programar el recordatorio solo si el
--      nuevo momento del aviso todavía no pasó (ya no sirve para reenviarlo al toque).
--   d) El cartero toma hasta 10 fechas por persona en cada pasada y envía por
--      turnos entre personas.
-- N-B2: reenviar la solicitud de carnet avisa a los admins como mucho una vez por día.
-- N-B3: tope de largo en textos libres (lo viejo se recorta) y hasta 10 sugerencias por día por persona;
--   crear_perfil recorta el nombre de la cuenta a 120.
-- N-B8: índices para las claves foráneas más usadas.

-- a) Aviso de las fechas: entre 0 minutos y 1 semana. Lo que hubiera fuera de
--    rango se acomoda antes de poner la regla.
update public.eventos set aviso_minutos = least(greatest(aviso_minutos, 0), 10080)
  where aviso_minutos < 0 or aviso_minutos > 10080;
alter table public.eventos drop constraint if exists eventos_aviso_minutos_rango;
alter table public.eventos add constraint eventos_aviso_minutos_rango check (aviso_minutos between 0 and 10080);

-- b) Permisos por columna: el estudiante (y el admin desde la app) edita las
--    columnas de siempre, pero no las que maneja el cartero.
revoke update on public.eventos from authenticated, anon;
grant update (materia_id, plan_id, tipo, titulo, fecha, aviso_minutos) on public.eventos to authenticated;
revoke update on public.horario from authenticated, anon;
grant update (materia_id, titulo, dia_semana, hora_inicio, hora_fin, aula, tipo_clase, aviso_minutos) on public.horario to authenticated;

-- c) Reprogramar solo si el aviso nuevo todavía no tocó.
create or replace function public.reactivar_recordatorio()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.fecha is distinct from old.fecha or new.aviso_minutos is distinct from old.aviso_minutos)
     and new.fecha - make_interval(mins => greatest(coalesce(new.aviso_minutos, 0), 0)) > now() then
    new.notificado := false;
  end if;
  return new;
end;
$$;

-- d) Cartero con tope por persona y envío por turnos.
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
    where e.id in (
      -- Tope por persona y por pasada: muchas fechas de una sola cuenta no
      -- atrasan los recordatorios de los demás (las que quedan salen después).
      select x.id from (
        select e2.id, row_number() over (partition by e2.usuario_id order by e2.fecha) as nro
        from public.eventos e2
        where not e2.notificado
          and e2.fecha > now()
          and e2.fecha - make_interval(mins => least(greatest(e2.aviso_minutos, 0), 10080)) <= now()
      ) x
      where x.nro <= 10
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
      -- cada persona, luego la segunda… Así una cuenta con cientos de
      -- recordatorios no deja atrás a las demás.
      select x.id from (
        select q.id, q.usuario_id, q.programada_para,
               row_number() over (partition by q.usuario_id order by q.programada_para) as turno
        from public.notificaciones q
        where q.estado = 'pendiente' and q.programada_para <= now()
      ) x
      order by (x.usuario_id is not null), x.turno, x.programada_para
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

-- N-B2: reenviar la solicitud (cambia created_at) avisa como mucho una vez por día.
create or replace function public.avisar_solicitud_carnet()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado <> 'pendiente' then return new; end if;
  if tg_op = 'UPDATE' and old.created_at > now() - interval '1 day' then return new; end if;
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  select 'mensaje', 'Carnet para validar', 'Hay un carnet nuevo para validar. Revisalo en el panel.',
         '/admin/solicitudes-carnet', p.id, now(), null
  from public.perfiles p
  where p.rol = 'admin' and p.id <> new.usuario_id;
  return new;
end;
$$;
revoke execute on function public.avisar_solicitud_carnet() from public, anon, authenticated;

-- N-B3: topes de largo. Primero se recorta lo que ya esté guardado y se pase
-- (si no, cualquier UPDATE de esas filas, como el del cartero al marcar una
-- fecha como avisada, fallaría por la regla nueva); después la regla queda
-- validada sobre todas las filas.
update public.sugerencias set categoria = left(categoria, 60) where char_length(categoria) > 60;
update public.eventos set titulo = left(titulo, 300) where char_length(titulo) > 300;
update public.perfiles set nombre = left(nombre, 120) where char_length(nombre) > 120;
update public.horario set titulo = left(titulo, 200) where char_length(titulo) > 200;
update public.horario set aula = left(aula, 100) where char_length(aula) > 100;
alter table public.sugerencias drop constraint if exists sugerencias_categoria_largo;
alter table public.sugerencias add constraint sugerencias_categoria_largo check (char_length(categoria) <= 60);
alter table public.eventos drop constraint if exists eventos_titulo_largo;
alter table public.eventos add constraint eventos_titulo_largo check (char_length(titulo) <= 300);
alter table public.perfiles drop constraint if exists perfiles_nombre_largo;
alter table public.perfiles add constraint perfiles_nombre_largo check (char_length(nombre) <= 120);
alter table public.horario drop constraint if exists horario_titulo_largo;
alter table public.horario add constraint horario_titulo_largo check (char_length(titulo) <= 200);
alter table public.horario drop constraint if exists horario_aula_largo;
alter table public.horario add constraint horario_aula_largo check (char_length(aula) <= 100);

-- El perfil nuevo toma el nombre de la cuenta de Google o Microsoft: se
-- recorta a 120 para que un nombre largo no impida crear la cuenta.
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre, avatar_url, rol)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), 120),
    new.raw_user_meta_data->>'avatar_url',
    case when new.email_confirmed_at is not null
              and exists (select 1 from public.admins_por_correo a where a.email = lower(new.email))
         then 'admin'::public.rol_usuario else 'estudiante'::public.rol_usuario end
  );
  return new;
end;
$$;

-- N-B3: hasta 10 sugerencias por día por persona.
create or replace function public.tope_sugerencias()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.sugerencias s
       where s.usuario_id = new.usuario_id and s.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Ya mandaste muchas sugerencias hoy. Probá de nuevo mañana';
  end if;
  return new;
end;
$$;
revoke execute on function public.tope_sugerencias() from public, anon, authenticated;
drop trigger if exists sugerencias_tope on public.sugerencias;
create trigger sugerencias_tope before insert on public.sugerencias
  for each row execute function public.tope_sugerencias();

-- N-B8: índices de claves foráneas (borrar una fecha recorría todas las notificaciones).
create index if not exists notificaciones_evento_id_idx on public.notificaciones (evento_id);
create index if not exists notificaciones_usuario_id_idx on public.notificaciones (usuario_id);
create index if not exists dispositivos_usuario_id_idx on public.dispositivos (usuario_id);
create index if not exists examenes_finales_materia_id_idx on public.examenes_finales (materia_id);

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261213010000_recordatorios_y_limites';
  end if;
end $control$;
