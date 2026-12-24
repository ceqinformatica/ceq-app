-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261230010000_carnet_vence_con_el_semestre';
    if hay then
      raise exception 'La migración 20261230010000_carnet_vence_con_el_semestre es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- El carnet de socio vence cuando empieza el semestre siguiente (regla del CEQ, 24/12/2026).
--
-- Antes vencía por mes fijo: el del 2.º semestre 2026 dejaba de valer el 1/1/2027, en vacaciones y antes de los
-- finales de febrero. Ahora vale hasta el día anterior al inicio de clases del semestre siguiente.
--
-- * socios.vigente_hasta no cambia: sigue diciendo qué semestre es el último pagado (31/07 o 31/12).
-- * El inicio de clases sale del calendario académico (categoría "Clases" de ese semestre), que el CEQ edita en el
--   panel. Como una fecha mal cargada cortaría los carnets de todos, solo cuentan:
--     el período de clases: entre 60 y 180 días y con "clases", "lectivo" o "dictado" en el título;
--     o una fecha de un día titulada como inicio de clases ("Inicio de clases…", "Comienzan las clases…");
--   desde el 15/2 (1.er semestre) o el 15/7 (2.º), y nunca nivelación, ingresantes, admisión ni cursillos.
--   Lo demás se ignora. El período manda sobre la fecha suelta, y la fecha que carga el CEQ sobre la del punto 2.
-- * Mientras esa fecha no esté cargada, vale hasta fin de febrero o hasta el 31 de julio.
-- * Quien verifica (el QR y la cédula) usa esta regla también con la app ya instalada.
-- No cambia datos de socios. Se puede ejecutar más de una vez.
-- solicitar_carnet parte de la versión de 20261229010000_proteger_notas_y_topes (con sus topes de largo) y además deja
-- mandar el carnet renovado antes de que venza el anterior.

-- 1) Último día en que vale un carnet. La misma cuenta, sin calendario, está en src/lib/carnet.ts.
create or replace function public.carnet_vale_hasta(p_vigente_hasta date)
returns date language sql stable set search_path = public as $$
  select case when not isfinite(p_vigente_hasta) then p_vigente_hasta else (
    select coalesce(
      (select c.desde - 1
         from public.calendario_academico c
        where c.categoria = 'clases' and c.semestre = s.semestre
          and c.desde >= make_date(s.anio, case s.semestre when 1 then 2 else 7 end, 15)
          and c.desde < make_date(s.anio, case s.semestre when 1 then 5 else 10 end, 1)
          and c.titulo !~* '(nivelaci|ingresante|admisi|probatori|cursillo)'
          and ((c.hasta - c.desde between 60 and 180 and c.titulo ~* '\m(clases?|lectiv[oa]s?|dictado)\M')
               or (c.hasta = c.desde and c.titulo ~* '\m(inicio|comienzo|empiezan?|comienzan?|inician?)\M.*\mclases\M'))
        order by (c.hasta > c.desde) desc, (c.clave is null) desc, c.desde
        limit 1),
      make_date(s.anio, case s.semestre when 1 then 3 else 8 end, 1) - 1)
    from (select case when extract(month from p_vigente_hasta) <= 7 then 2 else 1 end as semestre,
                 extract(year from p_vigente_hasta)::int + case when extract(month from p_vigente_hasta) <= 7 then 0 else 1 end as anio) s
    where p_vigente_hasta is not null) end
$$;
comment on function public.carnet_vale_hasta(date) is
  'Último día en que vale un carnet: el anterior al inicio de clases del semestre siguiente';
revoke all on function public.carnet_vale_hasta(date) from public, anon;
grant execute on function public.carnet_vale_hasta(date) to authenticated;

-- Campo calculado: la app lo pide como una columna más (select=*,vale_hasta) y filtra por él.
-- Sin "set search_path" a propósito (todo va con su esquema): así Postgres la integra en la consulta y es más rápida.
create or replace function public.vale_hasta(s public.socios)
returns date language sql stable as $$
  select public.carnet_vale_hasta(s.vigente_hasta)
$$;
revoke all on function public.vale_hasta(public.socios) from public, anon;
grant execute on function public.vale_hasta(public.socios) to authenticated;

-- 2) Inicio de clases del 1.er semestre 2027, publicado en www.qui.una.py (leído el 24/12/2026). El CEQ lo puede
--    editar o borrar en el panel; si ya cargó esa fecha, no se agrega.
insert into public.calendario_academico (clave, anio, semestre, categoria, titulo, desde, hasta)
select '2027-1-inicio-clases', 2027, 1, 'clases', 'Inicio de clases del primer semestre', '2027-03-02', '2027-03-02'
where not exists (select 1 from public.calendario_claves_borradas b where b.clave = '2027-1-inicio-clases')
  and not exists (select 1 from public.calendario_academico c
                   where c.categoria = 'clases' and c.semestre = 1 and c.desde = '2027-03-02')
on conflict (clave) do nothing;

-- 3) Las cuatro funciones que miraban vigente_hasta usan la regla nueva. El resto de cada una queda igual.
create or replace function public.verificar_carnet(p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t text := btrim(coalesce(p_texto, ''));
  s public.socios;
  carrera text;
  res text;
  es_qr boolean;
begin
  if not public.es_validador() then
    raise exception 'Solo las cuentas del CEQ pueden verificar carnets';
  end if;
  -- El QR (32 caracteres al azar) no se puede recorrer; lo que se frena son las
  -- búsquedas por número o cédula y las que no encuentran nada.
  es_qr := regexp_replace(lower(btrim(coalesce(p_texto, ''))), '^ceq1:\s*', '') ~ '^[0-9a-f]{32}$';
  -- Tope por hora de búsquedas a mano (número o C.I.): 60 en total y 30 sin resultado.
  -- Los escaneos de QR no cuentan, así que una fila larga en la puerta no lo agota.
  if not public.es_admin() and not es_qr and (
       (select count(*) from public.verificaciones_carnet
         where validador_id = auth.uid() and not coalesce(por_qr, false) and resultado = 'no_encontrado' and created_at > now() - interval '1 hour') >= 30
       or (select count(*) from public.verificaciones_carnet
            where validador_id = auth.uid() and not coalesce(por_qr, false) and created_at > now() - interval '1 hour') >= 60) then
    raise exception 'Hiciste demasiadas consultas seguidas. Esperá un rato y probá de nuevo';
  end if;
  -- Los QR no se pueden adivinar, pero igual tienen un tope alto para que nadie llene la tabla.
  if not public.es_admin() and es_qr and (select count(*) from public.verificaciones_carnet
       where validador_id = auth.uid() and por_qr and created_at > now() - interval '1 hour') >= 600 then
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
    insert into public.verificaciones_carnet (socio_id, resultado, por_qr) values (null, 'no_encontrado', es_qr);
    return jsonb_build_object('resultado', 'no_encontrado');
  end if;

  res := case
    when not s.activo then 'inactivo'
    when s.vigente_hasta is not null and public.carnet_vale_hasta(s.vigente_hasta) < (now() at time zone 'America/Asuncion')::date then 'vencido'
    else 'vigente' end;
  select c.nombre into carrera from public.perfiles p join public.carreras c on c.id = p.carrera_id where p.id = s.usuario_id;
  insert into public.verificaciones_carnet (socio_id, resultado, por_qr) values (s.id, res, es_qr);

  return jsonb_build_object(
    'resultado', res, 'socio_id', s.id, 'nombre', s.nombre, 'numero_socio', s.numero_socio,
    'ci', s.ci, 'carrera', carrera, 'vigente_hasta', s.vigente_hasta,
    'vale_hasta', public.carnet_vale_hasta(s.vigente_hasta), 'foto_path', s.foto_path,
    'con_cuenta', s.usuario_id is not null);
end $$;
revoke all on function public.verificar_carnet(text) from public, anon;
grant execute on function public.verificar_carnet(text) to authenticated;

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
  if length(btrim(p_numero)) > 40 then raise exception 'Ese número de socio es demasiado largo'; end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> uid::text or length(p_foto) > 300 then raise exception 'Falta la foto del carnet'; end if;
  if p_vence is null then raise exception 'Elegí la fecha de vencimiento del carnet'; end if;
  if public.carnet_vale_hasta(p_vence) < hoy then
    raise exception 'Tu carnet está vencido. Renovalo en la sede del CEQ para tener el carnet digital';
  end if;
  if p_vence > (hoy + interval '6 years')::date then
    raise exception 'Ese vencimiento no parece correcto. Revisá la fecha que figura en tu carnet';
  end if;
  -- Con el carnet todavía válido se puede mandar el renovado: solo se frena si no agrega ningún semestre.
  if exists (select 1 from public.socios s where s.usuario_id = uid and s.activo
             and (s.vigente_hasta is null or (public.carnet_vale_hasta(s.vigente_hasta) >= hoy
                  and public.carnet_vale_hasta(p_vence) <= public.carnet_vale_hasta(s.vigente_hasta)))) then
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

create or replace function public.vencimiento_aprobable()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.estado = 'aprobada' and old.estado = 'pendiente'
     and public.carnet_vale_hasta(new.vigente_hasta) < (now() at time zone 'America/Asuncion')::date then
    raise exception 'El vencimiento de esa solicitud ya pasó. Pedile que la envíe de nuevo';
  end if;
  return new;
end;
$$;

create or replace function public.listar_estudiantes()
returns table (
  id uuid, nombre text, ci text, correo text, carrera text, plan text,
  anio_ingreso smallint, rol text, registrado_en timestamptz,
  ultimo_ingreso timestamptz, socio_vigente boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admin'; end if;
  return query
    select p.id, p.nombre, p.ci, u.email::text, c.nombre,
           coalesce(pl.nombre, pl.anio::text), p.anio_ingreso, p.rol::text,
           p.created_at, u.last_sign_in_at,
           exists (select 1 from public.socios so
                   where so.usuario_id = p.id and so.activo
                     and (so.vigente_hasta is null
                          or public.carnet_vale_hasta(so.vigente_hasta) >= (now() at time zone 'America/Asuncion')::date))
    from public.perfiles p
    join auth.users u on u.id = p.id
    left join public.carreras c on c.id = p.carrera_id
    left join public.planes pl on pl.id = p.plan_id
    order by p.created_at desc
    limit 5000;
end $$;
revoke all on function public.listar_estudiantes() from public, anon;
grant execute on function public.listar_estudiantes() to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261230010000_carnet_vence_con_el_semestre';
  end if;
end $control$;
