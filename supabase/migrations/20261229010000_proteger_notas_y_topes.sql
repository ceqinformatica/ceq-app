-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261229010000_proteger_notas_y_topes';
    if hay then
      raise exception 'La migración 20261229010000_proteger_notas_y_topes es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Mejoras de las auditorías del 22/12 (S-1 y S-2) y del 24/12 (M-1 y M-2).
--
-- 1. Las notas, evaluaciones, asistencias y finales no se borran junto con la materia: la base no deja borrar una
--    materia, un plan ni una carrera mientras algún estudiante tenga algo cargado, igual que ya hace la app. Lo que
--    nadie usa se borra como siempre, y "Eliminar mi cuenta" sigue borrando todo lo de esa persona.
--    Los socios se dan de baja con "activo", como en la app: no se borran.
-- 2. Topes por cuenta, muy por encima del uso normal:
--      respaldo de una recursada: 200.000 bytes por materia y 2 MB por cuenta;
--      finales: 2.000 por cuenta; evaluaciones: 3.000 por cuenta (sigue el tope de 40 por componente);
--      carnet: número de socio hasta 40 caracteres y ruta de la foto hasta 300.
-- No cambia ni recorta datos. Se puede ejecutar más de una vez.

-- 0) Si algo ya guardado no entra en el tope, frena con un texto claro antes de cambiar nada.
do $previo$
declare n integer;
begin
  select count(*) into n from public.materias_estudiante where octet_length(respaldo_recursada::text) > 200000;
  if n > 0 then
    raise exception 'Hay % materias con un respaldo de recursada de más de 200.000 bytes. Revisalas antes de aplicar esta migración.', n;
  end if;
end $previo$;

-- 1) Las notas no se borran con la materia.
do $claves$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tabla, c.conname
      from pg_constraint c
     where c.contype = 'f' and c.confrelid = 'public.materias'::regclass and c.confdeltype <> 'r'
       and c.conrelid in ('public.materias_estudiante'::regclass, 'public.evaluaciones'::regclass,
                          'public.asistencias'::regclass, 'public.examenes_finales'::regclass)
  loop
    execute format('alter table %s drop constraint %I, add constraint %I foreign key (materia_id) references public.materias(id) on delete restrict',
                   r.tabla, r.conname, r.conname);
  end loop;
end $claves$;

revoke delete on public.socios from anon, authenticated;

-- 2.a) Respaldo de una recursada: tope por materia (regla) y por cuenta (disparador).
do $respaldo$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.materias_estudiante'::regclass and conname = 'materias_estudiante_respaldo_largo') then
    alter table public.materias_estudiante add constraint materias_estudiante_respaldo_largo
      check (octet_length(respaldo_recursada::text) <= 200000);
  end if;
end $respaldo$;

create or replace function public.tope_respaldos()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.respaldo_recursada is null or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if octet_length(new.respaldo_recursada::text) + coalesce((
       select sum(octet_length(m.respaldo_recursada::text)) from public.materias_estudiante m
        where m.usuario_id = new.usuario_id and m.materia_id <> new.materia_id and m.respaldo_recursada is not null), 0) > 2000000 then
    raise exception 'Tenés demasiadas cursadas anteriores guardadas para deshacer. Escribinos a informatica@ceq-una.com.';
  end if;
  return new;
end;
$$;
revoke execute on function public.tope_respaldos() from public, anon, authenticated;
drop trigger if exists materias_estudiante_tope_respaldos on public.materias_estudiante;
create trigger materias_estudiante_tope_respaldos before insert or update of respaldo_recursada, usuario_id, materia_id on public.materias_estudiante
  for each row execute function public.tope_respaldos();

-- 2.b) Finales y evaluaciones: tope por cuenta. Solo cuenta filas nuevas: editar y borrar nunca se frenan.
-- Sin candado a propósito: con márgenes tan amplios no hace falta que sea exacto, y otro candado podría cruzarse
-- con el de cada materia ('finales:…') cuando la misma cuenta guarda desde dos celulares.
create or replace function public.tope_notas_por_cuenta()
returns trigger language plpgsql set search_path = public as $$
declare
  maximo_finales constant int := 2000;
  maximo_evaluaciones constant int := 3000;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_table_name = 'examenes_finales' then
    if (select count(*) from public.examenes_finales where usuario_id = new.usuario_id) >= maximo_finales
       and not exists (select 1 from public.examenes_finales where id = new.id) then
      raise exception 'Llegaste al máximo de finales guardados en tu cuenta. Escribinos a informatica@ceq-una.com.';
    end if;
  elsif (select count(*) from public.evaluaciones where usuario_id = new.usuario_id) >= maximo_evaluaciones
        -- guardar_parcial edita con insert … on conflict do update, y este disparador corre antes del conflicto.
        and not exists (select 1 from public.evaluaciones where id = new.id) then
    raise exception 'Llegaste al máximo de evaluaciones guardadas en tu cuenta. Escribinos a informatica@ceq-una.com.';
  end if;
  return new;
end;
$$;
revoke execute on function public.tope_notas_por_cuenta() from public, anon, authenticated;
drop trigger if exists examenes_finales_tope_cuenta on public.examenes_finales;
create trigger examenes_finales_tope_cuenta before insert on public.examenes_finales
  for each row execute function public.tope_notas_por_cuenta();
drop trigger if exists evaluaciones_tope_cuenta on public.evaluaciones;
create trigger evaluaciones_tope_cuenta before insert on public.evaluaciones
  for each row execute function public.tope_notas_por_cuenta();

-- 2.c) Carnet: largo del número de socio y de la ruta de la foto. El resto de las dos funciones queda igual.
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

create or replace function public.poner_foto_carnet(p_socio uuid, p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_path is not null and not public.es_admin()
     and split_part(p_path, '/', 1) <> coalesce(auth.uid()::text, '') then
    raise exception 'La foto tiene que estar en tu carpeta';
  end if;
  if length(p_path) > 300 then raise exception 'La ruta de la foto es demasiado larga'; end if;
  update public.socios set foto_path = p_path
  where id = p_socio and (usuario_id = auth.uid() or public.es_admin());
  if not found then raise exception 'No podés cambiar ese carnet'; end if;
end $$;
revoke all on function public.poner_foto_carnet(uuid, text) from public, anon;
grant execute on function public.poner_foto_carnet(uuid, text) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261229010000_proteger_notas_y_topes';
  end if;
end $control$;
