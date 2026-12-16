-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261216010000_invitaciones_panel_admin';
    if hay then
      raise exception 'La migración 20261216010000_invitaciones_panel_admin es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Invitar admins por correo.
--  * Un admin escribe el correo de otra persona y la invita a ser admin.
--    La invitación vence a los 7 días y se puede reenviar (renueva el
--    plazo) o revocar.
--  * Solo la cuenta con ese correo confirmado la puede aceptar o rechazar,
--    y solo mientras quien invitó siga siendo admin.
--  * A la persona invitada le llega un correo (si está configurado el
--    envío, ver enviar_correo_invitacion_admin) y, si ya tiene cuenta,
--    también una notificación en la app.
--  * Quitar un admin sigue siendo solo con cambiar_rol (solo admins, nunca
--    el rol propio), así que nadie que no sea admin puede sacar a uno.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

create table if not exists public.invitaciones_admin (
  id             uuid primary key default gen_random_uuid(),
  email          text not null check (
                   email = lower(btrim(email))
                   and char_length(email) between 3 and 254
                   and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  invitada_por   uuid references auth.users(id) on delete set null default auth.uid(),
  estado         text not null default 'pendiente'
                 check (estado in ('pendiente', 'aceptada', 'rechazada', 'revocada', 'vencida')),
  vence_en       timestamptz not null default now() + interval '7 days',
  envios         integer not null default 1 check (envios between 1 and 5),
  ultimo_envio   timestamptz not null default now(),
  -- pendiente: falta mandarlo; enviado: se pidió a Brevo; sin_configurar:
  -- no hay clave para mandar correos; error: Brevo no lo aceptó.
  correo_estado  text not null default 'pendiente'
                 check (correo_estado in ('pendiente', 'enviado', 'sin_configurar', 'error')),
  correo_pedido  bigint,  -- id del pedido de pg_net, para ver la respuesta de Brevo
  respondida_en  timestamptz,
  respondida_por uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);
-- Una sola invitación pendiente por correo.
create unique index if not exists invitaciones_admin_una_pendiente
  on public.invitaciones_admin (email) where estado = 'pendiente';
create index if not exists invitaciones_admin_invitada_por_idx
  on public.invitaciones_admin (invitada_por, created_at);
create index if not exists invitaciones_admin_respondida_por_idx
  on public.invitaciones_admin (respondida_por);

alter table public.invitaciones_admin enable row level security;
-- Nadie escribe directo: todo pasa por las funciones de abajo.
revoke all on public.invitaciones_admin from anon, authenticated;
grant select on public.invitaciones_admin to authenticated;
drop policy if exists "admin ve invitaciones" on public.invitaciones_admin;
create policy "admin ve invitaciones" on public.invitaciones_admin for select to authenticated
  using ((select public.es_admin()));

-- ---------------------------------------------------------------
-- Correo de la invitación, por la API de Brevo (pg_net, como el cartero).
-- Usa dos secretos de Supabase Vault que se cargan una vez desde el SQL Editor:
--   select vault.create_secret('<clave de API de Brevo>', 'brevo_api_key');
--   select vault.create_secret('<remitente verificado en Brevo>', 'correo_remitente');
-- Sin esos secretos no manda nada y lo deja como sin_configurar (la
-- invitación igual vale: se ve en la app y le llega la notificación).
-- ---------------------------------------------------------------
create or replace function public.texto_html(t text)
returns text language sql immutable set search_path = public as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''),
    '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$;
revoke all on function public.texto_html(text) from public, anon, authenticated;

create or replace function public.enviar_correo_invitacion_admin(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  inv public.invitaciones_admin;
  clave text;
  remitente text;
  quien text;
  vence text;
  enlace constant text := 'https://ceqinformatica.github.io/abrir.html?ruta=invitacion-admin';
  html text;
  plano text;
  req bigint;
begin
  select * into inv from public.invitaciones_admin where id = p_id;
  if not found then return; end if;
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into clave using 'brevo_api_key';
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into remitente using 'correo_remitente';
  end if;
  if coalesce(btrim(clave), '') = '' or coalesce(btrim(remitente), '') = ''
     or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    update public.invitaciones_admin set correo_estado = 'sin_configurar', correo_pedido = null where id = p_id;
    return;
  end if;
  select left(coalesce(nullif(btrim(p.nombre), ''), 'Un admin del CEQ'), 60) into quien
    from public.perfiles p where p.id = inv.invitada_por;
  quien := coalesce(quien, 'Un admin del CEQ');
  vence := to_char(inv.vence_en at time zone 'America/Asuncion', 'DD/MM/YYYY');
  html := '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#1d2433">'
       || '<h2 style="color:#173874">Te invitaron a ser admin del Portal CEQ</h2>'
       || '<p>' || public.texto_html(quien) || ' te invitó a administrar el Portal CEQ, la app del Centro de Estudiantes de Química.</p>'
       || '<p>Como admin vas a poder publicar avisos, mandar notificaciones, validar carnets y editar carreras, horarios y el reglamento.</p>'
       || '<p style="margin:28px 0"><a href="' || enlace || '" style="background:#2A8FCC;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">Ser admin del Portal CEQ</a></p>'
       || '<p>El link abre la app. Entrá con este mismo correo (' || public.texto_html(inv.email) || ') y tocá <strong>Aceptar</strong>. Si todavía no tenés cuenta, creala con este correo.</p>'
       || '<p style="color:#5b6577;font-size:13px">La invitación vence el ' || vence || '. Si no esperabas este correo, ignoralo: sin aceptar no cambia nada.</p>'
       || '</div>';
  plano := quien || ' te invitó a ser admin del Portal CEQ.' || chr(10) || chr(10)
        || 'Para aceptar, abrí este link y entrá con este mismo correo (' || inv.email || '): ' || enlace || chr(10) || chr(10)
        || 'Si todavía no tenés cuenta, creala con este correo. La invitación vence el ' || vence
        || '. Si no esperabas este correo, ignoralo: sin aceptar no cambia nada.';
  req := net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    body := jsonb_build_object(
      'sender', jsonb_build_object('name', 'Portal CEQ', 'email', btrim(remitente)),
      'to', jsonb_build_array(jsonb_build_object('email', inv.email)),
      'subject', 'Te invitaron a ser admin del Portal CEQ',
      'htmlContent', html,
      'textContent', plano),
    headers := jsonb_build_object('api-key', btrim(clave), 'Content-Type', 'application/json', 'Accept', 'application/json'),
    timeout_milliseconds := 10000
  );
  update public.invitaciones_admin set correo_estado = 'enviado', correo_pedido = req where id = p_id;
exception when others then
  -- Un problema con el correo no frena la invitación: queda marcada para reenviar.
  update public.invitaciones_admin set correo_estado = 'error', correo_pedido = null where id = p_id;
end;
$$;
revoke all on function public.enviar_correo_invitacion_admin(uuid) from public, anon, authenticated;

-- Avisa a la persona invitada: correo y, si ya tiene cuenta con ese correo
-- confirmado, una notificación en la app que abre la invitación.
create or replace function public.avisar_invitacion_admin(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  inv public.invitaciones_admin;
  quien text;
begin
  select * into inv from public.invitaciones_admin where id = p_id;
  if not found then return; end if;
  select left(coalesce(nullif(btrim(p.nombre), ''), 'Un admin del CEQ'), 60) into quien
    from public.perfiles p where p.id = inv.invitada_por;
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  select 'mensaje', 'Te invitaron a ser admin',
         coalesce(quien, 'Un admin del CEQ') || ' te invitó a administrar el Portal CEQ. Tocá para aceptar o rechazar.',
         '/invitacion-admin', u.id, now(), null
    from auth.users u
   where lower(u.email) = inv.email and u.email_confirmed_at is not null;
  perform public.enviar_correo_invitacion_admin(p_id);
end;
$$;
revoke all on function public.avisar_invitacion_admin(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Funciones para el panel (solo admins).
-- ---------------------------------------------------------------
-- Tope por admin: hasta 10 invitaciones distintas con envío en las últimas 24 h (cada una admite unos pocos reenvíos).
-- El candado por admin hace que dos pedidos a la vez no lo pasen.
create or replace function public.puede_mandar_invitacion()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('invitaciones_admin_por:' || coalesce(auth.uid()::text, '')));
  return (select count(*) from public.invitaciones_admin
           where invitada_por = auth.uid() and ultimo_envio > now() - interval '1 day') < 10;
end;
$$;
revoke all on function public.puede_mandar_invitacion() from public, anon, authenticated;

create or replace function public.invitar_admin(p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Escribí un correo válido';
  end if;
  -- Dos admins que invitan al mismo correo a la vez: el segundo espera y ve la primera.
  perform pg_advisory_xact_lock(hashtext('invitacion_admin:' || v_email));
  if exists (select 1 from auth.users u join public.perfiles p on p.id = u.id
              where lower(u.email) = v_email and p.rol = 'admin') then
    raise exception 'Esa cuenta ya es admin';
  end if;
  update public.invitaciones_admin set estado = 'vencida'
   where email = v_email and estado = 'pendiente' and vence_en <= now();
  if exists (select 1 from public.invitaciones_admin where email = v_email and estado = 'pendiente') then
    raise exception 'Ya hay una invitación pendiente para ese correo. Podés reenviarla desde la lista';
  end if;
  if not public.puede_mandar_invitacion() then
    raise exception 'Ya mandaste muchas invitaciones hoy. Probá de nuevo mañana';
  end if;
  insert into public.invitaciones_admin (email, invitada_por) values (v_email, auth.uid())
  returning id into v_id;
  perform public.avisar_invitacion_admin(v_id);
  return v_id;
end;
$$;
revoke all on function public.invitar_admin(text) from public, anon;
grant execute on function public.invitar_admin(text) to authenticated;

-- Reenviar: vuelve a mandar el aviso, renueva los 7 días (aunque ya haya vencido)
-- y la deja a nombre de quien la reenvía.
create or replace function public.reenviar_invitacion_admin(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  inv public.invitaciones_admin;
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  select * into inv from public.invitaciones_admin where id = p_id for update;
  if not found or inv.estado <> 'pendiente' then
    raise exception 'Esa invitación ya no está pendiente';
  end if;
  if exists (select 1 from auth.users u join public.perfiles p on p.id = u.id
              where lower(u.email) = inv.email and p.rol = 'admin') then
    raise exception 'Esa cuenta ya es admin';
  end if;
  if inv.ultimo_envio > now() - interval '10 minutes' then
    raise exception 'Ya la mandaste hace poco. Esperá unos minutos antes de reenviarla';
  end if;
  if inv.envios >= 5 then
    raise exception 'Ya la reenviaste muchas veces. Revocala si hace falta';
  end if;
  if not public.puede_mandar_invitacion() then
    raise exception 'Ya mandaste muchas invitaciones hoy. Probá de nuevo mañana';
  end if;
  -- Queda a nombre de quien la reenvía: si quien invitó dejó de ser admin, la
  -- invitación vuelve a valer con un admin actual.
  update public.invitaciones_admin
     set envios = envios + 1, ultimo_envio = now(), vence_en = now() + interval '7 days',
         correo_estado = 'pendiente', invitada_por = auth.uid()
   where id = p_id;
  perform public.avisar_invitacion_admin(p_id);
end;
$$;
revoke all on function public.reenviar_invitacion_admin(uuid) from public, anon;
grant execute on function public.reenviar_invitacion_admin(uuid) to authenticated;

create or replace function public.revocar_invitacion_admin(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  update public.invitaciones_admin
     set estado = 'revocada', respondida_en = now(), respondida_por = auth.uid()
   where id = p_id and estado = 'pendiente';
  if not found then raise exception 'Esa invitación ya no está pendiente'; end if;
end;
$$;
revoke all on function public.revocar_invitacion_admin(uuid) from public, anon;
grant execute on function public.revocar_invitacion_admin(uuid) to authenticated;

-- Lista para el panel: las últimas 100. Una pendiente con vence_en pasado
-- se muestra como vencida, pero se puede reenviar (renueva el plazo).
create or replace function public.listar_invitaciones_admin()
returns table (
  id uuid, email text, estado text, invitada_por text, creada_en timestamptz,
  vence_en timestamptz, envios integer, ultimo_envio timestamptz,
  correo_estado text, respondida_en timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  return query
    select i.id, i.email, i.estado,
           coalesce(nullif(btrim(p.nombre), ''), u.email::text),
           i.created_at, i.vence_en, i.envios, i.ultimo_envio,
           case when i.correo_estado = 'enviado' and exists (
                       select 1 from net._http_response h
                        where h.id = i.correo_pedido
                          and (h.status_code is null or h.status_code not between 200 and 299))
                then 'error' else i.correo_estado end,
           i.respondida_en
      from public.invitaciones_admin i
      left join public.perfiles p on p.id = i.invitada_por
      left join auth.users u on u.id = i.invitada_por
     order by i.created_at desc
     limit 100;
end;
$$;
revoke all on function public.listar_invitaciones_admin() from public, anon;
grant execute on function public.listar_invitaciones_admin() to authenticated;

-- ---------------------------------------------------------------
-- Funciones para la persona invitada.
-- ---------------------------------------------------------------

-- Su invitación vigente (si tiene): por el correo confirmado de su cuenta,
-- sin vencer y con quien invitó todavía admin.
create or replace function public.mi_invitacion_admin()
returns table (id uuid, invitada_por text, vence_en timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, coalesce(nullif(btrim(p.nombre), ''), 'Un admin del CEQ'), i.vence_en
    from public.invitaciones_admin i
    join auth.users u on u.id = auth.uid()
    join public.perfiles p on p.id = i.invitada_por and p.rol = 'admin'
   where i.email = lower(u.email)
     and u.email_confirmed_at is not null
     and i.estado = 'pendiente'
     and i.vence_en > now()
     and not public.es_admin()
   order by i.created_at desc
   limit 1;
$$;
revoke all on function public.mi_invitacion_admin() from public, anon;
grant execute on function public.mi_invitacion_admin() to authenticated;

create or replace function public.responder_invitacion_admin(p_id uuid, p_acepta boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  inv public.invitaciones_admin;
  v_email text;
  v_confirmado timestamptz;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if p_acepta is null then raise exception 'Falta la respuesta'; end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_confirmado
    from auth.users u where u.id = auth.uid();
  -- Primero se valida sin bloquear nada: quien no es el invitado no llega a
  -- tocar los candados de los admins.
  select * into inv from public.invitaciones_admin where id = p_id;
  if not found or inv.email is distinct from v_email then
    raise exception 'Esta invitación no es para tu cuenta';
  end if;
  if v_confirmado is null then
    raise exception 'Confirmá tu correo antes de responder la invitación';
  end if;
  if inv.estado <> 'pendiente' then
    raise exception 'Esta invitación ya no está vigente';
  end if;
  if inv.vence_en <= now() then
    raise exception 'La invitación venció. Pedile a un admin que te la reenvíe';
  end if;
  -- Recién ahora los candados: al aceptar, primero los admins (como
  -- cambiar_rol), para que quitarle el rol a quien invitó y aceptar a la vez
  -- no se crucen; después la invitación, y se vuelve a mirar su estado.
  if p_acepta then
    perform 1 from public.perfiles where rol = 'admin' for update;
  end if;
  select * into inv from public.invitaciones_admin where id = p_id for update;
  if inv.estado <> 'pendiente' then
    raise exception 'Esta invitación ya no está vigente';
  end if;
  if inv.vence_en <= now() then
    raise exception 'La invitación venció. Pedile a un admin que te la reenvíe';
  end if;

  if not p_acepta then
    update public.invitaciones_admin
       set estado = 'rechazada', respondida_en = now(), respondida_por = auth.uid()
     where id = p_id;
    return;
  end if;

  if not exists (select 1 from public.perfiles where id = inv.invitada_por and rol = 'admin') then
    raise exception 'Quien te invitó ya no es admin, así que la invitación no vale. Pedile a otro admin que te invite';
  end if;
  update public.perfiles set rol = 'admin' where id = auth.uid();
  update public.invitaciones_admin
     set estado = 'aceptada', respondida_en = now(), respondida_por = auth.uid()
   where id = p_id;
  -- Avisar a quien invitó.
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  values ('mensaje', 'Invitación aceptada', left(inv.email, 200) || ' ya es admin del Portal CEQ.',
          '/admin/admins', inv.invitada_por, now(), null);
end;
$$;
revoke all on function public.responder_invitacion_admin(uuid, boolean) from public, anon;
grant execute on function public.responder_invitacion_admin(uuid, boolean) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261216010000_invitaciones_panel_admin';
  end if;
end $control$;
