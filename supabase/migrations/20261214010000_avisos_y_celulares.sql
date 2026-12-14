-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261214010000_avisos_y_celulares';
    if hay then
      raise exception 'La migración 20261214010000_avisos_y_celulares es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Esta migración necesita la anterior: si no se corrió, se frena sin cambiar nada.
do $previa$ begin
  if to_regclass('public.migraciones_aplicadas') is not null and not exists (
       select 1 from public.migraciones_aplicadas where nombre = '20261213010000_recordatorios_y_limites') then
    raise exception 'Primero corré 20261213010000_recordatorios_y_limites.sql y después esta (20261214010000_avisos_y_celulares.sql).';
  end if;
end $previa$;

-- Arreglos de la segunda auditoría (14/12). Va DESPUÉS de
-- 20261213010000_recordatorios_y_limites.sql: se corren las dos, en ese orden.
--
-- N2-B2 (regresión del #166): posponer una fecha que ya se avisó vuelve a
--   programar el recordatorio siempre que la fecha nueva sea futura.
-- N2-M1: el cartero no encola más recordatorios para una persona que ya tiene
--   10 pendientes (ni más de 100 por día), y envía primero a quien hace más
--   tiempo que no recibe nada. Así muchas cuentas no atrasan a las demás.
-- N2-B1: las notificaciones personales ya enviadas se borran a los 2 días
--   (nadie las puede leer: ni el estudiante ni el admin).
-- N2-M2: los celulares solo se cargan con registrar_dispositivo (que valida el
--   formato), con hasta 10 por persona. Si Expo rechaza un lote por mezclar
--   celulares de otra app, se borran los ajenos y el lote se reenvía una vez;
--   cualquier otra respuesta que no sea 200 deja la notificación en 'error'.
-- N2-B4: topes de largo en el resto de los textos libres (no en el respaldo de
--   una recursada, que guarda cada evaluación entera) y hasta 40
--   evaluaciones por materia y componente (200 al deshacer una recursada).
-- N2-B5: hasta 5 fotos por persona y por día en los buckets de carnets.
-- N2-I2: anon no tiene permisos en textos_app ni reglamento_ajustes.

-- N2-B2 ----------------------------------------------------------------
-- Cambiar la fecha a una futura reprograma siempre (aunque el momento del
-- aviso ya haya pasado: sale enseguida, como antes del #166). Cambiar solo
-- el aviso reprograma si el momento nuevo todavía no pasó. El tope por
-- persona del cartero evita que esto sirva para llenar la cola.
create or replace function public.reactivar_recordatorio()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.fecha is distinct from old.fecha then
    if new.fecha > now() then
      new.notificado := false;
    end if;
  elsif new.aviso_minutos is distinct from old.aviso_minutos
     and new.fecha - make_interval(mins => greatest(coalesce(new.aviso_minutos, 0), 0)) > now() then
    new.notificado := false;
  end if;
  return new;
end;
$$;

-- N2-M2: el lote de un envío se puede reenviar una vez.
alter table public.envios_push add column if not exists reintento boolean not null default false;

-- N2-M1, N2-B1, N2-M2: cartero.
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

-- N2-M2: celulares --------------------------------------------------------
-- La app solo los carga con registrar_dispositivo y los borra con delete.
revoke insert, update on public.dispositivos from authenticated, anon;
-- Lo que no tenga formato de token de Expo no puede recibir nada: se borra.
delete from public.dispositivos where token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$' or char_length(token) > 200;
update public.dispositivos set plataforma = left(plataforma, 20) where char_length(plataforma) > 20;
alter table public.dispositivos drop constraint if exists dispositivos_token_formato;
alter table public.dispositivos add constraint dispositivos_token_formato
  check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$' and char_length(token) <= 200);
alter table public.dispositivos drop constraint if exists dispositivos_plataforma_largo;
alter table public.dispositivos add constraint dispositivos_plataforma_largo check (char_length(plataforma) <= 20);

-- Hasta 10 celulares por persona: al registrar uno nuevo se borran los más viejos.
create or replace function public.registrar_dispositivo(p_token text, p_plataforma text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  if p_token is null or char_length(p_token) > 200 or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$' then
    raise exception 'Token de notificaciones inválido';
  end if;
  insert into public.dispositivos (token, usuario_id, plataforma, updated_at)
  values (p_token, auth.uid(), left(p_plataforma, 20), clock_timestamp())
  on conflict (token) do update
    set usuario_id = excluded.usuario_id, plataforma = excluded.plataforma, updated_at = clock_timestamp();
  delete from public.dispositivos
  where usuario_id = auth.uid() and token in (
    select d.token from public.dispositivos d
    where d.usuario_id = auth.uid()
    order by d.updated_at desc, d.token
    offset 10
  );
end;
$$;
revoke execute on function public.registrar_dispositivo(text, text) from public, anon;
grant execute on function public.registrar_dispositivo(text, text) to authenticated;

-- N2-B4: topes de largo ---------------------------------------------------
-- Como en la migración anterior: primero se recorta lo que ya se pase y
-- después la regla queda validada sobre todas las filas.
update public.perfiles set ci = left(ci, 20) where char_length(ci) > 20;
update public.perfiles set avatar_url = null where char_length(avatar_url) > 1000;
update public.evaluaciones set nombre = left(nombre, 120) where char_length(nombre) > 120;
update public.materias_estudiante set periodo = left(periodo, 20) where char_length(periodo) > 20;
update public.examenes_finales set periodo = left(periodo, 20) where char_length(periodo) > 20;
alter table public.perfiles drop constraint if exists perfiles_ci_largo;
alter table public.perfiles add constraint perfiles_ci_largo check (char_length(ci) <= 20);
alter table public.perfiles drop constraint if exists perfiles_avatar_largo;
alter table public.perfiles add constraint perfiles_avatar_largo check (char_length(avatar_url) <= 1000);
alter table public.evaluaciones drop constraint if exists evaluaciones_nombre_largo;
alter table public.evaluaciones add constraint evaluaciones_nombre_largo check (char_length(nombre) <= 120);
alter table public.materias_estudiante drop constraint if exists materias_estudiante_periodo_largo;
alter table public.materias_estudiante add constraint materias_estudiante_periodo_largo check (char_length(periodo) <= 20);
alter table public.examenes_finales drop constraint if exists examenes_finales_periodo_largo;
alter table public.examenes_finales add constraint examenes_finales_periodo_largo check (char_length(periodo) <= 20);

-- Hasta 40 evaluaciones por materia y componente (teoría o laboratorio; una
-- cursada tiene unas pocas). Cuando deshacer_recursada devuelve las de la
-- cursada anterior (ceq.restaurando) el tope es 200: alcanza para un respaldo
-- viejo de más de 40, pero no se puede usar para saltear el tope (el
-- estudiante puede escribir su respaldo y deshacer lo insertaría entero).
-- Sin security definer: current_user tiene que ser el del estudiante (el
-- conteo solo ve sus filas, que son las que importan).
create or replace function public.tope_evaluaciones()
returns trigger language plpgsql set search_path = public as $$
declare
  restaurando boolean := coalesce(current_setting('ceq.restaurando', true), '') = 'si';
  tope integer := 40;
begin
  if restaurando then tope := 200; end if;
  -- Solo cuenta lo que agrega una fila al grupo (usuario, materia, componente):
  -- un insert de una fila nueva (guardar_parcial hace insert … on conflict do
  -- update y este trigger corre antes del conflicto) o un update que la cambia
  -- de grupo (por ejemplo, de teoría a laboratorio).
  if tg_op = 'INSERT' and exists (select 1 from public.evaluaciones x where x.id = new.id) then
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.usuario_id, new.materia_id, new.componente) is not distinct from (old.usuario_id, old.materia_id, old.componente) then
    return new;
  end if;
  if current_user in ('authenticated', 'anon')
     and (select count(*) from public.evaluaciones e
          where e.usuario_id = new.usuario_id and e.materia_id = new.materia_id
            and e.componente = new.componente) >= tope then
    if restaurando then
      raise exception 'La cursada anterior tiene demasiadas evaluaciones guardadas: no se puede deshacer';
    end if;
    raise exception 'Ya cargaste muchas evaluaciones en esta materia. Borrá alguna';
  end if;
  return new;
end;
$$;
revoke execute on function public.tope_evaluaciones() from public, anon, authenticated;
drop trigger if exists evaluaciones_tope on public.evaluaciones;
create trigger evaluaciones_tope before insert or update of usuario_id, materia_id, componente on public.evaluaciones
  for each row execute function public.tope_evaluaciones();

-- Deshacer una recursada devuelve las evaluaciones de la cursada anterior tal
-- como se guardaron: el tope es 200 en vez de 40 (puede haber respaldos viejos
-- con más de 40) y un nombre viejo de más de 120 caracteres se recorta al
-- devolverlo, sin tocar el respaldo. Por lo demás, igual que en
-- 20261204030000_opuesto_conserva_firma.sql.
create or replace function public.deshacer_recursada(p_materia uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  u uuid := auth.uid();
  r jsonb;
  opuesto boolean;
  conserva boolean;
  est public.estado_materia;
begin
  if u is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select respaldo_recursada, estado into r, est from public.materias_estudiante
   where usuario_id = u and materia_id = p_materia for update;
  if r is null then
    raise exception 'No hay nada para deshacer en esta materia';
  end if;
  if est = 'aprobada' then
    raise exception 'La materia ya está aprobada: no se puede deshacer';
  end if;
  opuesto := coalesce(r->>'modo', '') = 'opuesto';
  conserva := coalesce(r->>'conserva_firma', '') = 'true';

  -- Con la firma conservada los parciales nunca se borraron: solo se mira que no haya finales nuevos.
  if (not conserva and exists (select 1 from public.evaluaciones where usuario_id = u and materia_id = p_materia and componente = 'teoria'))
     or (not opuesto and exists (select 1 from public.asistencias where usuario_id = u and materia_id = p_materia and componente = 'teoria'))
     or exists (select 1 from public.examenes_finales where usuario_id = u and materia_id = p_materia and not cursada_anterior
                  and id not in (select (x #>> '{}')::uuid from jsonb_array_elements(r->'finales') x)) then
    raise exception 'Ya cargaste parciales, asistencia o finales de la nueva cursada: no se puede deshacer';
  end if;
  perform set_config('ceq.restaurando', 'si', true);
  if not conserva then
    insert into public.evaluaciones
      select * from jsonb_populate_recordset(null::public.evaluaciones, (
        select jsonb_agg(case when x ? 'nombre' and jsonb_typeof(x->'nombre') = 'string'
                              then x || jsonb_build_object('nombre', left(x->>'nombre', 120)) else x end)
        from jsonb_array_elements(case when jsonb_typeof(r->'evaluaciones') = 'array' then r->'evaluaciones' else '[]'::jsonb end) x
      )) e
       where e.usuario_id = u and e.materia_id = p_materia and e.componente = 'teoria';
  end if;
  perform set_config('ceq.restaurando', '', true);
  if not opuesto and jsonb_typeof(r->'asistencia') = 'object' then
    insert into public.asistencias
      select * from jsonb_populate_record(null::public.asistencias, r->'asistencia') a
       where a.usuario_id = u and a.materia_id = p_materia and a.componente = 'teoria';
  end if;
  update public.examenes_finales set cursada_anterior = false
   where usuario_id = u and materia_id = p_materia
     and id in (select (x #>> '{}')::uuid from jsonb_array_elements(r->'finales') x);

  update public.materias_estudiante
     set estado = (r->>'estado')::public.estado_materia,
         nota_final = (r->>'nota_final')::numeric,
         nota_desde_final = coalesce((r->>'nota_desde_final')::boolean, false),
         promedio_firma = (r->>'promedio_firma')::numeric,
         semestre_opuesto = coalesce((r->>'semestre_opuesto')::boolean, false),
         respaldo_recursada = null
   where usuario_id = u and materia_id = p_materia;
end;
$$;
revoke execute on function public.deshacer_recursada(uuid) from public, anon;
grant execute on function public.deshacer_recursada(uuid) to authenticated;

-- N2-B5: fotos de carnet, hasta 5 por persona y bucket en 24 horas ----------
-- Se cuentan solo las del último día: la app no borra la foto de una
-- solicitud aprobada o rechazada, así que un tope total terminaría trabando a
-- quien reenvía varias veces. La política no puede contar en storage.objects
-- directamente (Postgres lo toma como recursión): cuenta esta función.
create or replace function public.fotos_propias(p_bucket text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare n integer := 0;
begin
  if auth.uid() is null or to_regclass('storage.objects') is null then return 0; end if;
  execute 'select count(*)::int from storage.objects where bucket_id = $1 and name like $2 and created_at > now() - interval ''1 day'''
    into n using p_bucket, auth.uid()::text || '/%';
  return n;
end;
$$;
revoke execute on function public.fotos_propias(text) from public, anon;
grant execute on function public.fotos_propias(text) to authenticated;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  drop policy if exists "carnets: subir" on storage.objects;
  create policy "carnets: subir" on storage.objects for insert to authenticated
    with check (bucket_id = 'carnets' and (
      (select public.es_admin())
      or ((storage.foldername(name))[1] = (select auth.uid())::text and public.fotos_propias('carnets') < 5)));
  drop policy if exists "solicitudes-carnet: subir" on storage.objects;
  create policy "solicitudes-carnet: subir" on storage.objects for insert to authenticated
    with check (bucket_id = 'solicitudes-carnet'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and public.fotos_propias('solicitudes-carnet') < 5);
end $$;

-- N2-I2: anon no usa estas tablas (RLS ya lo frenaba).
revoke all on public.textos_app from anon;
revoke all on public.reglamento_ajustes from anon;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261214010000_avisos_y_celulares';
  end if;
end $control$;
