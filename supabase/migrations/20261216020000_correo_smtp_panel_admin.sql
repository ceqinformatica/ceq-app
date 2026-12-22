-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261216020000_correo_smtp_panel_admin';
    if hay then
      raise exception 'La migración 20261216020000_correo_smtp_panel_admin es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- El correo de invitación a admin sale por el SMTP de Brevo.
--  * Antes la base lo mandaba por la API de Brevo, que bloquea por IP las
--    claves de API, y Supabase no tiene una IP fija: el correo podía dejar
--    de salir cualquier día. Las claves SMTP de Brevo no tienen ese bloqueo.
--  * La base no puede hablar SMTP (pg_net solo hace HTTP), así que avisa a
--    la función de Supabase correo-invitacion-admin (supabase/functions/)
--    solo con el id de la invitación y un secreto compartido (Vault). La función le pide a la base el correo
--    ya armado (tomar_correo_invitacion_admin, solo con la clave de servicio),
--    lo manda por SMTP y anota cómo salió (marcar_correo_invitacion_admin).
--  * Llamar a la función con un id no sirve para mandar otra cosa: solo manda
--    el correo de una invitación pendiente, a su propio destinatario, y una
--    vez por envío.
-- Se puede volver a ejecutar sin romper nada.
-- =============================================================

-- "enviando": la función ya lo tomó y lo está mandando.
alter table public.invitaciones_admin drop constraint if exists invitaciones_admin_correo_estado_check;
alter table public.invitaciones_admin add constraint invitaciones_admin_correo_estado_check
  check (correo_estado in ('pendiente', 'enviando', 'enviado', 'sin_configurar', 'error'));

-- Cuándo la función tomó el correo: uno que quedó "enviando" (la función se
-- cortó) se puede retomar a los 5 minutos.
alter table public.invitaciones_admin add column if not exists correo_tomado_en timestamptz;

-- La base solo avisa a la función, con el id y un secreto compartido. La
-- dirección de la función y el secreto se guardan en Supabase Vault (así una
-- base de prueba no le pega a producción):
--   select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/correo-invitacion-admin', 'url_funcion_correo');
--   select vault.create_secret('<texto largo al azar>', 'secreto_funcion_correo');
-- Sin esos dos, o sin pg_net, queda como sin_configurar.
create or replace function public.enviar_correo_invitacion_admin(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  url text;
  secreto text;
  req bigint;
begin
  update public.invitaciones_admin set correo_estado = 'pendiente', correo_pedido = null, correo_tomado_en = null where id = p_id;
  if not found then return; end if;
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into url using 'url_funcion_correo';
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into secreto using 'secreto_funcion_correo';
  end if;
  if coalesce(btrim(url), '') !~ '^https://' or coalesce(btrim(secreto), '') = ''
     or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    update public.invitaciones_admin set correo_estado = 'sin_configurar' where id = p_id;
    return;
  end if;
  req := net.http_post(
    url := btrim(url),
    body := jsonb_build_object('id', p_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ceq-secreto', btrim(secreto)),
    timeout_milliseconds := 30000
  );
  update public.invitaciones_admin set correo_pedido = req where id = p_id;
exception when others then
  -- Un problema con el aviso no frena la invitación: queda para reenviar.
  update public.invitaciones_admin set correo_estado = 'error' where id = p_id;
end;
$$;
revoke all on function public.enviar_correo_invitacion_admin(uuid) from public, anon, authenticated;

-- Para la función (clave de servicio): toma el correo de una invitación
-- pendiente, lo marca como "enviando" y lo devuelve armado. Si no hay nada
-- que mandar (no existe, no está pendiente o ya se tomó), no devuelve filas.
create or replace function public.tomar_correo_invitacion_admin(p_id uuid)
returns table (destinatario text, asunto text, html text, texto text)
language plpgsql security definer set search_path = public as $$
declare
  inv public.invitaciones_admin;
  quien text;
  vence text;
  enlace constant text := 'https://ceqinformatica.github.io/abrir.html?ruta=invitacion-admin';
begin
  update public.invitaciones_admin i
     set correo_estado = 'enviando', correo_tomado_en = now()
   where i.id = p_id and i.estado = 'pendiente' and i.vence_en > now()
     and (i.correo_estado = 'pendiente'
          -- Una que quedó "enviando" (la función se cortó) se puede retomar a los 5 minutos.
          or (i.correo_estado = 'enviando' and i.correo_tomado_en < now() - interval '5 minutes'))
  returning i.* into inv;
  if not found then return; end if;
  select left(coalesce(nullif(btrim(p.nombre), ''), 'Un admin del CEQ'), 60) into quien
    from public.perfiles p where p.id = inv.invitada_por;
  quien := coalesce(quien, 'Un admin del CEQ');
  vence := to_char(inv.vence_en at time zone 'America/Asuncion', 'DD/MM/YYYY');
  destinatario := inv.email;
  asunto := 'Te invitaron a ser admin del Portal FCQ';
  html := '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#1d2433">'
       || '<h2 style="color:#173874">Te invitaron a ser admin del Portal FCQ</h2>'
       || '<p>' || public.texto_html(quien) || ' te invitó a administrar el Portal FCQ, la app del Centro de Estudiantes de Química.</p>'
       || '<p>Como admin vas a poder publicar avisos, mandar notificaciones, validar carnets y editar carreras, horarios y el reglamento.</p>'
       || '<p style="margin:28px 0"><a href="' || enlace || '" style="background:#2A8FCC;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">Ser admin del Portal FCQ</a></p>'
       || '<p>El link abre la app. Entrá con este mismo correo (' || public.texto_html(inv.email) || ') y tocá <strong>Aceptar</strong>. Si todavía no tenés cuenta, creala con este correo.</p>'
       || '<p style="color:#5b6577;font-size:13px">La invitación vence el ' || vence || '. Si no esperabas este correo, ignoralo: sin aceptar no cambia nada.</p>'
       || '</div>';
  texto := quien || ' te invitó a ser admin del Portal FCQ.' || chr(10) || chr(10)
        || 'Para aceptar, abrí este link y entrá con este mismo correo (' || inv.email || '): ' || enlace || chr(10) || chr(10)
        || 'Si todavía no tenés cuenta, creala con este correo. La invitación vence el ' || vence
        || '. Si no esperabas este correo, ignoralo: sin aceptar no cambia nada.';
  return next;
end;
$$;

-- Para la función: anota cómo salió el correo ('enviado', 'error' o 'sin_configurar').
create or replace function public.marcar_correo_invitacion_admin(p_id uuid, p_estado text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_estado not in ('enviado', 'error', 'sin_configurar') then
    raise exception 'Estado de correo inválido';
  end if;
  update public.invitaciones_admin set correo_estado = p_estado
   where id = p_id and correo_estado = 'enviando';
end;
$$;

revoke all on function public.tomar_correo_invitacion_admin(uuid) from public, anon, authenticated;
revoke all on function public.marcar_correo_invitacion_admin(uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.tomar_correo_invitacion_admin(uuid) to service_role;
    grant execute on function public.marcar_correo_invitacion_admin(uuid, text) to service_role;
  end if;
end $$;

-- Lista para el panel: vale lo que anotó la función (correo_estado). Si a los
-- 10 minutos sigue sin anotar nada (la función no está subida o no respondió),
-- se muestra como error.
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
           case when i.correo_estado in ('pendiente', 'enviando') and i.ultimo_envio < now() - interval '10 minutes'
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

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261216020000_correo_smtp_panel_admin';
  end if;
end $control$;
