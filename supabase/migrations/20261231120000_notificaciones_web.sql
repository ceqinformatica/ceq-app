-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231120000_notificaciones_web';
    if hay then
      raise exception 'La migración 20261231120000_notificaciones_web es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Notificaciones de la versión web para estudiantes (pedido de Josie, 31/12/2026: "Sí, programalas").
--
-- La página recibe las mismas que la app. La app sale por Expo, que no llega a un navegador: acá se usa el sistema de
-- la web (Web Push), con una función de Supabase (notificaciones-web) que cifra cada mensaje para un solo navegador.
--
--   1. La persona toca "Activar notificaciones" y su navegador queda guardado (navegadores), a nombre de su cuenta.
--   2. El cartero de siempre (procesar_notificaciones) no cambia: sigue mandando a la app igual que antes.
--   3. mandar_notificaciones_web mira cada 30 segundos lo que el cartero ya sacó, arma lotes para los navegadores
--      (envios_web) y llama a la función con el número del lote.
--   4. La función pide el lote (tomar_lote_web: una sola vez), manda y anota cómo le fue (cerrar_lote_web).
--
-- Un problema acá no toca lo de la app: son tablas, función y tarea aparte.
--
-- La clave con la que se firman los envíos la genera la función la primera vez y va a Vault: nadie la copia ni la ve.
-- Quien llame a la función sin un número de lote pendiente no consigue nada.
--
-- Cada navegador queda atado a la sesión con la que se anotó. Cuando esa sesión se termina, de la forma que sea (salir
-- en la app cierra todas), deja de recibir y se borra.
--
-- App y página en el mismo celular: si la cuenta ya recibe por la app de Android, a sus navegadores de Android no se
-- les manda. El iPhone no tiene app, así que ahí llega siempre.
--
-- Se puede ejecutar más de una vez. Mientras la función no esté publicada, no manda nada.

-- 1. Los navegadores ------------------------------------------------------
create table if not exists public.navegadores (
  endpoint     text primary key,
  usuario_id   uuid not null references auth.users(id) on delete cascade,
  sesion       uuid not null,
  p256dh       text not null,
  auth         text not null,
  plataforma   text not null,
  updated_at   timestamptz not null default now()
);
comment on table public.navegadores is 'Navegadores que activaron las notificaciones de la versión web. Solo se escribe con registrar_navegador.';
comment on column public.navegadores.sesion is 'La sesión de auth.sessions con la que se anotó: si ya no está, no recibe';
create index if not exists navegadores_usuario_id_idx on public.navegadores (usuario_id);
-- La función hace un pedido a esta dirección: solo se aceptan los servicios de los navegadores.
alter table public.navegadores drop constraint if exists navegadores_endpoint_valido;
alter table public.navegadores add constraint navegadores_endpoint_valido check (
  char_length(endpoint) <= 1000
  and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[!-~]+$');
alter table public.navegadores drop constraint if exists navegadores_claves_validas;
alter table public.navegadores add constraint navegadores_claves_validas check (p256dh ~ '^[A-Za-z0-9_-]{87}$' and auth ~ '^[A-Za-z0-9_-]{22}$');
alter table public.navegadores drop constraint if exists navegadores_plataforma_valida;
alter table public.navegadores add constraint navegadores_plataforma_valida check (plataforma in ('iphone', 'android'));
alter table public.navegadores enable row level security;
revoke all on public.navegadores from anon, authenticated;

-- 2. Lo que hay que mandar a cada uno ------------------------------------
create table if not exists public.envios_web (
  id               bigserial primary key,
  notificacion_id  uuid not null references public.notificaciones(id) on delete cascade,
  endpoint         text not null references public.navegadores(endpoint) on delete cascade,
  lote             uuid,
  estado           text not null default 'pendiente' check (estado in ('pendiente', 'tomado', 'enviado', 'error')),
  intentos         smallint not null default 0,
  desde            timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (notificacion_id, endpoint)
);
comment on column public.envios_web.desde is 'Cuándo se puso en este estado, o desde cuándo se puede volver a probar';
create index if not exists envios_web_sin_terminar on public.envios_web (desde) where estado in ('pendiente', 'tomado');
create index if not exists envios_web_lote_idx on public.envios_web (lote);
create index if not exists envios_web_endpoint_idx on public.envios_web (endpoint);
alter table public.envios_web enable row level security;
revoke all on public.envios_web from anon, authenticated;

-- Lo que el cartero ya sacó y todavía no se miró para la web. Lo de antes de hoy cuenta como mirado.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notificaciones' and column_name = 'web_mirada') then
    alter table public.notificaciones add column web_mirada boolean not null default true;
    update public.notificaciones set web_mirada = false where estado = 'pendiente';
    alter table public.notificaciones alter column web_mirada set default false;
  end if;
end $$;
comment on column public.notificaciones.web_mirada is 'Ya se armaron sus envíos para la versión web';
create index if not exists notificaciones_sin_mirar on public.notificaciones (programada_para) where not web_mirada;

-- 3. La clave de los envíos ----------------------------------------------
-- La parte pública la necesita cada navegador. La privada está solo en Vault (no entra en las copias de seguridad).
create table if not exists public.ajustes_notificaciones_web (
  id         boolean primary key default true check (id),
  publica    text not null check (publica ~ '^[A-Za-z0-9_-]{87}$'),
  url        text not null check (url ~ '^https?://[!-~]+$'),
  creada_en  timestamptz not null default now()
);
alter table public.ajustes_notificaciones_web enable row level security;
revoke all on public.ajustes_notificaciones_web from anon, authenticated;

create or replace function public.clave_web_publica()
returns text language sql stable security definer set search_path = public as $$
  select publica from public.ajustes_notificaciones_web where id;
$$;
revoke execute on function public.clave_web_publica() from public, anon;
grant execute on function public.clave_web_publica() to authenticated;

-- Para la función: las dos partes, o nada si todavía no se creó.
create or replace function public.clave_web()
returns table (publica text, privada text) language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.publica, s.decrypted_secret from public.ajustes_notificaciones_web a
       join vault.decrypted_secrets s on s.name = ''clave_notificaciones_web'' where a.id';
end;
$$;

-- Guarda la clave recién creada. Si otra llamada ganó de mano, queda la primera.
create or replace function public.guardar_clave_web(p_publica text, p_privada text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare
  vieja uuid;
begin
  if coalesce(char_length(p_privada), 0) < 40 then raise exception 'Clave inválida'; end if;
  perform pg_advisory_xact_lock(hashtext('ceq:clave_web'));
  if exists (select 1 from public.clave_web()) then return; end if;
  execute 'select id from vault.secrets where name = ''clave_notificaciones_web''' into vieja;
  if vieja is null then
    execute 'select vault.create_secret($1, ''clave_notificaciones_web'', ''Firma las notificaciones de la versión web. La creó la función notificaciones-web.'')' using p_privada;
  else
    execute 'select vault.update_secret($1, $2)' using vieja, p_privada;
  end if;
  -- Quien se había anotado con otra clave ya no puede recibir: se vuelve a anotar solo al abrir la página.
  -- (Con un "where", aunque sean todos: Supabase rechaza un borrado sin condición si entra por la API.)
  delete from public.navegadores where endpoint is not null;
  insert into public.ajustes_notificaciones_web (id, publica, url) values (true, p_publica, p_url)
    on conflict (id) do update set publica = excluded.publica, url = excluded.url, creada_en = now();
end;
$$;

-- 4. Activar y desactivar en un navegador --------------------------------
-- Devuelve true si a este navegador no se le va a mandar porque la cuenta ya recibe por la app.
create or replace function public.recibe_por_la_app(p_usuario uuid, p_plataforma text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.dispositivos d where d.usuario_id = p_usuario
                 and d.plataforma = case p_plataforma when 'iphone' then 'ios' else p_plataforma end);
$$;
revoke execute on function public.recibe_por_la_app(uuid, text) from public, anon, authenticated;

-- Si falta el permiso para mirar las sesiones, que se vea al correr esto y no cuando haya que mandar.
do $$ begin perform 1 from auth.sessions limit 1; end $$;
create or replace function public.sesion_viva(p_sesion uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.sessions s where s.id = p_sesion and (s.not_after is null or s.not_after > now()));
$$;
revoke execute on function public.sesion_viva(uuid) from public, anon, authenticated;

-- A cuáles se les manda: con su sesión abierta y sin repetir lo que ya llega por la app.
create or replace function public.navegadores_que_reciben()
returns table (endpoint text, usuario_id uuid) language sql stable security definer set search_path = public as $$
  select v.endpoint, v.usuario_id from public.navegadores v
  where public.sesion_viva(v.sesion) and not public.recibe_por_la_app(v.usuario_id, v.plataforma);
$$;
revoke execute on function public.navegadores_que_reciben() from public, anon, authenticated;

create or replace function public.registrar_navegador(p_endpoint text, p_p256dh text, p_auth text, p_plataforma text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  la_sesion uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  -- El permiso con el que entra vale un rato más después de cerrar la sesión: con eso solo no alcanza.
  if auth.uid() is null or not public.sesion_viva(la_sesion) then
    raise exception 'Necesitás iniciar sesión';
  end if;
  -- El mismo navegador con otra cuenta: lo que estaba por salir era de la anterior, y se va con ella.
  delete from public.navegadores where endpoint = p_endpoint and usuario_id <> auth.uid();
  insert into public.navegadores (endpoint, usuario_id, sesion, p256dh, auth, plataforma, updated_at)
  values (p_endpoint, auth.uid(), la_sesion, p_p256dh, p_auth, p_plataforma, clock_timestamp())
  on conflict (endpoint) do update
    set sesion = excluded.sesion, p256dh = excluded.p256dh, auth = excluded.auth, plataforma = excluded.plataforma, updated_at = clock_timestamp()
    where public.navegadores.usuario_id = excluded.usuario_id;
  -- Hasta 10 por persona, como los celulares: se van los más viejos.
  delete from public.navegadores where endpoint in (
    select n.endpoint from public.navegadores n where n.usuario_id = auth.uid()
    order by n.updated_at desc, n.endpoint offset 10
  );
  return public.recibe_por_la_app(auth.uid(), p_plataforma);
end;
$$;
revoke execute on function public.registrar_navegador(text, text, text, text) from public, anon;
grant execute on function public.registrar_navegador(text, text, text, text) to authenticated;

create or replace function public.quitar_navegador(p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  delete from public.navegadores where endpoint = p_endpoint and usuario_id = auth.uid();
end;
$$;
revoke execute on function public.quitar_navegador(text) from public, anon;
grant execute on function public.quitar_navegador(text) to authenticated;

-- Una cuenta suspendida deja de recibir, como en la app.
create or replace function public.olvidar_navegadores_del_vetado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.navegadores where usuario_id = new.id;
  return null;
end;
$$;
revoke execute on function public.olvidar_navegadores_del_vetado() from public, anon, authenticated;
drop trigger if exists olvidar_navegadores_del_vetado on public.perfiles;
create trigger olvidar_navegadores_del_vetado after update of vetado on public.perfiles
  for each row when (new.vetado) execute function public.olvidar_navegadores_del_vetado();

-- 5. El cartero de la web ------------------------------------------------
create or replace function public.mandar_notificaciones_web()
returns integer language plpgsql security definer set search_path = public as $$
declare
  por_lote constant integer := 200;
  destino  text;
  mirar    uuid[];
  l        uuid;
  lotes    integer := 0;
begin
  select a.url into destino from public.ajustes_notificaciones_web a where a.id;
  if destino is null then return 0; end if;
  -- Si la pasada anterior sigue, esta no hace nada.
  if not pg_try_advisory_xact_lock(hashtext('ceq:mandar_web')) then return 0; end if;

  -- Los que cerraron la sesión en otro lado: se van, y con ellos lo que estaba por salir.
  delete from public.navegadores v where not public.sesion_viva(v.sesion);

  -- a) Lo que el cartero acaba de sacar. Con la base parada un rato, lo viejo no sale tarde.
  select array_agg(x.id) into mirar from (
    select n.id from public.notificaciones n
    where not n.web_mirada and n.estado in ('enviada', 'sin_destinatarios', 'error') and coalesce(n.enviada_en, n.programada_para) > now() - interval '15 minutes'
    order by n.programada_para limit 500
    for update skip locked
  ) x;
  if mirar is not null then
    -- Las mismas condiciones que el cartero: la preferencia de cada persona y las carreras de su lista.
    insert into public.envios_web (notificacion_id, endpoint)
    select n.id, v.endpoint
    from public.notificaciones n
    join public.navegadores_que_reciben() v on n.usuario_id is null or v.usuario_id = n.usuario_id
    join public.perfiles p on p.id = v.usuario_id
    where n.id = any (mirar)
      and (n.vence_en is null or n.vence_en > now())
      and (n.carrera_id is null or p.carrera_id = n.carrera_id
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.carrera_id = n.carrera_id))
      and (n.plan_id is null or p.plan_id = n.plan_id
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.plan_id = n.plan_id))
      and case when n.tipo = 'recordatorio' then p.notif_recordatorios else p.notif_avisos end
      -- La página no tiene el panel: "Miralo en el panel" no lleva a ningún lado.
      and coalesce(n.ruta, '') not like '/admin%'
    on conflict (notificacion_id, endpoint) do nothing;
    -- El panel cuenta también a quienes les llega por la página.
    update public.notificaciones n
       set web_mirada = true,
           estado = case when n.estado = 'sin_destinatarios' and k.cuantos > 0 then 'enviada' else n.estado end,
           destinatarios = case when k.cuantos > 0 then coalesce(n.destinatarios, 0) + k.cuantos else n.destinatarios end
      from (select u.id, (select count(*)::int from public.envios_web e where e.notificacion_id = u.id) as cuantos from unnest(mirar) u(id)) k
     where n.id = k.id;
  end if;

  -- b) La función no atendió el pedido (caída o sin publicar): se arma otro lote. A la quinta se deja.
  update public.envios_web
     set lote = null, intentos = intentos + 1, desde = now(), estado = case when intentos >= 4 then 'error' else 'pendiente' end
   where estado = 'pendiente' and lote is not null and desde < now() - interval '2 minutes';
  -- Lo tomó y no contestó más: pudo haber salido, no se repite.
  update public.envios_web set estado = 'error' where estado = 'tomado' and desde < now() - interval '5 minutes';
  -- Una clase que ya empezó, o algo que no pudo salir en una hora.
  update public.envios_web e set estado = 'error'
    from public.notificaciones n
   where n.id = e.notificacion_id and e.estado = 'pendiente' and (n.vence_en <= now() or e.created_at < now() - interval '1 hour');

  -- c) Hasta 10 lotes por pasada. Si alguno no entra, sale en la siguiente.
  loop
    exit when lotes >= 10;
    l := gen_random_uuid();
    update public.envios_web set lote = l, desde = now()
     where id in (select e.id from public.envios_web e where e.estado = 'pendiente' and e.lote is null and e.desde <= now()
                  order by e.id limit por_lote);
    exit when not found;
    perform net.http_post(url := destino, body := jsonb_build_object('lote', l),
      headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
    lotes := lotes + 1;
  end loop;

  -- d) No queda registro de a qué navegador se le mandó.
  delete from public.envios_web where created_at < now() - interval '2 days';
  return lotes;
end;
$$;
revoke execute on function public.mandar_notificaciones_web() from public, anon, authenticated;

-- El lote para mandar: se entrega una sola vez.
create or replace function public.tomar_lote_web(p_lote uuid)
returns table (id bigint, endpoint text, p256dh text, auth text, notificacion uuid, titulo text, cuerpo text, ruta text, carrera uuid, ttl integer)
language sql security definer set search_path = public as $$
  with tomados as (
    update public.envios_web e set estado = 'tomado', desde = now()
     where e.lote = p_lote and e.estado = 'pendiente'
    returning e.id, e.endpoint, e.notificacion_id
  )
  select t.id, v.endpoint, v.p256dh, v.auth, n.id, n.titulo, n.cuerpo, n.ruta, n.carrera_id,
         -- Con el celular apagado, después de este tiempo ya no se entrega.
         case when n.vence_en is null then 86400 else least(86400, greatest(0, floor(extract(epoch from n.vence_en - clock_timestamp()))))::int end
  from tomados t
  join public.navegadores v on v.endpoint = t.endpoint and public.sesion_viva(v.sesion)
  join public.notificaciones n on n.id = t.notificacion_id;
$$;

-- Cómo salió cada uno: 'enviado', 'no_existe' (borró la página o sacó el permiso), 'despues' (probar de nuevo) o 'error'.
create or replace function public.cerrar_lote_web(p_lote uuid, p_resultados jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.navegadores where endpoint in (
    select e.endpoint from public.envios_web e
    join jsonb_to_recordset(p_resultados) as r(id bigint, resultado text) on r.id = e.id
    where e.lote = p_lote and e.estado = 'tomado' and r.resultado = 'no_existe'
  );
  update public.envios_web e
     set estado = case when r.resultado = 'enviado' then 'enviado'
                       when r.resultado = 'despues' and e.intentos < 4 then 'pendiente' else 'error' end,
         lote = case when r.resultado = 'despues' and e.intentos < 4 then null else e.lote end,
         intentos = e.intentos + case when r.resultado = 'despues' then 1 else 0 end,
         desde = now() + case when r.resultado = 'despues' then make_interval(mins => e.intentos + 1) else interval '0' end
    from jsonb_to_recordset(p_resultados) as r(id bigint, resultado text)
   where r.id = e.id and e.lote = p_lote and e.estado = 'tomado';
end;
$$;

-- Solo la función, que entra con la clave de servicio.
do $$ declare f text; begin
  foreach f in array array['clave_web()', 'guardar_clave_web(text, text, text)', 'tomar_lote_web(uuid)', 'cerrar_lote_web(uuid, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- 6. El panel cuenta también los navegadores ------------------------------
create or replace function public.alcance_notificacion(p_carrera uuid default null)
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo para administradores';
  end if;
  return (
    select count(distinct d.destino)::int
    from (select token as destino, usuario_id from public.dispositivos
          union all
          select v.endpoint, v.usuario_id from public.navegadores_que_reciben() v) d
    join public.perfiles p on p.id = d.usuario_id
    where p.notif_avisos
      and (p_carrera is null or p.carrera_id = p_carrera
           or exists (select 1 from public.carreras_estudiante ce where ce.usuario_id = p.id and ce.carrera_id = p_carrera))
  );
end;
$$;
revoke execute on function public.alcance_notificacion(uuid) from public, anon;
grant execute on function public.alcance_notificacion(uuid) to authenticated;

create or replace function public.resumen_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo para administradores';
  end if;
  return jsonb_build_object(
    'usuarios', (select count(*) from public.perfiles),
    'celulares', (select count(*) from public.dispositivos)
               + (select count(*) from public.navegadores_que_reciben()),
    'sugerencias_nuevas', (select count(*) from public.sugerencias where estado = 'recibida'),
    'programadas', (select count(*) from public.notificaciones where estado = 'pendiente' and usuario_id is null)
  );
end;
$$;
revoke execute on function public.resumen_admin() from public, anon;
grant execute on function public.resumen_admin() to authenticated;

-- 7. Tablas nuevas: que tampoco las toque una cuenta suspendida. Dar de baja su navegador al salir, sí, como su celular.
create or replace function public.frenar_vetados_en_tablas() returns void
language plpgsql set search_path = public as $$
declare t text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') loop
    execute format('drop policy if exists "vetados no entran" on public.%I', t);
    if t = 'perfiles' then
      -- Lee su perfil (ahí está la marca), pero no lo cambia.
      execute 'create policy "vetados no entran" on public.perfiles as restrictive for update to authenticated using (not (select public.es_vetado())) with check (not (select public.es_vetado()))';
    elsif t <> 'dispositivos' then
      -- dispositivos: al cerrar sesión se borra el celular propio (registrar uno lo frena el disparador). navegadores: lo mismo, pero con quitar_navegador.
      execute format('create policy "vetados no entran" on public.%I as restrictive for all to authenticated using (not (select public.es_vetado())) with check (not (select public.es_vetado()))', t);
    end if;
    execute format('drop trigger if exists frenar_vetado on public.%I', t);
    -- vetos: apelar escribe ahí. socios: eliminar la cuenta desvincula el carnet (solo cambian la fila propia).
    if t in ('dispositivos', 'navegadores') then
      execute format('create trigger frenar_vetado before insert or update on public.%I for each statement execute function public.frenar_vetado()', t);
    elsif t not in ('vetos', 'socios') then
      execute format('create trigger frenar_vetado before insert or update or delete on public.%I for each statement execute function public.frenar_vetado()', t);
    end if;
  end loop;
end $$;
select public.frenar_vetados_en_tablas();

-- 8. Cada 30 segundos. Con un pg_cron viejo, que no sabe de segundos, cada minuto.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.schedule('ceq-notificaciones-web', '30 seconds', 'select public.mandar_notificaciones_web()');
    exception when others then
      perform cron.schedule('ceq-notificaciones-web', '* * * * *', 'select public.mandar_notificaciones_web()');
    end;
  end if;
end $$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231120000_notificaciones_web';
  end if;
end $control$;
