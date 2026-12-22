-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261222010000_nombre_portal_fcq';
    if hay then
      raise exception 'La migración 20261222010000_nombre_portal_fcq es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Nombre de la app: Portal FCQ pasa a llamarse Portal FCQ. Se redefinen las tres
-- funciones vigentes que arman el texto de la invitación para ser admin
-- (aviso en la app, correo y aviso de aceptación). Solo cambia el nombre en los
-- textos. Se puede volver a ejecutar sin romper nada.
-- =============================================================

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
         coalesce(quien, 'Un admin del CEQ') || ' te invitó a administrar el Portal FCQ. Tocá para aceptar o rechazar.',
         '/invitacion-admin', u.id, now(), null
    from auth.users u
   where lower(u.email) = inv.email and u.email_confirmed_at is not null;
  perform public.enviar_correo_invitacion_admin(p_id);
end;
$$;
revoke all on function public.avisar_invitacion_admin(uuid) from public, anon, authenticated;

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
  values ('mensaje', 'Invitación aceptada', left(inv.email, 200) || ' ya es admin del Portal FCQ.',
          '/admin/admins', inv.invitada_por, now(), null);
end;
$$;
revoke all on function public.responder_invitacion_admin(uuid, boolean) from public, anon;
grant execute on function public.responder_invitacion_admin(uuid, boolean) to authenticated;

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
revoke all on function public.tomar_correo_invitacion_admin(uuid) from public, anon, authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261222010000_nombre_portal_fcq';
  end if;
end $control$;
