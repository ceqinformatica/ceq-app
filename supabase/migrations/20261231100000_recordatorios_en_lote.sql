-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231100000_recordatorios_en_lote';
    if hay then
      raise exception 'La migración 20261231100000_recordatorios_en_lote es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Recordatorios a tiempo con muchos estudiantes (auditoría del 30/12/2026, A2; BASE-3 del 26/12).
--
-- Antes salían 50 avisos por minuto y cada persona iba en un pedido aparte: con una clase a las 07:30 y aviso
-- de 10 minutos, 1000 estudiantes tardaban 20 y la mitad lo recibía con la clase empezada. Ahora:
--   * Las personales (recordatorios) van juntas: hasta 100 mensajes por pedido, el máximo de Expo, y hasta 500 por
--     minuto, para no pasar de los 600 por segundo que acepta. Cada mensaje sigue siendo para un solo celular, con
--     el texto de su dueño.
--   * El recordatorio de una clase que ya empezó no sale. Y si el celular estaba apagado, tampoco le llega después.
--   * Si Expo rechaza un pedido, los suyos vuelven a la cola y salen en la pasada siguiente, hasta 3 intentos. Si
--     el rechazo es por el contenido, van de a uno, para que uno malo no arrastre a los otros 99. Si no se sabe si
--     llegó (se cortó por tiempo o a mitad de camino), no se repite.
-- Los avisos generales siguen exactamente igual que antes.
-- ORDEN: después de TODAS las que tocan procesar_notificaciones (20261231030000, 20261231060000 y
-- 20261231090000). Parte de la función instalada y le cambia solo tres líneas, para no pisar otras versiones.
-- Se puede ejecutar más de una vez.

alter table public.notificaciones add column if not exists vence_en timestamptz;
alter table public.notificaciones add column if not exists intentos smallint not null default 0;
alter table public.notificaciones add column if not exists sola boolean not null default false;
comment on column public.notificaciones.vence_en is 'Después de este momento ya no sirve y no se manda (el inicio de la clase)';
comment on column public.notificaciones.intentos is 'Veces que Expo rechazó el pedido y volvió a la cola';
comment on column public.notificaciones.sola is 'Va en un pedido propio: el lote en el que iba fue rechazado por su contenido';

-- Un pedido con recordatorios de varias personas no tiene una sola notificación.
alter table public.envios_push alter column notificacion_id drop not null;
alter table public.envios_push add column if not exists notificaciones uuid[];

-- Los de un pedido rechazado: de nuevo a la cola, o en error al tercer intento.
create or replace function public.devolver_a_la_cola(p_ids uuid[], p_solas boolean)
returns void language sql security definer set search_path = public as $$
  update public.notificaciones
     set estado = case when intentos >= 2 then 'error' else 'pendiente' end,
         intentos = intentos + 1,
         sola = sola or p_solas
   where id = any (p_ids) and estado in ('pendiente', 'enviada');
$$;

create or replace function public.mandar_lote_personal(p_ids uuid[], p_tokens text[], p_mensajes jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  req bigint;
begin
  if coalesce(cardinality(p_ids), 0) = 0 then return 0; end if;
  req := net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := p_mensajes,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  insert into public.envios_push (request_id, tokens, notificaciones) values (req, p_tokens, p_ids);
  update public.notificaciones set estado = 'enviada', enviada_en = now() where id = any (p_ids);
  return cardinality(p_ids);
exception when others then
  -- No llegó a salir ninguno: se prueban de a uno.
  perform public.devolver_a_la_cola(p_ids, true);
  return 0;
end;
$$;

create or replace function public.enviar_notificaciones_personales()
returns integer language plpgsql security definer set search_path = public as $$
declare
  por_pedido constant integer := 100;
  tope       integer;
  n          record;
  tokens     text[];
  mensajes   jsonb;
  l_ids      uuid[] := '{}';
  l_tokens   text[] := '{}';
  l_mensajes jsonb := '[]';
  mandados   integer := 0;
  enviadas   integer := 0;
begin
  -- Lo que salió en esta misma pasada para todos también cuenta para el límite por segundo.
  select greatest(100, 500 - coalesce(sum(cardinality(e.tokens)), 0)) into tope
  from public.envios_push e where e.created_at = now();

  update public.notificaciones set estado = 'cancelada'
   where estado = 'pendiente' and usuario_id is not null and vence_en <= now();

  for n in
    select q.*
    from public.notificaciones q
    join (
      -- Por turnos: la primera pendiente de cada persona, empezando por quien hace más tiempo que no recibe
      -- nada; luego la segunda… Así una cuenta con la cola llena no atrasa a quien tiene un solo recordatorio.
      select y.id, y.turno, y.programada_para, ult.ultimo
      from (
        select p.id, p.usuario_id, p.programada_para,
               row_number() over (partition by p.usuario_id order by p.programada_para) as turno
        from public.notificaciones p
        where p.estado = 'pendiente' and p.programada_para <= now() and p.usuario_id is not null
      ) y
      left join (
        select u.usuario_id, max(u.enviada_en) as ultimo
        from public.notificaciones u
        where u.usuario_id is not null and u.estado <> 'pendiente' and u.enviada_en > now() - interval '1 day'
        group by u.usuario_id
      ) ult on ult.usuario_id = y.usuario_id
      order by y.turno, ult.ultimo nulls first, y.programada_para
      limit 500
    ) x on x.id = q.id
    where q.estado = 'pendiente'
    order by x.turno, x.ultimo nulls first, x.programada_para
    for update of q skip locked
  loop
    select array_agg(distinct d.token) into tokens
    from public.dispositivos d
    join public.perfiles p on p.id = d.usuario_id
    where d.usuario_id = n.usuario_id
      and (n.carrera_id is null or p.carrera_id = n.carrera_id
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.carrera_id = n.carrera_id))
      and (n.plan_id is null or p.plan_id = n.plan_id
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.plan_id = n.plan_id))
      and case when n.tipo = 'recordatorio' then p.notif_recordatorios else p.notif_avisos end;

    if tokens is null then
      update public.notificaciones set estado = 'sin_destinatarios', enviada_en = now(), destinatarios = 0 where id = n.id;
      continue;
    end if;
    -- Hoy son 10 celulares por persona como máximo; si algún día fueran más, igual entran en un pedido.
    tokens := tokens[1:por_pedido];
    exit when mandados + cardinality(tokens) > tope;
    mandados := mandados + cardinality(tokens);
    update public.notificaciones set destinatarios = cardinality(tokens) where id = n.id;

    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'to', u.t, 'title', n.titulo, 'body', n.cuerpo, 'sound', 'default', 'priority', 'high',
             'channelId', case when n.tipo = 'recordatorio' then 'recordatorios' else 'avisos' end,
             -- Con el celular apagado, después de este tiempo ya no se entrega.
             'ttl', case when n.vence_en is not null then least(86400, greatest(1, floor(extract(epoch from n.vence_en - clock_timestamp()))))::int end,
             'data', jsonb_build_object('ruta', n.ruta, 'carrera', n.carrera_id))) order by u.ord)
      into mensajes
      from unnest(tokens) with ordinality as u(t, ord);

    if n.sola then
      enviadas := enviadas + public.mandar_lote_personal(array[n.id], tokens, mensajes);
      continue;
    end if;
    -- Los celulares de una persona van siempre en el mismo pedido: si se repite, se repite entero.
    if cardinality(l_tokens) + cardinality(tokens) > por_pedido then
      enviadas := enviadas + public.mandar_lote_personal(l_ids, l_tokens, l_mensajes);
      l_ids := '{}'; l_tokens := '{}'; l_mensajes := '[]';
    end if;
    l_ids := l_ids || n.id;
    l_tokens := l_tokens || tokens;
    l_mensajes := l_mensajes || mensajes;
  end loop;
  return enviadas + public.mandar_lote_personal(l_ids, l_tokens, l_mensajes);
end;
$$;

create or replace function public.revisar_envios_personales()
returns void language plpgsql security definer set search_path = public as $$
declare
  r       record;
  errores jsonb;
  propios text[];
begin
  for r in
    select e.id, e.tokens, e.notificaciones, h.status_code, h.content,
           -- Lo único seguro sin respuesta: el mensaje de pg_net (curl) dice que no encontró el servidor o no pudo
           -- conectar, así que no salió nada. timed_out no alcanza: pg_net 0.14 lo deja vacío al cortar por tiempo.
           coalesce(to_jsonb(h) ->> 'error_msg', '') ~* '^(couldn''t|could not) (resolve|connect)' as no_conecto
    from public.envios_push e join net._http_response h on h.id = e.request_id
    where not e.revisado and e.notificacion_id is null
  loop
    begin
      errores := null;
      begin
        errores := r.content::jsonb -> 'errors';
      exception when others then
        null;  -- Un error del servidor puede no venir en JSON.
      end;
      if r.status_code = 200 then
        -- Celulares dados de baja: cada respuesta está en el mismo lugar que su mensaje.
        delete from public.dispositivos where token in (
          select r.tokens[t.ord::int]
          from jsonb_array_elements(r.content::jsonb -> 'data') with ordinality as t(ticket, ord)
          where t.ticket ->> 'status' = 'error' and t.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
        );
      elsif jsonb_typeof(errores) = 'array' and exists (
          select 1 from jsonb_array_elements(errores) x where x ->> 'code' = 'PUSH_TOO_MANY_EXPERIENCE_IDS') then
        -- Hay celulares de otra app de Expo: se borran (como en los avisos generales) y el resto vuelve a la cola.
        select array_agg(tok) into propios
        from jsonb_array_elements(errores) e2,
             jsonb_each(e2 -> 'details') x,
             jsonb_array_elements_text(case when jsonb_typeof(x.value) = 'array' then x.value else '[]'::jsonb end) tok
        where e2 ->> 'code' = 'PUSH_TOO_MANY_EXPERIENCE_IDS' and x.key = '@ceq-una/ceq-app' and tok = any (r.tokens);
        if propios is not null then
          delete from public.dispositivos where token = any (r.tokens) and not (token = any (propios));
        end if;
        perform public.devolver_a_la_cola(r.notificaciones, propios is null);
      elsif r.status_code = 429 or r.status_code >= 500 or (r.status_code is null and r.no_conecto) then
        -- Demasiados a la vez, Expo caído o no se llegó a conectar: Expo pide esperar y volver a mandar.
        perform public.devolver_a_la_cola(r.notificaciones, false);
      elsif r.status_code is null then
        -- Se cortó por tiempo, a mitad de camino o no se sabe por qué: pudo haber salido. No se repite.
        update public.notificaciones set estado = 'error' where id = any (r.notificaciones) and estado = 'enviada';
      elsif cardinality(r.notificaciones) > 1 then
        perform public.devolver_a_la_cola(r.notificaciones, true);
      else
        update public.notificaciones set estado = 'error' where id = any (r.notificaciones) and estado = 'enviada';
      end if;
    exception when others then
      -- Un 200 que no se entiende igual salió: no se repite.
      null;
    end;
    update public.envios_push set revisado = true where id = r.id;
  end loop;
end;
$$;

revoke execute on function public.devolver_a_la_cola(uuid[], boolean) from public, anon, authenticated;
revoke execute on function public.mandar_lote_personal(uuid[], text[], jsonb) from public, anon, authenticated;
revoke execute on function public.enviar_notificaciones_personales() from public, anon, authenticated;
revoke execute on function public.revisar_envios_personales() from public, anon, authenticated;

do $parche$
declare
  def text;
  nuevo text;
  bien boolean;
begin
  -- El cartero: los generales como siempre, los personales con las funciones de arriba.
  def := pg_get_functiondef('public.procesar_notificaciones()'::regprocedure);
  if position('enviar_notificaciones_personales' in def) = 0 then
    nuevo := replace(def,
      'where q.estado = ''pendiente'' and q.programada_para <= now()',
      'where q.estado = ''pendiente'' and q.programada_para <= now() and q.usuario_id is null');
    bien := nuevo <> def;
    def := nuevo;
    nuevo := replace(def, '  -- c) Respuestas de Expo.',
      '  enviadas := enviadas + public.enviar_notificaciones_personales();' || chr(10) || chr(10)
      || '  -- c) Respuestas de Expo.' || chr(10) || '  perform public.revisar_envios_personales();');
    bien := bien and nuevo <> def;
    def := nuevo;
    nuevo := replace(def, 'where not e.revisado', 'where not e.revisado and e.notificacion_id is not null');
    bien := bien and nuevo <> def;
    if not bien then
      raise exception 'procesar_notificaciones cambió y no se pudo adaptar sola: revisar el envío por lotes a mano.';
    end if;
    execute nuevo;
  end if;

  -- El recordatorio de una clase lleva a qué hora empieza.
  def := pg_get_functiondef('public.encolar_recordatorios_clases(timestamptz)'::regprocedure);
  if position('vence_en' in def) = 0 then
    nuevo := replace(def, 'returning h.usuario_id, h.titulo, h.materia_id, h.hora_inicio, h.aula',
                          'returning h.usuario_id, h.titulo, h.materia_id, h.hora_inicio, h.aula, c.empieza');
    bien := nuevo <> def;
    def := nuevo;
    nuevo := replace(def, '(tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)',
                          '(tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por, vence_en)');
    bien := bien and nuevo <> def;
    def := nuevo;
    nuevo := replace(def, '''/agenda'', v.usuario_id, now(), null', '''/agenda'', v.usuario_id, now(), null, v.empieza');
    bien := bien and nuevo <> def;
    if not bien then
      raise exception 'encolar_recordatorios_clases cambió y no se pudo adaptar sola: revisar la hora de la clase a mano.';
    end if;
    execute nuevo;
  end if;
end
$parche$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231100000_recordatorios_en_lote';
  end if;
end $control$;
