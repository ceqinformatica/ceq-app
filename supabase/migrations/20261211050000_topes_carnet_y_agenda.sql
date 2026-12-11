-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261211050000_topes_carnet_y_agenda';
    if hay then
      raise exception 'La migración 20261211050000_topes_carnet_y_agenda es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Topes ajustados (auditoría de código 2, 11/12).
-- 1) verificar_carnet: el PR #125 describía "60 consultas por hora", pero el código dejaba
--    300 por hora (unas 7.200 por día), suficiente para recorrer los números de socio
--    correlativos y sacar el padrón con fotos. Ahora: 60 búsquedas a mano por hora y 30
--    sin resultado. Los escaneos de QR no cuentan (el código QR no se puede adivinar).
alter table public.verificaciones_carnet add column if not exists por_qr boolean;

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
    when s.vigente_hasta is not null and s.vigente_hasta < (now() at time zone 'America/Asuncion')::date then 'vencido'
    else 'vigente' end;
  select c.nombre into carrera from public.perfiles p join public.carreras c on c.id = p.carrera_id where p.id = s.usuario_id;
  insert into public.verificaciones_carnet (socio_id, resultado, por_qr) values (s.id, res, es_qr);

  return jsonb_build_object(
    'resultado', res, 'socio_id', s.id, 'nombre', s.nombre, 'numero_socio', s.numero_socio,
    'ci', s.ci, 'carrera', carrera, 'vigente_hasta', s.vigente_hasta, 'foto_path', s.foto_path,
    'con_cuenta', s.usuario_id is not null);
end $$;
revoke all on function public.verificar_carnet(text) from public, anon;
grant execute on function public.verificar_carnet(text) to authenticated;

-- 2) Tope de la agenda: contaba también los eventos pasados, que la agenda no muestra
--    ni se borran solos. Con varios años de uso el estudiante quedaba sin poder agregar
--    fechas y sin nada visible para borrar. Ahora hay dos topes: 300 fechas próximas
--    (desde ayer), que es lo que se ve, y 2000 en total, para que nadie cargue fechas
--    pasadas sin límite (un estudiante real junta unas pocas decenas por semestre).
create or replace function public.tope_por_usuario()
returns trigger language plpgsql set search_path = public as $$
declare
  maximo_eventos constant int := 300;  -- fechas próximas por estudiante
  maximo_total constant int := 2000;   -- fechas en total, pasadas incluidas
  maximo_clases constant int := 100;   -- clases en el horario
begin
  if new.usuario_id is not null and current_user in ('authenticated', 'anon') then
    if tg_table_name = 'eventos' and (select count(*) from public.eventos
         where usuario_id = new.usuario_id and id <> new.id and fecha >= now() - interval '1 day') >= maximo_eventos then
      raise exception 'Tenés demasiadas fechas próximas en la agenda. Borrá algunas';
    elsif tg_table_name = 'eventos' and tg_op = 'INSERT' and (select count(*) from public.eventos
         where usuario_id = new.usuario_id) >= maximo_total then
      raise exception 'Llegaste al máximo de fechas guardadas en la agenda. Escribinos a informatica@ceq-una.com y las limpiamos';
    elsif tg_table_name = 'horario' and (select count(*) from public.horario where usuario_id = new.usuario_id) >= maximo_clases then
      raise exception 'Tenés demasiadas clases en el horario';
    end if;
  end if;
  return new;
end;
$$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261211050000_topes_carnet_y_agenda';
  end if;
end $control$;
