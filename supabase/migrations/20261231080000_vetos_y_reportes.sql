-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231080000_vetos_y_reportes';
    if hay then
      raise exception 'La migración 20261231080000_vetos_y_reportes es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Reportes falsos, veto de cuentas y apelación (pedido de Josie, 30/12/2026).
--  * El CEQ ve en el panel quién hizo cada reporte y cuántos de los suyos se desestimaron.
--  * Una persona de la administración puede vetar una cuenta (nunca es automático), con motivo. Queda quién y cuándo.
--    Se veta a quien hizo un reporte falso o a quien publicó una tutoría. No se puede vetar a un admin ni a uno mismo.
--  * El veto dura un semestre (ver fin_de_suspension) y termina solo ese día: es_vetado() mira la fecha, así que no
--    depende de la app ni de una tarea programada. El CEQ lo puede levantar antes.
--  * La persona vetada solo puede: leer su perfil y su veto, apelar una vez, cerrar sesión y eliminar su cuenta.
--    Se cumple en la base, no solo en la pantalla: cada tabla lleva una política restrictiva (lecturas y cambios
--    directos) y un disparador (los cambios que hacen las funciones "security definer").
--    TABLA NUEVA: después de crearla hay que correr  select public.frenar_vetados_en_tablas();
--    (politicas.sql falla si alguna quedó sin el freno).
--  * Si elimina la cuenta y vuelve con el mismo correo, el veto la sigue hasta la misma fecha. Para eso se guarda
--    una huella del correo (sha256 con una clave propia de la base), no el correo, y se borra al terminar.
-- Y los puntos M4 a M6 de la auditoría del 30/12:
--  * M4: la lista de tutorías ya no trae los números: se piden de a uno, con tope por día.
--  * M5: el primer reporte abierto de una publicación avisa a la administración, y el panel dice de qué cuenta es.
--  * M6: a quien el CEQ le sacó una publicación, la siguiente le queda pendiente de revisión aunque cree otra cuenta
--    con el mismo correo.
-- Se puede ejecutar más de una vez.

-- 1) Huella del correo -------------------------------------------------
create table if not exists public.clave_huellas (
  id     boolean primary key default true check (id),
  clave  text not null
);
alter table public.clave_huellas enable row level security;
revoke all on public.clave_huellas from anon, authenticated;
insert into public.clave_huellas (clave) values (gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;

-- El mismo buzón escrito distinto (mayúsculas, "+algo", puntos de Gmail) da la misma huella.
create or replace function public.huella_correo(p_correo text) returns text
language plpgsql stable security definer set search_path = public as $$
declare c text := lower(btrim(coalesce(p_correo, ''))); usuario text; dominio text;
begin
  if position('@' in c) < 2 then return null; end if;
  usuario := split_part(split_part(c, '@', 1), '+', 1);
  dominio := split_part(c, '@', 2);
  if dominio in ('gmail.com', 'googlemail.com') then usuario := replace(usuario, '.', ''); dominio := 'gmail.com'; end if;
  return encode(sha256(convert_to((select k.clave from public.clave_huellas k) || ':' || usuario || '@' || dominio, 'UTF8')), 'hex');
end $$;
revoke all on function public.huella_correo(text) from public, anon, authenticated;

-- 2) Vetos ---------------------------------------------------------------
-- Cuánto dura una suspensión: un semestre, contado como seis meses. Es el único lugar de la base que lo dice
-- (en los textos está en src/lib/legal.ts; una prueba compara los dos).
create or replace function public.fin_de_suspension() returns date
language sql stable set search_path = public as $$
  select ((now() at time zone 'America/Asuncion')::date + interval '6 months')::date;
$$;
revoke all on function public.fin_de_suspension() from public, anon, authenticated;

alter table public.perfiles add column if not exists vetado boolean not null default false;

create table if not exists public.vetos (
  id              uuid primary key default gen_random_uuid(),
  -- Sin cuenta (null): la persona la eliminó. El veto espera por si vuelve con el mismo correo.
  usuario_id      uuid references auth.users(id) on delete set null,
  huella          text,
  motivo          text not null check (char_length(btrim(motivo)) between 10 and 300),
  -- Se comprueba al final: al eliminar una cuenta, el reporte y las marcas de esta fila se borran en cadena y sin orden fijo.
  reporte_id      uuid references public.tutorias_reportes(id) on delete set null deferrable initially deferred,
  vetado_por      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  -- El día en que termina: desde las 0:00 de ese día (hora de Paraguay) la cuenta vuelve a entrar.
  hasta           date not null default public.fin_de_suspension(),
  apelacion       text check (apelacion is null or char_length(apelacion) between 10 and 1000),
  apelada_en      timestamptz,
  respuesta       text check (respuesta is null or char_length(respuesta) <= 500),
  respondida_en   timestamptz,
  respondida_por  uuid references auth.users(id) on delete set null,
  levantado_en    timestamptz,
  levantado_por   uuid references auth.users(id) on delete set null
);
create unique index if not exists vetos_uno_activo on public.vetos (usuario_id) where levantado_en is null and usuario_id is not null;
create index if not exists vetos_huella_idx on public.vetos (huella) where levantado_en is null and usuario_id is null;
alter table public.vetos enable row level security;
-- Nadie toca la tabla directo: la administración y la persona vetada pasan por las funciones de abajo.
revoke all on public.vetos from anon, authenticated;

-- ¿Esa cuenta está vetada hoy? La marca del perfil sola no alcanza: tiene que haber un veto sin levantar y sin terminar.
-- Un admin nunca lo está.
create or replace function public.cuenta_vetada(p_usuario uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = p_usuario and vetado and rol <> 'admin')
     and exists (select 1 from public.vetos where usuario_id = p_usuario and levantado_en is null and hasta > (now() at time zone 'America/Asuncion')::date);
$$;
revoke all on function public.cuenta_vetada(uuid) from public, anon, authenticated;

-- ¿La cuenta de esta sesión está vetada?
create or replace function public.es_vetado() returns boolean
language sql stable security definer set search_path = public as $$
  select public.cuenta_vetada(auth.uid());
$$;
revoke all on function public.es_vetado() from public, anon;
grant execute on function public.es_vetado() to authenticated;

-- Quien valida carnets y está vetado deja de poder validar.
create or replace function public.es_validador()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and (rol = 'admin' or (rol = 'validador' and not public.cuenta_vetada(id))));
$$;

-- La marca solo la cambian las funciones del veto, y una cuenta vetada no puede pasar a admin.
create or replace function public.proteger_vetado() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.vetado is distinct from old.vetado and current_user in ('authenticated', 'anon') then
    raise exception 'La suspensión se maneja desde el panel del CEQ.';
  end if;
  if new.rol = 'admin' and old.rol <> 'admin' and new.vetado and auth.uid() is not null then
    raise exception 'Esa cuenta está suspendida: levantá la suspensión antes de darle la administración.';
  end if;
  return new;
end $$;
drop trigger if exists perfiles_proteger_vetado on public.perfiles;
create trigger perfiles_proteger_vetado before update on public.perfiles for each row execute function public.proteger_vetado();

-- Al eliminar la cuenta se borra lo que escribió en la apelación; si el veto ya estaba levantado, se borra entero.
create or replace function public.vetos_sin_cuenta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_when = 'BEFORE' then
    -- Una apelación sin responder se anula: si vuelve, puede apelar de nuevo. Una ya respondida no se repite.
    if new.respondida_en is null then new.apelada_en := null; end if;
    new.apelacion := null;
    return new;
  end if;
  delete from public.vetos where id = new.id and levantado_en is not null;
  return null;
end $$;
revoke all on function public.vetos_sin_cuenta() from public, anon, authenticated;
drop trigger if exists vetos_sin_cuenta_antes on public.vetos;
create trigger vetos_sin_cuenta_antes before update on public.vetos for each row
  when (old.usuario_id is not null and new.usuario_id is null) execute function public.vetos_sin_cuenta();
drop trigger if exists vetos_sin_cuenta_despues on public.vetos;
create trigger vetos_sin_cuenta_despues after update on public.vetos for each row
  when (new.usuario_id is null and new.levantado_en is not null) execute function public.vetos_sin_cuenta();

-- Guarda como terminados los vetos que llegaron a su fecha: saca la marca del perfil y borra la huella (y el veto entero, si la
-- cuenta ya no existe: vetos_sin_cuenta). El acceso ya volvió antes, con la fecha; esto solo ordena.
-- La corre pg_cron cada noche, y también la persona al abrir la app (solo lo suyo).
create or replace function public.terminar_vetos(p_usuario uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'America/Asuncion')::date; cuentas uuid[];
begin
  -- Sin nada para terminar no se toca ninguna tabla: a quien sigue vetado lo frenaría el disparador.
  if not exists (select 1 from public.vetos where levantado_en is null and hasta <= hoy and (p_usuario is null or usuario_id = p_usuario)) then return; end if;
  with t as (
    update public.vetos set levantado_en = hasta::timestamp at time zone 'America/Asuncion', huella = null
     where levantado_en is null and hasta <= hoy and (p_usuario is null or usuario_id = p_usuario) returning usuario_id
  ) select array_agg(usuario_id) into cuentas from t;
  update public.perfiles set vetado = false where vetado and id = any(cuentas);
end $$;
revoke all on function public.terminar_vetos(uuid) from public, anon, authenticated;

-- Todos los días a las 0:05 de Paraguay (03:05 UTC), solo donde existe pg_cron.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ceq-terminar-suspensiones', '5 3 * * *', 'select public.terminar_vetos()');
  end if;
end $$;

-- Cuenta nueva con el correo de una cuenta vetada que se eliminó: el veto la sigue.
create or replace function public.retomar_veto() returns trigger
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.vetos
   where usuario_id is null and levantado_en is null and hasta > (now() at time zone 'America/Asuncion')::date
     and huella = public.huella_correo((select u.email from auth.users u where u.id = new.id))
   order by created_at limit 1 for update;
  if v is not null then
    update public.vetos set usuario_id = new.id where id = v;
    update public.perfiles set vetado = true where id = new.id;
  end if;
  return null;
exception when others then
  -- Un problema acá no puede dejar a nadie sin poder registrarse.
  raise warning 'No se pudo revisar el veto de una cuenta nueva: %', sqlerrm;
  return null;
end $$;
revoke all on function public.retomar_veto() from public, anon, authenticated;
drop trigger if exists perfiles_retomar_veto on public.perfiles;
create trigger perfiles_retomar_veto after insert on public.perfiles for each row execute function public.retomar_veto();

-- 3) El freno en todas las tablas -----------------------------------------
create or replace function public.frenar_vetado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Lo que se borra en cadena al eliminar la cuenta pasa por otro disparador: eso sí se permite.
  if pg_trigger_depth() <= 1 and public.es_vetado() then
    raise exception 'El CEQ suspendió tu cuenta. Actualizá la app y volvé a abrirla para ver el motivo y apelar.';
  end if;
  return null;
end $$;
revoke all on function public.frenar_vetado() from public, anon, authenticated;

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
      -- dispositivos: al cerrar sesión se borra el celular propio (registrar uno lo frena el disparador).
      execute format('create policy "vetados no entran" on public.%I as restrictive for all to authenticated using (not (select public.es_vetado())) with check (not (select public.es_vetado()))', t);
    end if;
    execute format('drop trigger if exists frenar_vetado on public.%I', t);
    -- vetos: apelar escribe ahí. socios: eliminar la cuenta desvincula el carnet (solo cambian la fila propia).
    if t = 'dispositivos' then
      execute 'create trigger frenar_vetado before insert or update on public.dispositivos for each statement execute function public.frenar_vetado()';
    elsif t not in ('vetos', 'socios') then
      execute format('create trigger frenar_vetado before insert or update or delete on public.%I for each statement execute function public.frenar_vetado()', t);
    end if;
  end loop;
end $$;
revoke all on function public.frenar_vetados_en_tablas() from public, anon, authenticated;

-- Fotos: una cuenta vetada no sube ni reemplaza archivos (borrar los suyos, sí: hace falta para eliminar la cuenta).
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  drop policy if exists "vetados no suben" on storage.objects;
  create policy "vetados no suben" on storage.objects as restrictive for insert to authenticated with check (not (select public.es_vetado()));
  drop policy if exists "vetados no reemplazan" on storage.objects;
  create policy "vetados no reemplazan" on storage.objects as restrictive for update to authenticated using (not (select public.es_vetado())) with check (not (select public.es_vetado()));
end $$;

create or replace function public.asistente_turno(p_usuario uuid) returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  a public.asistente_ajustes;
  desde timestamptz := date_trunc('day', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion';
begin
  select * into a from public.asistente_ajustes where id;
  if not coalesce(a.activo, false) then return 'desactivado'; end if;
  -- La función de Curie entra con la clave de servicio: el veto se mira acá.
  if public.cuenta_vetada(p_usuario) then return 'desactivado'; end if;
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

-- 4) Vetar, apelar y resolver ----------------------------------------------
-- Una notificación a cada admin (menos a quienes tienen algo que ver), como con los carnets. Sin textos escritos por estudiantes.
create or replace function public.avisar_administracion(p_titulo text, p_cuerpo text, p_ruta text, p_menos uuid[]) returns void
language sql security definer set search_path = public as $$
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  select 'mensaje', p_titulo, p_cuerpo, p_ruta, p.id, now(), null from public.perfiles p where p.rol = 'admin' and not (p.id = any(array_remove(coalesce(p_menos, '{}'), null)));
$$;
revoke all on function public.avisar_administracion(text, text, text, uuid[]) from public, anon, authenticated;

-- Lo común a los dos casos de abajo. No se llama directo: cada uno revisa antes que haya un motivo real para esa persona.
create or replace function public.poner_veto(p_usuario uuid, p_motivo text, p_reporte uuid) returns void
language plpgsql security definer set search_path = public as $$
declare elrol text; ya boolean; m text := btrim(coalesce(p_motivo, ''));
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede suspender una cuenta.'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés suspender tu propia cuenta.'; end if;
  if char_length(m) not between 10 and 300 then raise exception 'Escribí el motivo (entre 10 y 300 letras): lo va a leer la persona suspendida.'; end if;
  perform public.terminar_vetos(p_usuario);
  -- Se bloquea la fila: si a la vez le están dando la administración, uno de los dos espera al otro.
  select rol::text, vetado into elrol, ya from public.perfiles where id = p_usuario for update;
  if elrol is null then raise exception 'Esa cuenta ya no existe.'; end if;
  if elrol = 'admin' then raise exception 'No se puede suspender una cuenta de administración.'; end if;
  if ya then raise exception 'Esa cuenta ya está suspendida.'; end if;
  insert into public.vetos (usuario_id, huella, motivo, reporte_id, vetado_por)
  values (p_usuario, public.huella_correo((select email from auth.users where id = p_usuario)), m, p_reporte, auth.uid());
  update public.perfiles set vetado = true where id = p_usuario;
  -- Deja de recibir notificaciones.
  delete from public.dispositivos where usuario_id = p_usuario;
end $$;
revoke all on function public.poner_veto(uuid, text, uuid) from public, anon, authenticated;

-- A quien hizo un reporte falso.
-- Siempre desde un reporte de esa persona que quien decide pueda ver: nunca uno contra su propia publicación. El mensaje es el
-- mismo que con un reporte que no existe, y no se frena "porque te reportó": decirlo sería contar quién fue.
create or replace function public.vetar_cuenta(p_usuario uuid, p_motivo text, p_reporte uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede suspender una cuenta.'; end if;
  if not exists (select 1 from public.tutorias_reportes where id = p_reporte and usuario_id = p_usuario and tutor_id <> auth.uid()) then
    raise exception 'No encontramos ese reporte. Actualizá la lista.';
  end if;
  perform public.poner_veto(p_usuario, p_motivo, p_reporte);
end $$;
revoke all on function public.vetar_cuenta(uuid, text, uuid) from public, anon;
grant execute on function public.vetar_cuenta(uuid, text, uuid) to authenticated;

-- A quien publicó una tutoría: además se saca la publicación. No vuelve sola cuando termina: la tiene que aprobar el CEQ.
create or replace function public.vetar_tutor(p_tutoria uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare tutor uuid;
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede suspender una cuenta.'; end if;
  select usuario_id into tutor from public.tutorias where id = p_tutoria for update;
  if tutor is null then raise exception 'Esa publicación ya no existe. Actualizá la lista.'; end if;
  perform public.poner_veto(tutor, p_motivo, null);
  perform public.moderar_tutoria(p_tutoria, 'quitar', p_motivo);
end $$;
revoke all on function public.vetar_tutor(uuid, text) from public, anon;
grant execute on function public.vetar_tutor(uuid, text) to authenticated;

-- Lo que ve la persona vetada (no dice quién la vetó ni a quién había reportado).
create or replace function public.mi_veto()
returns table (motivo text, desde timestamptz, hasta date, apelacion text, apelada_en timestamptz, respuesta text, respondida_en timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  -- Si ya terminó, se saca la marca en el momento: la app ve que no hay veto y se abre.
  perform public.terminar_vetos(auth.uid());
  return query
  select v.motivo, v.created_at, v.hasta, v.apelacion, v.apelada_en, v.respuesta, v.respondida_en
  from public.vetos v where v.usuario_id = auth.uid() and v.levantado_en is null and public.es_vetado();
end $$;
revoke all on function public.mi_veto() from public, anon;
grant execute on function public.mi_veto() to authenticated;

-- El aviso sale de un disparador: la persona vetada no puede escribir en notificaciones, ni siquiera por una función.
create or replace function public.avisar_apelacion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.avisar_administracion('Apelación de una suspensión', 'Una persona suspendida pidió que revisen su caso. Miralo en el panel.', '/admin/vetos', array[new.usuario_id]);
  return null;
end $$;
revoke all on function public.avisar_apelacion() from public, anon, authenticated;
drop trigger if exists vetos_avisar_apelacion on public.vetos;
create trigger vetos_avisar_apelacion after update on public.vetos for each row
  when (old.apelada_en is null and new.apelada_en is not null) execute function public.avisar_apelacion();

create or replace function public.apelar_veto(p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.vetos; x text := btrim(coalesce(p_texto, ''));
begin
  select * into v from public.vetos where usuario_id = auth.uid() and levantado_en is null and public.es_vetado() for update;
  if v.id is null then raise exception 'Tu cuenta no está suspendida. Cerrá la app y volvé a abrirla.'; end if;
  if v.apelada_en is not null then raise exception 'Ya mandaste tu apelación.'; end if;
  if char_length(x) not between 10 and 1000 then raise exception 'Contanos qué pasó (entre 10 y 1000 letras).'; end if;
  update public.vetos set apelacion = x, apelada_en = now() where id = v.id;
end $$;
revoke all on function public.apelar_veto(text) from public, anon;
grant execute on function public.apelar_veto(text) to authenticated;

-- Panel: cuentas vetadas ('activos') o las que ya se levantaron o terminaron ('levantados').
create or replace function public.vetos_para_panel(p_filtro text default 'activos')
returns table (id uuid, nombre text, correo text, motivo text, created_at timestamptz, vetado_por text, apelacion text, apelada_en timestamptz,
               respuesta text, respondida_en timestamptz, respondida_por text, levantado_en timestamptz, levantado_por text, hasta date, terminado boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede ver esto.'; end if;
  perform public.terminar_vetos();
  return query
  select v.id, p.nombre, u.email::text, v.motivo, v.created_at, a.nombre, v.apelacion, v.apelada_en, v.respuesta, v.respondida_en, r.nombre, v.levantado_en, l.nombre, v.hasta,
         coalesce(v.levantado_en >= v.hasta::timestamp at time zone 'America/Asuncion', false)
  from public.vetos v
  left join public.perfiles p on p.id = v.usuario_id
  left join auth.users u on u.id = v.usuario_id
  left join public.perfiles a on a.id = v.vetado_por
  left join public.perfiles r on r.id = v.respondida_por
  left join public.perfiles l on l.id = v.levantado_por
  where (p_filtro = 'levantados') = (v.levantado_en is not null)
  order by (v.apelada_en is not null and v.respondida_en is null and v.levantado_en is null) desc, coalesce(v.levantado_en, v.created_at) desc
  limit 200;
end $$;
revoke all on function public.vetos_para_panel(text) from public, anon;
grant execute on function public.vetos_para_panel(text) to authenticated;

-- Levantar el veto (con o sin apelación) o contestar una apelación manteniéndolo.
create or replace function public.resolver_veto(p_veto uuid, p_levantar boolean, p_respuesta text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v public.vetos; x text := nullif(btrim(coalesce(p_respuesta, '')), '');
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede resolver una suspensión.'; end if;
  if char_length(x) > 500 then raise exception 'La respuesta puede tener hasta 500 letras.'; end if;
  select * into v from public.vetos where id = p_veto for update;
  if v.id is null or v.levantado_en is not null or v.hasta <= (now() at time zone 'America/Asuncion')::date then raise exception 'Esa suspensión ya no está activa. Actualizá la lista.'; end if;
  if coalesce(p_levantar, false) then
    if v.usuario_id is null then
      -- La cuenta ya no existe: no hay nada que guardar.
      delete from public.vetos where id = v.id;
      return;
    end if;
    update public.vetos set levantado_en = now(), levantado_por = auth.uid(), huella = null, respuesta = coalesce(x, respuesta),
           respondida_en = case when apelada_en is not null then coalesce(respondida_en, now()) end,
           respondida_por = case when apelada_en is not null then coalesce(respondida_por, auth.uid()) end
     where id = v.id;
    update public.perfiles set vetado = false where id = v.usuario_id;
  else
    if v.apelada_en is null then raise exception 'No hay una apelación para contestar.'; end if;
    if v.respondida_en is not null then raise exception 'Esa apelación ya se contestó. Actualizá la lista.'; end if;
    if x is null or char_length(x) < 5 then raise exception 'Escribí la respuesta: la va a leer la persona suspendida.'; end if;
    update public.vetos set respuesta = x, respondida_en = now(), respondida_por = auth.uid() where id = v.id;
  end if;
end $$;
revoke all on function public.resolver_veto(uuid, boolean, text) from public, anon;
grant execute on function public.resolver_veto(uuid, boolean, text) to authenticated;

create or replace function public.apelaciones_por_revisar() returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(public.es_admin(), false) then
    (select count(*)::int from public.vetos where apelada_en is not null and respondida_en is null and levantado_en is null
       and hasta > (now() at time zone 'America/Asuncion')::date) else 0 end;
$$;
revoke all on function public.apelaciones_por_revisar() from public, anon;
grant execute on function public.apelaciones_por_revisar() to authenticated;

-- 5) Tutorías ---------------------------------------------------------------
-- A quién le sacó el CEQ una publicación (solo la huella del correo). Se borra al volver a aprobarle una.
create table if not exists public.tutorias_sacadas (
  huella      text primary key,
  created_at  timestamptz not null default now()
);
alter table public.tutorias_sacadas enable row level security;
revoke all on public.tutorias_sacadas from anon, authenticated;

create or replace function public.tutorias_antes() returns trigger language plpgsql security definer set search_path = public as $$
declare m text; limpias text[] := '{}'; admin boolean := coalesce(public.es_admin(), false);
begin
  -- Con su propia publicación, quien administra es una persona más: no la aprueba ni la vuelve a publicar.
  admin := admin and (case tg_op when 'INSERT' then new.usuario_id else old.usuario_id end) is distinct from auth.uid();
  new.nombre := btrim(new.nombre);
  new.descripcion := btrim(coalesce(new.descripcion, ''));
  foreach m in array new.materias loop
    m := btrim(regexp_replace(coalesce(m, ''), '\s+', ' ', 'g'));
    if m is null or char_length(m) not between 2 and 60 then
      raise exception 'Cada materia tiene que tener entre 2 y 60 letras.';
    end if;
    if not exists (select 1 from unnest(limpias) x where lower(x) = lower(m)) then limpias := limpias || m; end if;
  end loop;
  new.materias := limpias;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if not admin then
      new.created_at := now();
      new.usuario_id := auth.uid();
      new.pausada := false;
      new.motivo_quitada := null;
      new.moderacion := case when public.tutorias_aprobacion_previa() then 'pendiente' else 'aprobada' end;
      new.consentimiento_en := now();
      -- El CEQ ya le había sacado una publicación (aunque haya eliminado la cuenta y vuelto): espera su revisión.
      if exists (select 1 from public.tutorias_sacadas x join auth.users u on u.id = auth.uid() where x.huella = public.huella_correo(u.email)) then
        new.moderacion := 'pendiente';
      end if;
    end if;
  elsif not admin then
    new.usuario_id := old.usuario_id;
    new.created_at := old.created_at;
    new.motivo_quitada := old.motivo_quitada;
    new.moderacion := old.moderacion;
    new.consentimiento_en := old.consentimiento_en;
    if (new.nombre, new.materias, new.modalidad, new.whatsapp, new.descripcion) is distinct from (old.nombre, old.materias, old.modalidad, old.whatsapp, old.descripcion) then
      if old.moderacion = 'quitada' then
        raise exception 'El CEQ sacó esta publicación. Escribinos si querés que la revisemos de nuevo.';
      end if;
      if public.tutorias_aprobacion_previa() then new.moderacion := 'pendiente'; end if;
      if new.whatsapp is distinct from old.whatsapp then new.consentimiento_en := now(); end if;
    end if;
  end if;
  return new;
end $$;

-- Tampoco borra la suya si el CEQ la sacó, ni lee los reportes contra ella.
drop policy if exists "borrar mi tutoria" on public.tutorias;
create policy "borrar mi tutoria" on public.tutorias for delete to authenticated
  using (case when usuario_id = (select auth.uid()) then moderacion <> 'quitada' else (select public.es_admin()) end);
drop policy if exists "admin ve reportes de tutorias" on public.tutorias_reportes;
create policy "admin ve reportes de tutorias" on public.tutorias_reportes for select to authenticated
  using ((select public.es_admin()) and tutor_id <> (select auth.uid()));

-- Lo que ven los demás: sin el número (se pide aparte) y sin lo de cuentas vetadas.
drop view if exists public.tutorias_publicas;
create view public.tutorias_publicas with (security_barrier = true) as
select t.id, t.nombre, t.materias, t.modalidad, t.descripcion, t.created_at, (t.usuario_id = auth.uid()) as es_mia
from public.tutorias t
where t.moderacion = 'aprobada' and not t.pausada
  and not (select public.es_vetado())
  and not exists (select 1 from public.perfiles p join public.vetos v on v.usuario_id = p.id and v.levantado_en is null and v.hasta > (now() at time zone 'America/Asuncion')::date
                  where p.id = t.usuario_id and p.vetado and p.rol <> 'admin')
  and not exists (select 1 from public.tutorias_bloqueos b
                  where (b.usuario_id = auth.uid() and b.tutor_id = t.usuario_id)
                     or (b.tutor_id = auth.uid() and b.usuario_id = t.usuario_id));
revoke all on public.tutorias_publicas from anon, public, authenticated;
grant select on public.tutorias_publicas to authenticated;

-- Cuántos números pidió cada cuenta hoy (no cuáles). Se borra al otro día que pide.
create table if not exists public.tutorias_numeros_pedidos (
  usuario_id  uuid not null references auth.users(id) on delete cascade,
  dia         date not null,
  cantidad    int not null default 1,
  primary key (usuario_id, dia)
);
alter table public.tutorias_numeros_pedidos enable row level security;
revoke all on public.tutorias_numeros_pedidos from anon, authenticated;

create or replace function public.whatsapp_de_tutoria(p_tutoria uuid) returns text
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); hoy date := (now() at time zone 'America/Asuncion')::date; n int; w text;
begin
  if yo is null then raise exception 'Tenés que iniciar sesión.'; end if;
  if not exists (select 1 from public.tutorias_publicas where id = p_tutoria) then raise exception 'Esa publicación ya no está disponible.'; end if;
  delete from public.tutorias_numeros_pedidos where usuario_id = yo and dia < hoy;
  insert into public.tutorias_numeros_pedidos as c (usuario_id, dia) values (yo, hoy)
  on conflict (usuario_id, dia) do update set cantidad = c.cantidad + 1 returning cantidad into n;
  if n > 40 then raise exception 'Ya pediste muchos números hoy. Probá de nuevo mañana.'; end if;
  select whatsapp into w from public.tutorias where id = p_tutoria;
  return w;
end $$;
revoke all on function public.whatsapp_de_tutoria(uuid) from public, anon;
grant execute on function public.whatsapp_de_tutoria(uuid) to authenticated;

-- Cómo terminó cada reporte: así se ve cuántos de una persona se desestimaron.
alter table public.tutorias_reportes add column if not exists resultado text;
alter table public.tutorias_reportes drop constraint if exists tutorias_reportes_resultado;
alter table public.tutorias_reportes add constraint tutorias_reportes_resultado check (resultado is null or resultado in ('mantenida', 'quitada'));

create or replace function public.reportar_tutoria(p_tutoria uuid, p_motivo text, p_detalle text default null)
returns void language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); tutor uuid; nuevo boolean;
begin
  if yo is null then raise exception 'Tenés que iniciar sesión.'; end if;
  if not exists (select 1 from public.tutorias_publicas where id = p_tutoria and not es_mia) then
    raise exception 'Esa publicación ya no está disponible.';
  end if;
  if (select count(*) from public.tutorias_reportes where usuario_id = yo and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Ya mandaste muchos reportes hoy. Probá de nuevo mañana.';
  end if;
  select usuario_id into tutor from public.tutorias where id = p_tutoria for update;
  if tutor is null then raise exception 'Esa publicación ya no está disponible.'; end if;
  insert into public.tutorias_reportes (tutoria_id, tutor_id, usuario_id, motivo, detalle)
  values (p_tutoria, tutor, yo, p_motivo, nullif(btrim(coalesce(p_detalle, '')), ''))
  on conflict (tutor_id, usuario_id) where not resuelto do nothing;
  nuevo := found;
  -- Solo con el primero que queda abierto: los demás se ven juntos en el panel. A la persona reportada no le llega, aunque administre.
  if nuevo and (select count(*) from public.tutorias_reportes where tutor_id = tutor and not resuelto) = 1 then
    perform public.avisar_administracion('Tutoría reportada', 'Reportaron una publicación de Tutorías. Sigue visible hasta que la revisen en el panel.', '/admin/tutorias', array[yo, tutor]);
  end if;
end $$;
revoke all on function public.reportar_tutoria(uuid, text, text) from public, anon;
grant execute on function public.reportar_tutoria(uuid, text, text) to authenticated;

-- Es la única persona con administración: nadie más puede revisar lo suyo, y el panel se lo dice.
create or replace function public.unico_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.es_admin(), false) and not exists (select 1 from public.perfiles where rol = 'admin' and id <> auth.uid());
$$;
revoke all on function public.unico_admin() from public, anon, authenticated;

-- El panel ahora dice de qué cuenta es cada publicación (el nombre publicado lo escribe la persona).
-- La propia no se revisa: no dice si tiene reportes, salvo que no haya nadie más para mirarlos (sin_revisor).
drop function if exists public.tutorias_para_moderar(text);
create function public.tutorias_para_moderar(p_filtro text default 'revisar')
returns table (id uuid, nombre text, materias text[], modalidad text, whatsapp text, descripcion text, moderacion text, pausada boolean, created_at timestamptz,
               reportes int, cuenta_nombre text, cuenta_correo text, cuenta_vetada boolean, sacada_antes boolean, es_mia boolean, sin_revisor boolean, cuenta_admin boolean)
language plpgsql stable security definer set search_path = public as $$
declare yo uuid := auth.uid(); solo boolean := public.unico_admin();
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede ver esto.'; end if;
  return query
  select t.id, t.nombre, t.materias, t.modalidad, t.whatsapp, t.descripcion, t.moderacion, t.pausada, t.created_at,
         case when t.usuario_id <> yo or solo then (select count(*)::int from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto) else 0 end,
         p.nombre, u.email::text, public.cuenta_vetada(t.usuario_id),
         exists (select 1 from public.tutorias_sacadas x where x.huella = public.huella_correo(u.email)),
         t.usuario_id = yo, t.usuario_id = yo and solo, coalesce(p.rol = 'admin', false)
  from public.tutorias t join auth.users u on u.id = t.usuario_id left join public.perfiles p on p.id = t.usuario_id
  where case p_filtro
          when 'publicadas' then t.moderacion = 'aprobada'
          when 'quitadas' then t.moderacion = 'quitada'
          else (t.usuario_id <> yo or solo) and (t.moderacion = 'pendiente' or exists (select 1 from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto))
        end
  order by t.created_at desc
  limit 200;
end $$;
revoke all on function public.tutorias_para_moderar(text) from public, anon;
grant execute on function public.tutorias_para_moderar(text) to authenticated;

-- El número del panel cuenta lo mismo que la lista.
create or replace function public.tutorias_por_revisar() returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(public.es_admin(), false) then
    (select count(*)::int from public.tutorias t where (t.usuario_id <> auth.uid() or public.unico_admin())
       and (t.moderacion = 'pendiente' or exists (select 1 from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto)))
    else 0 end;
$$;
revoke all on function public.tutorias_por_revisar() from public, anon;
grant execute on function public.tutorias_por_revisar() to authenticated;

-- Quién reportó una publicación (los abiertos y los ya resueltos). Solo la administración: nunca la persona reportada, aunque administre.
-- Los totales de cada persona tampoco cuentan los reportes contra quien mira: la diferencia lo delataría.
create or replace function public.reportes_de_tutoria(p_tutoria uuid)
returns table (id uuid, motivo text, detalle text, created_at timestamptz, resuelto boolean, resultado text,
               cuenta_id uuid, cuenta_nombre text, cuenta_correo text, cuenta_admin boolean, cuenta_vetada boolean, hechos int, desestimados int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede ver esto.'; end if;
  return query
  select r.id, r.motivo, r.detalle, r.created_at, r.resuelto, r.resultado, r.usuario_id, p.nombre, u.email::text,
         coalesce(p.rol = 'admin', false), public.cuenta_vetada(r.usuario_id),
         (select count(*)::int from public.tutorias_reportes x where x.usuario_id = r.usuario_id and x.tutor_id <> auth.uid()),
         (select count(*)::int from public.tutorias_reportes x where x.usuario_id = r.usuario_id and x.resultado = 'mantenida' and x.tutor_id <> auth.uid())
  from public.tutorias_reportes r left join auth.users u on u.id = r.usuario_id left join public.perfiles p on p.id = r.usuario_id
  where r.tutor_id = (select t.usuario_id from public.tutorias t where t.id = p_tutoria and t.usuario_id <> auth.uid())
  order by r.resuelto, r.created_at desc
  limit 100;
end $$;
revoke all on function public.reportes_de_tutoria(uuid) from public, anon;
grant execute on function public.reportes_de_tutoria(uuid) to authenticated;

create or replace function public.moderar_tutoria(p_tutoria uuid, p_decision text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare dueno uuid; h text;
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede moderar.'; end if;
  if exists (select 1 from public.tutorias where id = p_tutoria and usuario_id = auth.uid()) then
    raise exception 'Es tu publicación: la tiene que revisar otra persona del CEQ.';
  end if;
  if p_decision = 'aprobar' then
    update public.tutorias set moderacion = 'aprobada', motivo_quitada = null where id = p_tutoria returning usuario_id into dueno;
  elsif p_decision = 'quitar' then
    update public.tutorias set moderacion = 'quitada', motivo_quitada = left(nullif(btrim(coalesce(p_motivo, '')), ''), 300) where id = p_tutoria returning usuario_id into dueno;
  else
    raise exception 'Decisión desconocida.';
  end if;
  if dueno is null then raise exception 'Esa publicación ya no existe. Actualizá la lista.'; end if;
  update public.tutorias_reportes set resuelto = true, resultado = case p_decision when 'aprobar' then 'mantenida' else 'quitada' end
   where not resuelto and (tutoria_id = p_tutoria or tutor_id = dueno);
  h := public.huella_correo((select email from auth.users where id = dueno));
  if p_decision = 'aprobar' then delete from public.tutorias_sacadas where huella = h;
  elsif h is not null then insert into public.tutorias_sacadas (huella) values (h) on conflict do nothing;
  end if;
end $$;
revoke all on function public.moderar_tutoria(uuid, text, text) from public, anon;
grant execute on function public.moderar_tutoria(uuid, text, text) to authenticated;

-- 6) Al final, con todas las tablas ya creadas.
select public.frenar_vetados_en_tablas();

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231080000_vetos_y_reportes';
  end if;
end $control$;
