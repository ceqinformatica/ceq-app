-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261211030000_seguridad_auditoria';
    if hay then
      raise exception 'La migración 20261211030000_seguridad_auditoria es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Correcciones de la auditoría de seguridad del 2026-12-11.
-- Se puede ejecutar más de una vez sin romper nada.

create index if not exists verificaciones_carnet_validador on public.verificaciones_carnet (validador_id, created_at desc);

-- ¿Este validador verificó hace poco al socio dueño de esa foto? (security definer:
-- el validador no puede leer verificaciones ni socios directamente.)
create or replace function public.validador_vio_foto(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.es_validador() and exists (
    select 1 from public.verificaciones_carnet v join public.socios s on s.id = v.socio_id
     where v.validador_id = auth.uid() and s.foto_path = p_name
       and v.created_at > now() - interval '10 minutes');
$$;
revoke all on function public.validador_vio_foto(text) from public, anon;
grant execute on function public.validador_vio_foto(text) to authenticated;

-- 1) Fotos de carnet: un validador (p. ej. un comercio) ya no puede listar ni
--    bajar todo el bucket. Solo ve la foto de un socio que él mismo acaba de
--    verificar (últimos 10 minutos). El dueño y el admin siguen viendo las suyas.
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  drop policy if exists "carnets: ver" on storage.objects;
  create policy "carnets: ver" on storage.objects for select to authenticated
    using (bucket_id = 'carnets' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.es_admin())
      or public.validador_vio_foto(name)));
end $$;

-- 2) verificar_carnet: tope de consultas por hora para quien no es admin
--    (frena recorrer CEQ-0001, CEQ-0002... para sacar el padrón).
create or replace function public.verificar_carnet(p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t text := btrim(coalesce(p_texto, ''));
  s public.socios;
  carrera text;
  res text;
begin
  if not public.es_validador() then
    raise exception 'Solo las cuentas del CEQ pueden verificar carnets';
  end if;
  -- El QR (32 caracteres al azar) no se puede recorrer; lo que se frena son las
  -- búsquedas por número o cédula y las que no encuentran nada.
  if not public.es_admin() and regexp_replace(lower(btrim(coalesce(p_texto, ''))), '^ceq1:', '') !~ '^[0-9a-f]{32}$' and (
       (select count(*) from public.verificaciones_carnet
         where validador_id = auth.uid() and resultado = 'no_encontrado' and created_at > now() - interval '1 hour') >= 30
       or (select count(*) from public.verificaciones_carnet
            where validador_id = auth.uid() and created_at > now() - interval '1 hour') >= 300) then
    raise exception 'Hiciste demasiadas consultas seguidas. Esperá un rato y probá de nuevo';
  end if;
  if t ilike 'CEQ1:%' then t := btrim(substr(t, 6)); end if;
  if t = '' then raise exception 'Escaneá el QR o escribí el número de socio'; end if;

  select * into s from public.socios where codigo_qr = lower(t);
  if not found then select * into s from public.socios where upper(numero_socio) = upper(t); end if;
  if not found then
    select * into s from public.socios where ci = regexp_replace(t, '[^0-9A-Za-z]', '', 'g');
  end if;

  if s.id is null then
    insert into public.verificaciones_carnet (socio_id, resultado) values (null, 'no_encontrado');
    return jsonb_build_object('resultado', 'no_encontrado');
  end if;

  res := case
    when not s.activo then 'inactivo'
    when s.vigente_hasta is not null and s.vigente_hasta < (now() at time zone 'America/Asuncion')::date then 'vencido'
    else 'vigente' end;
  select c.nombre into carrera from public.perfiles p join public.carreras c on c.id = p.carrera_id where p.id = s.usuario_id;
  insert into public.verificaciones_carnet (socio_id, resultado) values (s.id, res);

  return jsonb_build_object(
    'resultado', res, 'socio_id', s.id, 'nombre', s.nombre, 'numero_socio', s.numero_socio,
    'ci', s.ci, 'carrera', carrera, 'vigente_hasta', s.vigente_hasta, 'foto_path', s.foto_path,
    'con_cuenta', s.usuario_id is not null);
end $$;
revoke all on function public.verificar_carnet(text) from public, anon;
grant execute on function public.verificar_carnet(text) to authenticated;

-- 3) Borrar la cuenta: el carnet queda sin cuenta y sin foto, y el QR viejo
--    deja de servir. Sigue en el padrón como socio sin cuenta (pagó su cuota). (Los archivos de Storage los borra la app antes de llamar.)
create or replace function public.eliminar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null then
    raise exception 'Tenés que iniciar sesión para borrar tu cuenta.';
  end if;
  update public.socios
     set usuario_id = null, foto_path = null,
         codigo_qr = replace(gen_random_uuid()::text, '-', '')
   where usuario_id = yo;
  delete from auth.users where id = yo;
end $$;
revoke all on function public.eliminar_mi_cuenta() from public, anon;
grant execute on function public.eliminar_mi_cuenta() to authenticated;

-- 4) Rol admin por correo: solo con el correo confirmado. Si se registra con
--    correo y contraseña, el rol llega cuando confirma (Google ya viene confirmado).
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre, avatar_url, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url',
    case when new.email_confirmed_at is not null
              and exists (select 1 from public.admins_por_correo a where a.email = lower(new.email))
         then 'admin'::public.rol_usuario else 'estudiante'::public.rol_usuario end
  );
  return new;
end;
$$;

create or replace function public.admin_al_confirmar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     and exists (select 1 from public.admins_por_correo a where a.email = lower(new.email)) then
    update public.perfiles set rol = 'admin' where id = new.id and rol <> 'admin';
  end if;
  return new;
end;
$$;
revoke all on function public.admin_al_confirmar() from public, anon, authenticated;
drop trigger if exists al_confirmar_usuario on auth.users;
create trigger al_confirmar_usuario after update of email_confirmed_at on auth.users
  for each row execute function public.admin_al_confirmar();

-- 5) Carnet: al aprobar no se acepta un vencimiento ya pasado, y el aviso a los
--    admins ya no lleva el texto que escribió el estudiante.
create or replace function public.avisar_solicitud_carnet()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado <> 'pendiente' then return new; end if;
  if tg_op = 'UPDATE' and old.created_at > now() - interval '10 minutes' then return new; end if;
  insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, programada_para, creada_por)
  select 'mensaje', 'Carnet para validar', 'Hay un carnet nuevo para validar. Revisalo en el panel.',
         '/admin/solicitudes-carnet', p.id, now(), null
  from public.perfiles p
  where p.rol = 'admin' and p.id <> new.usuario_id;
  return new;
end;
$$;
revoke execute on function public.avisar_solicitud_carnet() from public, anon, authenticated;

create or replace function public.vencimiento_aprobable()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.estado = 'aprobada' and old.estado = 'pendiente'
     and new.vigente_hasta < (now() at time zone 'America/Asuncion')::date then
    raise exception 'El vencimiento de esa solicitud ya pasó. Pedile que la envíe de nuevo';
  end if;
  return new;
end;
$$;
drop trigger if exists solicitudes_carnet_vencimiento on public.solicitudes_carnet;
create trigger solicitudes_carnet_vencimiento before update on public.solicitudes_carnet
  for each row execute function public.vencimiento_aprobable();

-- 6) Tope de eventos y clases por estudiante (un usuario no puede inundar la cola
--    de recordatorios de todos).
create or replace function public.tope_por_usuario()
returns trigger language plpgsql set search_path = public as $$
declare maximo int := case tg_table_name when 'eventos' then 300 else 100 end;
begin
  if new.usuario_id is not null and current_user in ('authenticated', 'anon') then
    if tg_table_name = 'eventos' and (select count(*) from public.eventos where usuario_id = new.usuario_id and id <> new.id) >= maximo * 2 then
      raise exception 'Tenés demasiados eventos en la agenda. Borrá algunos';
    elsif tg_table_name = 'horario' and (select count(*) from public.horario where usuario_id = new.usuario_id) >= maximo then
      raise exception 'Tenés demasiadas clases en el horario';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists eventos_tope on public.eventos;
create trigger eventos_tope before insert or update of fecha, usuario_id on public.eventos for each row execute function public.tope_por_usuario();
drop trigger if exists horario_tope on public.horario;
create trigger horario_tope before insert on public.horario for each row execute function public.tope_por_usuario();

-- 7) solicitar_carnet: no revela si una cédula ajena fue dada de baja y limita el nombre.
create or replace function public.solicitar_carnet(
  p_nombre text, p_ci text, p_numero text, p_vence date, p_foto text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  hoy date := (now() at time zone 'America/Asuncion')::date;
  v_ci text := regexp_replace(coalesce(p_ci, ''), '[^0-9A-Za-z]', '', 'g');
  nueva uuid;
begin
  if uid is null then raise exception 'Iniciá sesión para validar tu carnet'; end if;
  if length(btrim(coalesce(p_nombre, ''))) < 3 then raise exception 'Escribí tu nombre completo'; end if;
  if length(btrim(p_nombre)) > 80 then raise exception 'Ese nombre es demasiado largo'; end if;
  if length(v_ci) < 4 or length(v_ci) > 12 then raise exception 'Revisá tu número de cédula'; end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> uid::text then raise exception 'Falta la foto del carnet'; end if;
  if p_vence is null then raise exception 'Elegí la fecha de vencimiento del carnet'; end if;
  if p_vence < hoy then
    raise exception 'Tu carnet está vencido. Renovalo en la sede del CEQ para tener el carnet digital';
  end if;
  if p_vence > (hoy + interval '6 years')::date then
    raise exception 'Ese vencimiento no parece correcto. Revisá la fecha que figura en tu carnet';
  end if;
  if exists (select 1 from public.socios s where s.usuario_id = uid and s.activo
             and (s.vigente_hasta is null or s.vigente_hasta >= hoy)) then
    raise exception 'Ya tenés tu carnet digital habilitado';
  end if;
  if exists (select 1 from public.socios s where s.usuario_id = uid and not s.activo) then
    raise exception 'Tu carnet fue dado de baja por el CEQ. Consultá en la sede';
  end if;

  update public.solicitudes_carnet
     set nombre = btrim(p_nombre), ci = v_ci, numero_socio = nullif(btrim(coalesce(p_numero, '')), ''),
         vigente_hasta = p_vence, foto_path = p_foto, created_at = now()
   where usuario_id = uid and estado = 'pendiente'
  returning id into nueva;
  if nueva is null then
    insert into public.solicitudes_carnet (usuario_id, nombre, ci, numero_socio, vigente_hasta, foto_path)
    values (uid, btrim(p_nombre), v_ci, nullif(btrim(coalesce(p_numero, '')), ''), p_vence, p_foto)
    returning id into nueva;
  end if;
  return nueva;
end $$;
revoke all on function public.solicitar_carnet(text, text, text, date, text) from public, anon;
grant execute on function public.solicitar_carnet(text, text, text, date, text) to authenticated;

-- 8) Funciones de ayuda de uso interno: sin permiso para anon.
--    (es_admin se deja: el ping "Mantener Supabase activo" la llama con la clave publishable.)
revoke execute on function public.es_validador() from public, anon;
do $$ begin
  if to_regprocedure('public.mi_carrera()') is not null then
    revoke execute on function public.mi_carrera() from public, anon;
  end if;
end $$;
grant execute on function public.es_validador() to authenticated;

-- 9) Quien figura como admin por correo pero nunca confirmó ese correo pierde el rol.
update public.perfiles p set rol = 'estudiante'
  from auth.users u, public.admins_por_correo a
 where u.id = p.id and lower(u.email) = a.email and u.email_confirmed_at is null and p.rol = 'admin';
do $$ begin
  if to_regprocedure('public.mi_carrera()') is not null then
    grant execute on function public.mi_carrera() to authenticated;
  end if;
end $$;

-- 10) Aprobar una solicitud no reactiva una baja del CEQ.
create or replace function public.aprobar_solicitud_carnet(p_id uuid, p_version timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  sol public.solicitudes_carnet;
  socio_id uuid;
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  select * into sol from public.solicitudes_carnet where id = p_id and estado = 'pendiente' for update;
  if not found then raise exception 'La solicitud ya fue revisada o no existe'; end if;
  if sol.created_at is distinct from p_version then
    raise exception 'El estudiante cambió la solicitud. Actualizá la lista y revisala de nuevo';
  end if;

  -- Una cédula (o cuenta) dada de baja por el CEQ no se reactiva por una solicitud.
  if exists (select 1 from public.socios where (ci = sol.ci or usuario_id = sol.usuario_id) and not activo) then
    raise exception 'Esa cédula figura dada de baja por el CEQ. Reactivala a mano desde Socios si corresponde';
  end if;

  if sol.numero_socio is not null and exists (
       select 1 from public.socios where upper(numero_socio) = upper(sol.numero_socio)
         and usuario_id is distinct from sol.usuario_id and ci <> sol.ci) then
    raise exception 'El número de socio % ya es de otra persona', sol.numero_socio;
  end if;

  if exists (select 1 from public.socios where ci = sol.ci and usuario_id is not null and usuario_id <> sol.usuario_id) then
    raise exception 'Esa cédula ya tiene el carnet habilitado en otra cuenta';
  end if;

  -- 1) Ya tenía socio con su cuenta: se renueva.
  select id into socio_id from public.socios where usuario_id = sol.usuario_id;
  -- 2) El CEQ lo había cargado sin cuenta, con la misma cédula: se vincula.
  if socio_id is null then
    select id into socio_id from public.socios where ci = sol.ci and usuario_id is null;
  end if;

  if socio_id is not null then
    update public.socios
       set usuario_id = sol.usuario_id, nombre = sol.nombre, ci = sol.ci,
           numero_socio = coalesce(sol.numero_socio, numero_socio),
           vigente_hasta = sol.vigente_hasta, activo = true
     where id = socio_id;
  else
    insert into public.socios (usuario_id, nombre, ci, numero_socio, vigente_hasta, activo)
    values (sol.usuario_id, sol.nombre, sol.ci, sol.numero_socio, sol.vigente_hasta, true)
    returning id into socio_id;
  end if;

  update public.solicitudes_carnet
     set estado = 'aprobada', revisado_por = auth.uid(), revisado_en = now(), motivo = null
   where id = p_id;
  return socio_id;
end $$;
revoke all on function public.aprobar_solicitud_carnet(uuid, timestamptz) from public, anon;
grant execute on function public.aprobar_solicitud_carnet(uuid, timestamptz) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261211030000_seguridad_auditoria';
  end if;
end $control$;
