-- Pruebas de seguridad por fila (RLS) de la app CEQ.
-- Se corren contra un Postgres de prueba con stub_supabase.sql y las
-- migraciones aplicadas (ver .github/workflows/verificar.yml).
-- Cada prueba que falla corta la ejecución con un error que la nombra.
\set ON_ERROR_STOP on
set client_min_messages = warning;
-- Estas pruebas vuelven a correr migraciones viejas a propósito (control-migraciones).
set ceq.permitir_migracion_vieja = 'si';
\o /dev/null

-- Ayudantes ---------------------------------------------------------
create or replace function pg_temp.como(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  execute format('set role %I', case when uid is null then 'anon' else 'authenticated' end);
end $$;

create or replace function pg_temp.debe_fallar(nombre text, consulta text) returns void language plpgsql as $$
begin
  execute consulta;
  raise exception 'FALLÓ: % (se esperaba un error y no lo hubo)', nombre;
exception
  when raise_exception then
    if sqlerrm like 'FALLÓ:%' then raise; end if;
  when others then null;
end $$;

-- Igual, pero el error tiene que decir eso y no otra cosa.
create or replace function pg_temp.debe_fallar_con(nombre text, consulta text, parte text) returns void language plpgsql as $$
declare m text;
begin
  begin
    execute consulta;
  exception when others then m := sqlerrm;
  end;
  if m is null then raise exception 'FALLÓ: % (se esperaba un error y no lo hubo)', nombre; end if;
  if position(parte in m) = 0 then raise exception 'FALLÓ: % (se esperaba "%" y dio: %)', nombre, parte, m; end if;
end $$;

create or replace function pg_temp.debe_ser(nombre text, obtenido bigint, esperado bigint) returns void language plpgsql as $$
begin
  if obtenido is distinct from esperado then
    raise exception 'FALLÓ: % (obtenido %, esperado %)', nombre, obtenido, esperado;
  end if;
end $$;

create or replace function pg_temp.filas(consulta text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute consulta;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Datos de base (como dueño de la base) ----------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.com', '{"full_name":"Ana"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.com', '{"full_name":"Beto"}'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@ejemplo.com', '{"full_name":"Admin"}');
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';

insert into public.carreras (id, nombre, semestres) values ('10000000-0000-0000-0000-000000000001', 'Química', 10);
insert into public.planes (id, carrera_id, nombre) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Plan 2018');
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Química General', 1),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Física I', 1);
insert into public.encuestas (id, pregunta) values ('40000000-0000-0000-0000-000000000001', '¿Te gusta la app?');
insert into public.opciones_encuesta (id, encuesta_id, texto) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Sí'),
  ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'No');
insert into public.evaluaciones (usuario_id, materia_id, nombre, ponderacion, porcentaje)
  values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', '1P de Beto', 30, 80);

-- Sin sesión (anon) -------------------------------------------------
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee carreras', 'select * from public.carreras');
select pg_temp.debe_fallar('anon no lee perfiles', 'select * from public.perfiles');
select pg_temp.debe_fallar('anon no vota', $$select public.votar('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001')$$);
reset role;

-- Estudiante Ana ----------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana lee el catálogo', (select count(*) from public.materias), 2);
select pg_temp.debe_ser('Ana ve solo su perfil', (select count(*) from public.perfiles), 1);
select pg_temp.debe_ser('Ana no ve evaluaciones de Beto', (select count(*) from public.evaluaciones), 0);
select pg_temp.debe_fallar('Ana no edita el catálogo', $$insert into public.carreras (nombre, semestres) values ('Trucha', 5)$$);
select pg_temp.debe_ser('Ana no modifica materias', pg_temp.filas($q$update public.materias set nombre = 'x'$q$), 0);
select pg_temp.debe_fallar('Ana no se hace admin', $$update public.perfiles set rol = 'admin' where id = auth.uid()$$);
select pg_temp.debe_ser('Ana edita su nombre', pg_temp.filas($q$update public.perfiles set nombre = 'Ana María' where id = auth.uid()$q$), 1);
select pg_temp.debe_ser('Ana no edita el perfil de Beto', pg_temp.filas($q$update public.perfiles set nombre = 'x' where id = '00000000-0000-0000-0000-00000000000b'$q$), 0);
select pg_temp.debe_fallar('Ana no carga notas a nombre de Beto',
  $$insert into public.evaluaciones (usuario_id, materia_id, nombre, ponderacion) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', 'x', 10)$$);
insert into public.evaluaciones (materia_id, nombre, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000001', '1P', 30, 70);
select pg_temp.debe_ser('Ana carga su nota', (select count(*) from public.evaluaciones), 1);
insert into public.eventos (titulo, fecha) values ('Parcial', now() + interval '7 days');
select pg_temp.debe_ser('Ana crea su evento sin pasar usuario_id', (select count(*) from public.eventos where usuario_id = auth.uid()), 1);
select pg_temp.debe_fallar('Ana no marca su fecha como avisada (la columna es del cartero)', $$update public.eventos set notificado = true where usuario_id = auth.uid()$$);
select pg_temp.debe_fallar('Ana no pone un aviso de más de una semana', $$update public.eventos set aviso_minutos = 400000 where usuario_id = auth.uid()$$);
reset role;
update public.eventos set aviso_minutos = 10080, notificado = true where usuario_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.eventos set aviso_minutos = 2880 where usuario_id = auth.uid();
select pg_temp.debe_ser('Ana edita el aviso de su fecha y vuelve a programarse', (select count(*) from public.eventos where usuario_id = auth.uid() and aviso_minutos = 2880 and not notificado), 1);
select pg_temp.debe_fallar('Ana no crea eventos oficiales', $$insert into public.eventos (usuario_id, titulo, fecha) values (null, 'Falso', now())$$);
select pg_temp.debe_fallar('Ana no se responde su sugerencia',
  $$insert into public.sugerencias (texto, estado, respuesta) values ('Hola CEQ', 'respondida', 'Sí, aprobado')$$);
insert into public.sugerencias (texto) values ('Más enchufes en la biblioteca');
select pg_temp.debe_fallar('Ana no lee los votos', 'select * from public.votos');
select pg_temp.debe_fallar('Ana no vacía tablas', 'truncate public.evaluaciones');
select public.votar('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001');
select pg_temp.debe_fallar('Ana no vota dos veces', $$select public.votar('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002')$$);
select pg_temp.debe_ser('resultados visibles', (select votos from public.resultados_encuesta where opcion_id = '50000000-0000-0000-0000-000000000001'), 1);
select pg_temp.debe_ser('Ana no ve carnets ajenos', (select count(*) from public.socios), 0);
insert into public.examenes_finales (materia_id, llamado, nota) values ('30000000-0000-0000-0000-000000000001', 1, 1);
select pg_temp.debe_ser('aplazo no aprueba la materia', (select count(*) from public.materias_estudiante where estado = 'aprobada'), 0);
insert into public.examenes_finales (materia_id, llamado, nota) values ('30000000-0000-0000-0000-000000000001', 2, 5);
select pg_temp.debe_ser('final aprobado aprueba con su nota', (select nota_final::int from public.materias_estudiante where estado = 'aprobada'), 5);
select pg_temp.debe_fallar('Ana no carga finales a nombre de Beto',
  $$insert into public.examenes_finales (usuario_id, materia_id, nota) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', 5)$$);
select pg_temp.debe_fallar('mismo llamado dos veces',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, nota) values ('30000000-0000-0000-0000-000000000001', '2025-1', 3, 1), ('30000000-0000-0000-0000-000000000001', '2025-1', 3, 2)$$);
delete from public.examenes_finales where nota = 5;
select pg_temp.debe_ser('borrar el final aprobado sin registro previo vuelve a sin registro', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001'), 0);
insert into public.materias_estudiante (materia_id, estado) values ('30000000-0000-0000-0000-000000000001', 'cursando');
select pg_temp.debe_fallar('la nota final es entera de 2 a 5 (decimal)', $$update public.materias_estudiante set nota_final = 3.5 where materia_id = '30000000-0000-0000-0000-000000000001'$$);
select pg_temp.debe_fallar('la nota final es entera de 2 a 5 (uno)', $$update public.materias_estudiante set nota_final = 1 where materia_id = '30000000-0000-0000-0000-000000000001'$$);
insert into public.examenes_finales (materia_id, llamado, nota) values ('30000000-0000-0000-0000-000000000001', 2, 4);
select pg_temp.debe_ser('final aprobado desde cursando', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada'), 1);
delete from public.examenes_finales where nota = 4;
select pg_temp.debe_ser('borrar el final aprobado vuelve a cursando (M8)', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'cursando' and nota_final is null), 1);
update public.materias_estudiante set estado = 'aprobada', nota_final = 4 where materia_id = '30000000-0000-0000-0000-000000000001';
delete from public.examenes_finales where nota = 1;
select pg_temp.debe_ser('borrar un aplazo no toca una aprobada a mano', (select nota_final::int from public.materias_estudiante where estado = 'aprobada'), 4);
insert into public.examenes_finales (materia_id, llamado, nota) values ('30000000-0000-0000-0000-000000000001', 3, 5);
select pg_temp.debe_ser('un final sobre una aprobada a mano toma su nota', (select nota_final::int from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada'), 5);
update public.examenes_finales set cursada_anterior = true where nota = 5 and materia_id = '30000000-0000-0000-0000-000000000001';
select pg_temp.debe_ser('pasar ese final a cursada anterior devuelve la aprobada a mano con su nota', (select nota_final::int from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and not nota_desde_final), 4);
update public.examenes_finales set cursada_anterior = false where nota = 5 and materia_id = '30000000-0000-0000-0000-000000000001';
delete from public.examenes_finales where nota = 5 and materia_id = '30000000-0000-0000-0000-000000000001';
select pg_temp.debe_ser('borrar ese final devuelve la aprobada a mano con su nota', (select nota_final::int from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and not nota_desde_final and estado_antes_final is null), 4);
-- Auditoría 23/12: una sola aprobación por cursada, la aprobación saca el pendiente y el cambio de estado es de una vez.
insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2025-2', 1, 'pendiente');
insert into public.examenes_finales (materia_id, periodo, llamado, nota) values ('30000000-0000-0000-0000-000000000001', '2025-2', 2, 5);
select pg_temp.debe_ser('aprobar saca el resultado pendiente', (select count(*) from public.examenes_finales where tipo = 'pendiente'), 0);
select pg_temp.debe_fallar('una segunda aprobación en la misma cursada', $$insert into public.examenes_finales (materia_id, periodo, llamado, nota) values ('30000000-0000-0000-0000-000000000001', '2025-2', 3, 3)$$);
update public.examenes_finales set fecha = current_date where nota = 5 and materia_id = '30000000-0000-0000-0000-000000000001';
select public.cambiar_estado_materia('30000000-0000-0000-0000-000000000001', 'firmada', null, '2025-2');
select pg_temp.debe_ser('volver a firmada borra el final aprobado', (select count(*) from public.examenes_finales where nota >= 2), 0);
select pg_temp.debe_ser('y deja la materia firmada', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'firmada' and nota_final is null), 1);
select pg_temp.debe_fallar('aprobada con nota fuera de escala', $$select public.cambiar_estado_materia('30000000-0000-0000-0000-000000000001', 'aprobada', 1::smallint, '2025-2')$$);
select public.cambiar_estado_materia('30000000-0000-0000-0000-000000000001', 'aprobada', null, '2025-2');
select pg_temp.debe_ser('un seminario se aprueba sin nota', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and nota_final is null), 1);
select public.cambiar_estado_materia('30000000-0000-0000-0000-000000000001', 'pendiente', null, null);
select pg_temp.debe_ser('pendiente borra la materia', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001'), 0);
insert into public.examenes_finales (materia_id, nota) values ('30000000-0000-0000-0000-000000000002', 3);
update public.examenes_finales set materia_id = '30000000-0000-0000-0000-000000000001' where materia_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.debe_ser('mover un intento desaprueba la materia vieja', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'aprobada'), 0);
delete from public.examenes_finales;
select pg_temp.debe_fallar('nota de final fuera de escala', $$insert into public.examenes_finales (materia_id, nota) values ('30000000-0000-0000-0000-000000000001', 6)$$);
reset role;

-- Estudiante Beto ---------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto ve solo su evaluación', (select count(*) from public.evaluaciones), 1);
select pg_temp.debe_ser('Beto no ve eventos de Ana', (select count(*) from public.eventos), 0);
select pg_temp.debe_ser('Beto no ve sugerencias de Ana', (select count(*) from public.sugerencias), 0);
select pg_temp.debe_ser('Beto no borra notas de Ana', pg_temp.filas($q$delete from public.evaluaciones where nombre = '1P'$q$), 0);
select pg_temp.debe_ser('Beto no ve finales de Ana', (select count(*) from public.examenes_finales), 0);
select pg_temp.debe_fallar('Beto no lee la tabla de control de migraciones', 'select * from public.migraciones_aplicadas');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no lee la tabla de control de migraciones', 'select * from public.migraciones_aplicadas');
reset role;
-- Una fila vieja con nota decimal sigue pudiendo actualizarse (solo se controla cuando cambia la nota).
alter table public.materias_estudiante disable trigger materias_estudiante_nota_entera;
insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000002', 'aprobada', 3.5);
alter table public.materias_estudiante enable trigger materias_estudiante_nota_entera;
update public.materias_estudiante set periodo = '2025-1' where materia_id = '30000000-0000-0000-0000-000000000002' and nota_final = 3.5;
select pg_temp.debe_ser('fila vieja con decimal sigue actualizable', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and periodo = '2025-1'), 1);
select pg_temp.debe_fallar('no se cambia a otra nota decimal', $$update public.materias_estudiante set nota_final = 4.5 where materia_id = '30000000-0000-0000-0000-000000000002'$$);
delete from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and nota_final = 3.5;

-- Admin -------------------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.carreras (nombre, semestres) values ('Farmacia', 10);
select pg_temp.debe_ser('admin edita el catálogo', (select count(*) from public.carreras), 2);
insert into public.eventos (usuario_id, titulo, fecha) values (null, 'Inscripciones', now());
select pg_temp.debe_ser('admin ve todos los perfiles', (select count(*) from public.perfiles), 3);
update public.perfiles set rol = 'validador' where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.debe_ser('admin ve sugerencias', (select count(*) from public.sugerencias), 1);
select pg_temp.debe_ser('admin no ve notas de estudiantes', (select count(*) from public.evaluaciones), 0);
select pg_temp.debe_fallar('admin tampoco lee votos', 'select * from public.votos');
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana ve el evento oficial', (select count(*) from public.eventos where usuario_id is null), 1);
reset role;

-- Promedio de firma ------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.materias_estudiante (materia_id, estado, promedio_firma)
  values ('30000000-0000-0000-0000-000000000002', 'firmada', 70)
  on conflict (usuario_id, materia_id) do update set promedio_firma = excluded.promedio_firma;
select pg_temp.debe_ser('Ana guarda su promedio de firma',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and promedio_firma = 70), 1);
select pg_temp.debe_fallar('promedio de firma mayor a 100',
  $$update public.materias_estudiante set promedio_firma = 101 where materia_id = '30000000-0000-0000-0000-000000000002'$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve la firma de Ana',
  (select count(*) from public.materias_estudiante where promedio_firma is not null), 0);
reset role;

-- Porcentaje del final -----------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.examenes_finales (materia_id, periodo, llamado, nota, porcentaje)
  values ('30000000-0000-0000-0000-000000000002', '2026-2', 1, 4, 88.5);
select pg_temp.debe_ser('Ana guarda el porcentaje del final',
  (select count(*) from public.examenes_finales where porcentaje = 88.5), 1);
select pg_temp.debe_fallar('porcentaje del final mayor a 100',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, nota, porcentaje) values ('30000000-0000-0000-0000-000000000002', '2026-2', 2, 4, 120)$$);
reset role;

-- Regularización y recursada ---------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.examenes_finales;
delete from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001';
insert into public.materias_estudiante (materia_id, estado) values ('30000000-0000-0000-0000-000000000001', 'firmada');
insert into public.examenes_finales (materia_id, periodo, llamado, tipo)
  values ('30000000-0000-0000-0000-000000000001', '2026-1', 1, 'regularizacion');
select pg_temp.debe_ser('la regularización no aprueba la materia',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'firmada'), 1);
select pg_temp.debe_fallar('regularización con nota',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values ('30000000-0000-0000-0000-000000000001', '2026-1', 2, 'regularizacion', 5)$$);
select pg_temp.debe_fallar('final sin nota',
  $$insert into public.examenes_finales (materia_id, periodo, llamado) values ('30000000-0000-0000-0000-000000000001', '2026-1', 2)$$);
select pg_temp.debe_fallar('tipo de examen inválido',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values ('30000000-0000-0000-0000-000000000001', '2026-1', 2, 'otro', 3)$$);
select pg_temp.debe_fallar('el llamado de la regularización ya está usado',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, nota) values ('30000000-0000-0000-0000-000000000001', '2026-1', 1, 4)$$);
select pg_temp.debe_fallar('regularización en el 3.er llamado',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2026-2', 3, 'regularizacion')$$);
select pg_temp.debe_fallar('recuperatorio en el 2.º llamado',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2026-2', 2, 'recuperatorio')$$);
select pg_temp.debe_fallar('recuperatorio con nota',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values ('30000000-0000-0000-0000-000000000001', '2026-2', 1, 'recuperatorio', 4)$$);
-- Recu o Regu: uno solo por cursada, aunque sea en otro semestre (la
-- regularización del 2026-1 sigue cargada).
select pg_temp.debe_fallar('recu y regu en la misma cursada',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2026-2', 1, 'recuperatorio')$$);
select pg_temp.debe_fallar('dos regu en la misma cursada',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2026-2', 2, 'regularizacion')$$);
update public.examenes_finales set tipo = 'recuperatorio' where tipo = 'regularizacion';
select pg_temp.debe_ser('el recuperatorio no aprueba la materia',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'firmada'), 1);
-- Al recursar, la nueva cursada puede usar uno de nuevo.
update public.examenes_finales set cursada_anterior = true where tipo = 'recuperatorio';
insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000001', '2026-2', 1, 'regularizacion');
select pg_temp.debe_ser('al recursar se puede volver a usar uno',
  (select count(*) from public.examenes_finales where tipo in ('regularizacion', 'recuperatorio')), 2);
delete from public.examenes_finales where periodo = '2026-2';
update public.examenes_finales set tipo = 'regularizacion', cursada_anterior = false where tipo = 'recuperatorio';
-- Pasar una regularización a final con nota aprueba la materia.
update public.examenes_finales set tipo = 'final', nota = 3 where tipo = 'regularizacion';
select pg_temp.debe_ser('cambiar a final con nota aprueba',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and nota_final = 3), 1);
update public.examenes_finales set nota = 1;
-- Recursar: los finales quedan de la cursada anterior.
update public.examenes_finales set cursada_anterior = true where materia_id = '30000000-0000-0000-0000-000000000001';
select pg_temp.debe_ser('Ana marca sus finales como de una cursada anterior',
  (select count(*) from public.examenes_finales where cursada_anterior), 1);
-- En la nueva cursada puede cargar el mismo periodo y llamado.
insert into public.examenes_finales (materia_id, periodo, llamado, nota) values ('30000000-0000-0000-0000-000000000001', '2026-1', 1, 2);
select pg_temp.debe_ser('nueva cursada aprueba con el mismo llamado',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and nota_final = 2), 1);
delete from public.examenes_finales where not cursada_anterior;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
update public.examenes_finales set cursada_anterior = false;
reset role;
select pg_temp.debe_ser('Beto no cambia los finales de Ana',
  (select count(*) from public.examenes_finales where cursada_anterior), 1);

-- Notificaciones y panel de admin ----------------------------------
-- Un aviso de antes de la migración cuenta como ya notificado: editarlo
-- no le manda un push a todos.
alter table public.avisos disable trigger avisos_notificar;
insert into public.avisos (id, titulo, cuerpo) values ('60000000-0000-0000-0000-0000000000ff', 'Aviso viejo', 'De antes.');
alter table public.avisos enable trigger avisos_notificar;
\ir ../migrations/20261122180000_notificaciones.sql
-- La migración vieja dejó el cartero de noviembre: se vuelve a poner el actual
-- para que lo que sigue pruebe la versión que corre en producción.
\ir ../migrations/20261213010000_recordatorios_y_limites.sql
\ir ../migrations/20261214010000_avisos_y_celulares.sql
-- La anterior vuelve a dejar deshacer_recursada como era: esta la pone al día.
\ir ../migrations/20261231010000_recursar_teoria_y_practica.sql
\ir ../migrations/20261231030000_entregas_con_tilde.sql
update public.avisos set titulo = 'Aviso viejo (corregido)' where id = '60000000-0000-0000-0000-0000000000ff';
select pg_temp.debe_ser('editar un aviso viejo no lo notifica',
  (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-0000000000ff' and estado = 'pendiente'), 0);
update public.perfiles set carrera_id = '10000000-0000-0000-0000-000000000001' where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('token inválido', $$select public.registrar_dispositivo('cualquiera', 'android')$$);
select public.registrar_dispositivo('ExponentPushToken[celuDeAna0001]', 'android');
select public.registrar_dispositivo('ExponentPushToken[celuCompartido01]', 'android');
select pg_temp.debe_ser('Ana ve sus celulares', (select count(*) from public.dispositivos), 2);
select pg_temp.debe_ser('Ana no lee la cola de notificaciones', (select count(*) from public.notificaciones), 0);
select pg_temp.debe_fallar('Ana no programa notificaciones',
  $$insert into public.notificaciones (titulo, cuerpo) values ('Spam', 'spam')$$);
select pg_temp.debe_fallar('Ana no ejecuta el cartero', 'select public.procesar_notificaciones()');
select pg_temp.debe_fallar('Ana no ve el resumen del admin', 'select public.resumen_admin()');
select pg_temp.debe_fallar('Ana no lee los envíos', 'select * from public.envios_push');
select pg_temp.debe_fallar('Ana no publica avisos', $$insert into public.avisos (titulo, cuerpo) values ('x', 'y')$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
-- Beto inicia sesión en el celular que antes usaba Ana: pasa a ser suyo.
select public.registrar_dispositivo('ExponentPushToken[celuCompartido01]', 'android');
select pg_temp.debe_ser('Beto se queda con el celular compartido', (select count(*) from public.dispositivos), 1);
insert into public.eventos (titulo, fecha, aviso_minutos) values ('Parcial de Beto', now() + interval '2 hours', 1440);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana ya no tiene el celular compartido', (select count(*) from public.dispositivos), 1);
insert into public.eventos (titulo, fecha, aviso_minutos) values ('Final de Química General', now() + interval '3 days', 1440);
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.avisos (id, titulo, cuerpo) values ('60000000-0000-0000-0000-000000000001', 'Asamblea', 'El jueves a las 18 h.');
insert into public.avisos (id, titulo, cuerpo, publicar_en) values ('60000000-0000-0000-0000-000000000002', 'Programado', 'Sale mañana.', now() + interval '1 day');
insert into public.avisos (id, titulo, cuerpo, carrera_id) values ('60000000-0000-0000-0000-000000000003', 'Solo Química', 'Para Química.', '10000000-0000-0000-0000-000000000001');
insert into public.avisos (id, titulo, cuerpo, notificar) values ('60000000-0000-0000-0000-000000000004', 'Sin aviso', 'Silencioso.', false);
insert into public.notificaciones (titulo, cuerpo, programada_para) values ('Inscripción a finales', 'Cierra hoy.', now() - interval '1 minute');
insert into public.notificaciones (titulo, cuerpo, programada_para) values ('Para cancelar', 'x', now() + interval '1 hour');
select pg_temp.debe_ser('el admin ve las notificaciones generales', (select count(*) from public.notificaciones), 6);
select pg_temp.debe_ser('el admin cancela una programada',
  pg_temp.filas($q$update public.notificaciones set estado = 'cancelada' where titulo = 'Para cancelar'$q$), 1);
select pg_temp.debe_fallar('el admin no marca como enviada',
  $$update public.notificaciones set estado = 'enviada' where titulo = 'Inscripción a finales'$$);
select pg_temp.debe_fallar('el admin no escribe recordatorios personales',
  $$insert into public.notificaciones (titulo, cuerpo, usuario_id) values ('x', 'y', '00000000-0000-0000-0000-00000000000a')$$);
select pg_temp.debe_ser('el admin ve el aviso programado', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-000000000002'), 1);
select pg_temp.debe_ser('alcance para todos', public.alcance_notificacion(null), 2);
select pg_temp.debe_ser('alcance para Química', public.alcance_notificacion('10000000-0000-0000-0000-000000000001'), 1);
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve el aviso programado', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-000000000002'), 0);
select pg_temp.debe_ser('Ana ve el aviso de su carrera', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-000000000003'), 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve el aviso de otra carrera', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-000000000003'), 0);
reset role;

-- El cartero (como lo corre pg_cron).
select pg_temp.debe_ser('salen aviso general, aviso de carrera, mensaje y recordatorio de Beto', public.procesar_notificaciones(), 4);
select pg_temp.debe_ser('el aviso programado sigue pendiente',
  (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-000000000002' and estado = 'pendiente'), 1);
select pg_temp.debe_ser('el aviso sin notificar no se encola',
  (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-000000000004'), 0);
select pg_temp.debe_ser('la cancelada no sale', (select count(*) from net.pedidos where body::text like '%Para cancelar%'), 0);
select pg_temp.debe_ser('el aviso general llega a los dos celulares',
  (select jsonb_array_length(body) from net.pedidos where body::text like '%Asamblea%'), 2);
select pg_temp.debe_ser('el aviso de Química llega solo a Ana',
  (select count(*) from net.pedidos where body::text like '%Solo Química%' and body::text like '%celuDeAna0001%' and jsonb_array_length(body) = 1), 1);
select pg_temp.debe_ser('el recordatorio de Beto llega solo a Beto',
  (select count(*) from net.pedidos where body::text like '%Parcial de Beto%' and body::text like '%celuCompartido01%' and jsonb_array_length(body) = 1), 1);
select pg_temp.debe_ser('el final de Ana (en 3 días) todavía no se avisa', (select count(*) from net.pedidos where body::text like '%Final de Química%'), 0);
select pg_temp.debe_ser('el tocar abre el aviso',
  (select count(*) from net.pedidos where body -> 0 -> 'data' ->> 'ruta' = '/aviso/60000000-0000-0000-0000-000000000001'), 1);
select pg_temp.debe_ser('una segunda pasada no repite nada', public.procesar_notificaciones(), 0);

-- Editar un aviso ya enviado no lo vuelve a mandar.
update public.avisos set titulo = 'Asamblea (cambió el horario)' where id = '60000000-0000-0000-0000-000000000001';
select pg_temp.debe_ser('editar un aviso enviado no lo reenvía', public.procesar_notificaciones(), 0);
-- Despublicar el programado lo cancela.
update public.avisos set publicado = false where id = '60000000-0000-0000-0000-000000000002';
select pg_temp.debe_ser('despublicar cancela la notificación',
  (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-000000000002' and estado = 'cancelada'), 1);

-- Ana apaga los avisos: no le llegan, pero sí sus recordatorios.
update public.perfiles set notif_avisos = false where id = '00000000-0000-0000-0000-00000000000a';
update public.eventos set fecha = now() + interval '1 hour' where titulo = 'Final de Química General';
insert into public.notificaciones (titulo, cuerpo, creada_por) values ('Solo para quien quiere avisos', 'x', null);
select pg_temp.debe_ser('sale el mensaje y el recordatorio de Ana', public.procesar_notificaciones(), 2);
select pg_temp.debe_ser('a Ana no le llega el mensaje',
  (select count(*) from net.pedidos where body::text like '%Solo para quien quiere avisos%' and body::text like '%celuDeAna0001%'), 0);
select pg_temp.debe_ser('a Ana le llega su recordatorio',
  (select count(*) from net.pedidos where body::text like '%Final de Química%' and body::text like '%celuDeAna0001%'), 1);

-- Un evento sin título no traba el envío para nadie.
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.eventos (titulo, fecha, aviso_minutos) values ('', now() + interval '30 minutes', 60);
reset role;
insert into public.notificaciones (titulo, cuerpo, creada_por) values ('Sale igual', 'x', null);
select pg_temp.debe_ser('un evento sin título no rompe el cartero', public.procesar_notificaciones(), 2);
select pg_temp.debe_ser('el recordatorio sin título usa uno genérico',
  (select count(*) from net.pedidos where body -> 0 ->> 'title' = 'Recordatorio'), 1);

-- Expo avisa que el celular de Ana se desinstaló: se borra.
insert into net._http_response (id, status_code, content)
select id, 200, '{"data":[{"status":"error","details":{"error":"DeviceNotRegistered"}}]}'
from net.pedidos where body::text like '%Final de Química%';
insert into net._http_response (id, status_code, content)
select id, 500, 'no es json' from net.pedidos where body::text like '%Asamblea%';
select public.procesar_notificaciones();
select pg_temp.debe_ser('se borra el celular dado de baja', (select count(*) from public.dispositivos where token = 'ExponentPushToken[celuDeAna0001]'), 0);
select pg_temp.debe_ser('los demás celulares siguen', (select count(*) from public.dispositivos), 1);

-- Guía de trámites ---------------------------------------------------
reset role;
select pg_temp.debe_ser('la guía inicial se cargó una sola vez', (select count(*) from public.tramites where clave is not null), (select count(distinct clave) from public.tramites));
select pg_temp.debe_ser('la guía inicial no está vacía', (select (count(*) >= 30)::int from public.tramites), 1);
select pg_temp.debe_fallar('trámite con enlace inseguro', $$insert into public.tramites (nombre, pasos, formulario_url) values ('Algo', '{a}', 'http://x.com')$$);
select pg_temp.debe_fallar('trámite con modalidad inventada', $$insert into public.tramites (nombre, pasos, modalidad) values ('Algo', '{a}', 'fax')$$);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee trámites', 'select * from public.tramites');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin oculta un trámite', pg_temp.filas($q$update public.tramites set publicado = false where clave = 'titulo-grado'$q$), 1);
insert into public.tramites (nombre, categoria, pasos) values ('Trámite del CEQ', 'Otros', '{Ir a la sede}');
select pg_temp.debe_ser('admin ve los ocultos', (select count(*) from public.tramites where not publicado), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve los ocultos', (select count(*) from public.tramites where clave = 'titulo-grado'), 0);
select pg_temp.debe_ser('Ana ve el trámite nuevo', (select count(*) from public.tramites where nombre = 'Trámite del CEQ'), 1);
select pg_temp.debe_fallar('Ana no crea trámites', $$insert into public.tramites (nombre, pasos) values ('Trucho', '{a}')$$);
select pg_temp.debe_ser('Ana no edita trámites', pg_temp.filas($q$update public.tramites set costo = 'gratis'$q$), 0);
select pg_temp.debe_ser('Ana no borra trámites', pg_temp.filas($q$delete from public.tramites$q$), 0);
reset role;

-- Asistente de reglamentos -------------------------------------------
select pg_temp.debe_ser('el documento inicial se cargó', (select count(*) from public.asistente_documentos where clave = 'regimen-academico-resumen'), 1);
select pg_temp.debe_ser('el documento inicial se partió en pasajes', (select (count(*) >= 3)::int from public.asistente_fragmentos), 1);
select pg_temp.debe_ser('ningún pasaje pasa de 1500 caracteres', (select count(*) from public.asistente_fragmentos where char_length(texto) > 1500), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee documentos del asistente', 'select * from public.asistente_documentos');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana lee los documentos publicados', (select (count(*) >= 1)::int from public.asistente_documentos), 1);
select pg_temp.debe_fallar('Ana no lee los pasajes', 'select * from public.asistente_fragmentos');
select pg_temp.debe_fallar('Ana no lee las consultas de otros', 'select * from public.asistente_consultas');
select pg_temp.debe_fallar('Ana no crea documentos', $$insert into public.asistente_documentos (titulo, texto) values ('Trucho', 'Texto de prueba que no debería entrar')$$);
select pg_temp.debe_ser('Ana no edita documentos', pg_temp.filas($q$update public.asistente_documentos set publicado = false$q$), 0);
select pg_temp.debe_ser('Ana no borra documentos', pg_temp.filas($q$delete from public.asistente_documentos$q$), 0);
select pg_temp.debe_ser('Ana no edita los ajustes', pg_temp.filas($q$update public.asistente_ajustes set activo = false$q$), 0);
select pg_temp.debe_fallar('Ana no puede pedir un turno', $$select public.asistente_turno('00000000-0000-0000-0000-00000000000a')$$);
select pg_temp.debe_fallar('Ana no puede devolver turnos', $$select public.asistente_devolver_turno('00000000-0000-0000-0000-00000000000a')$$);
select pg_temp.debe_fallar('Ana no puede buscar pasajes a mano', $$select * from public.asistente_buscar('firma')$$);
select pg_temp.debe_fallar('Ana no ve el resumen del asistente', 'select public.asistente_resumen()');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin ve el resumen', (select (public.asistente_resumen()->>'documentos')::int >= 1)::int, 1);
select pg_temp.debe_fallar('documento con enlace inseguro', $$insert into public.asistente_documentos (titulo, texto, fuente_url) values ('Doc', 'Texto de prueba con enlace inseguro', 'http://x.com')$$);
insert into public.asistente_documentos (clave, titulo, texto, publicado) values ('doc-largo', 'Resolución de prueba', (select string_agg('Artículo ' || g || '. El estudiante de la matrícula deberá presentar la constancia de pago en Perceptoría antes del vencimiento.', E'\n\n') from generate_series(1, 40) g), true);
reset role;
select pg_temp.debe_ser('un texto largo se parte en varios pasajes', (select (count(*) >= 3)::int from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-largo'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
update public.asistente_documentos set texto = 'Texto nuevo y corto sobre la beca de movilidad estudiantil.' where clave = 'doc-largo';
reset role;
select pg_temp.debe_ser('al editar el texto se rearman los pasajes', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-largo'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
update public.asistente_documentos set publicado = false where clave = 'doc-largo';
reset role;
select pg_temp.debe_ser('un documento oculto no se encuentra', (select count(*) from public.asistente_buscar('beca movilidad estudiantil') where doc_titulo = 'Resolución de prueba'), 0);
update public.asistente_documentos set publicado = true where clave = 'doc-largo';
select pg_temp.debe_ser('un documento publicado se encuentra', (select count(*) from public.asistente_buscar('beca de movilidad') where doc_titulo = 'Resolución de prueba'), 1);
select pg_temp.debe_ser('la búsqueda ignora tildes y mayúsculas', (select (count(*) >= 1)::int from public.asistente_buscar('HABILITACION a final') where doc_texto ilike '%Habilitación%'), 1);
select pg_temp.debe_ser('una pregunta de puras palabras vacías no encuentra nada', (select count(*) from public.asistente_buscar('de la el en un')), 0);
select pg_temp.debe_ser('una pregunta con símbolos raros no rompe', (select (count(*) >= 0)::int from public.asistente_buscar($$'; drop table x; -- & | ! ( ) :*$$)), 1);
select pg_temp.debe_ser('la guía de trámites también se busca', (select (count(*) >= 1)::int from public.asistente_buscar('desmatricularme de una materia') where doc_titulo like 'Guía de trámites:%'), 1);
select pg_temp.debe_ser('"qué necesito para rendir el final" trae el Art. 43', (select count(*) from public.asistente_buscar('¿Qué necesito para rendir el final?') where doc_texto like '%Art. 43%' and doc_texto like '%Promedio ≥ 60 %'), 1);
select pg_temp.debe_ser('el singular encuentra el plural', (select (count(*) >= 1)::int from public.asistente_buscar('obligación administrativa') where doc_texto like '%obligaciones administrativas%'), 1);
select pg_temp.debe_ser('se busca por número de artículo', (select (count(*) >= 1)::int from public.asistente_buscar('¿qué dice el art. 43?') where doc_texto like '%Art. 43%'), 1);
select pg_temp.debe_ser('"cuántas veces puedo faltar a un parcial" trae los parciales', (select (count(*) >= 1)::int from public.asistente_buscar('¿Cuántas veces puedo faltar a un parcial?') where doc_texto like '%faltar a 1 parcial%'), 1);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-titulo', 'Becas de comedor universitario', 'Texto sin esa palabra: se otorgan a estudiantes de bajos recursos.');
select pg_temp.debe_ser('el título del documento también se busca', (select (count(*) >= 1)::int from public.asistente_buscar('comedor') where doc_titulo = 'Becas de comedor universitario'), 1);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-pdf', 'Texto pegado de un PDF', (select string_agg('Art. ' || g || ' El estudiante deberá cumplir lo dispuesto en la presente resolución para el artículo número ' || g || ' del reglamento interno de la facultad.', E'\n') from generate_series(1, 60) g));
select pg_temp.debe_ser('con saltos simples los pasajes empiezan en un artículo', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-pdf' and f.texto !~ '^Art\. '), 0);
select pg_temp.debe_ser('con saltos simples se parte en varios pasajes', (select (count(*) >= 3)::int from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-pdf'), 1);
delete from public.asistente_documentos where clave in ('doc-titulo', 'doc-pdf');
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-n3', 'Resolución de prueba de números', E'Art.72 Las constancias se piden en Mesa de Entrada.\nArt. 73º Los plazos se cuentan en días hábiles según la Res. 0108-00-2024.');
select pg_temp.debe_ser('"Art.72" pegado se encuentra', (select (count(*) >= 1)::int from public.asistente_buscar('¿qué dice el art. 72?') where doc_titulo = 'Resolución de prueba de números'), 1);
select pg_temp.debe_ser('"73º" se encuentra', (select (count(*) >= 1)::int from public.asistente_buscar('artículo 73') where doc_titulo = 'Resolución de prueba de números'), 1);
select pg_temp.debe_ser('el año de una resolución se encuentra', (select (count(*) >= 1)::int from public.asistente_buscar('resolución 2024') where doc_titulo = 'Resolución de prueba de números'), 1);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-n2', 'Disposición sobre embarazo', 'La estudiante embarazada puede solicitar reprogramar parciales y finales presentando un certificado médico.');
select pg_temp.debe_ser('el pasaje que responde gana al título de otro documento', (select count(*) from (select doc_titulo from public.asistente_buscar('¿Puedo reprogramar parciales y finales si estoy embarazada?') limit 1) q where doc_titulo = 'Disposición sobre embarazo'), 1);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-n6', 'Artículo largo', 'Art. 5 ' || repeat('Las condiciones generales se aplican a todos los estudiantes. ', 60));
select pg_temp.debe_ser('un artículo largo se parte en varios pasajes', (select (count(*) >= 3)::int from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-n6'), 1);
select pg_temp.debe_ser('los pasajes de un artículo largo dicen de qué artículo son', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-n6' and f.texto !~ '^(Art\. 5 |\(Art\. 5, continuación\))'), 0);
delete from public.asistente_documentos where clave in ('doc-n2', 'doc-n3', 'doc-n6');
-- Limpieza a 90 días.
insert into public.asistente_consultas (usuario_id, creada_en) values
  ('00000000-0000-0000-0000-00000000000a', now() - interval '89 days'),
  ('00000000-0000-0000-0000-00000000000a', now() - interval '91 days');
select public.asistente_limpiar();
select pg_temp.debe_ser('la limpieza borra solo lo de más de 90 días', (select count(*) from public.asistente_consultas), 1);
delete from public.asistente_consultas;
-- Cortes de pasajes largos.
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-p3', 'Cifras en un artículo largo', 'Art. 9 ' || repeat('La multa por incumplimiento es de 150.000 Gs. y el descuento es del 75 % sobre el arancel. ', 40));
select pg_temp.debe_ser('ningún pasaje arranca en medio de una cifra', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-p3' and f.texto ~ '^(\(Art\. 9, continuación\) )?(0|000|0\.000|5 %|\.)'), 0);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-p4', 'Referencia cortada', 'Art. 50 ' || repeat('El estudiante debe cumplir lo dispuesto en el reglamento interno de la facultad. ', 8) || E'conforme a lo dispuesto en el\nArt. 12 de este reglamento ' || repeat('y las normas complementarias de la cátedra correspondiente. ', 30));
select pg_temp.debe_ser('una referencia en medio de una frase no abre un artículo nuevo', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-p4' and f.texto like '%(Art. 12, continuación)%'), 0);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-p5', 'Artículo con incisos',
  E'Art. 77 Los estudiantes deberán cumplir:\n\n' || (select string_agg(chr(96 + g) || ') ' || repeat('Presentar la documentación completa en Mesa de Entrada dentro del plazo. ', 6), E'\n\n') from generate_series(1, 8) g));
select pg_temp.debe_ser('los incisos sueltos dicen de qué artículo son', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-p5' and f.texto !~ '^(Art\. 77|\(Art\. 77, continuación\))'), 0);
-- Búsqueda por artículo entre muchos pasajes repetidos.
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-p6', 'Reglamento largo de prueba',
  (select string_agg('Art. ' || g || ' ' || repeat('El estudiante deberá cumplir las normas de la facultad y de la cátedra. ', 3) || case when g = 43 then 'Aquí se habla de la 43 exclusiva zeta.' else 'El 43 y el 2 se repiten acá. ' end, E'\n\n') from generate_series(1, 120) g));
select pg_temp.debe_ser('"art. 43" trae el artículo 43 primero', (select count(*) from (select doc_texto from public.asistente_buscar('¿Qué dice el art. 43 zeta?') limit 1) q where doc_texto like '%Art. 43 %zeta%'), 1);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-cap', 'Capítulos y artículos',
  'Art. 12 ' || repeat('El estudiante debe presentar la solicitud en término y forma. ', 4) || E'.\nCAPÍTULO II\nDE LAS SANCIONES\nArt. 13 ' || repeat('Las sanciones se aplican según la gravedad de la falta cometida. ', 30));
select pg_temp.debe_ser('un título de capítulo corta antes del artículo siguiente', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-cap' and f.texto like '%Art. 13%' and f.texto like '%Art. 12, continuación%'), 0);
insert into public.asistente_documentos (clave, titulo, texto) values ('doc-cap2', 'Capítulo suelto', E'Art. 5 ' || repeat('Texto del artículo cinco con varias palabras. ', 6) || E'\n\nCAPÍTULO III\nDe los docentes\n\n' || repeat('Los docentes deben presentar el programa de estudios completo cada semestre. ', 4));
select pg_temp.debe_ser('un capítulo no hereda el artículo anterior', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.clave = 'doc-cap2' and f.texto like '%CAPÍTULO III%' and f.texto like '%Art. 5, continuación%'), 0);
delete from public.asistente_documentos where clave in ('doc-p3', 'doc-p4', 'doc-p5', 'doc-p6', 'doc-cap', 'doc-cap2');
-- El asistente también consulta los datos de la app: homologaciones, contactos, buzón y plan de estudios.
select pg_temp.debe_ser('"¿puedo homologar Química Orgánica I?" trae la homologación oficial', (select (count(*) >= 1)::int from public.asistente_buscar('¿Puedo homologar Química Orgánica I?') where doc_titulo like 'Homologación de materias%' and doc_texto like '%Química Orgánica I%'), 1);
select pg_temp.debe_ser('sin tabla 2018 a 2026 el asistente lo dice', (select count(*) from public.asistente_buscar('si me cambio de plan 2018 al 2026 qué materias me homologan') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 1);
insert into public.homologaciones (clave, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values (null, 'IQ', '2018', '2026', 'Zeta Materia Vieja', 'Zeta Materia Nueva', 'Prueba');
select pg_temp.debe_ser('con una carrera publicada el aviso sigue para las demás', (select count(*) from public.asistente_buscar('si me cambio de plan 2018 al 2026 qué materias me homologan') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 1);
update public.carreras set sigla = 'TQ' where nombre = 'Química';
update public.carreras set sigla = 'TF' where nombre = 'Farmacia';
insert into public.homologaciones (clave, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values (null, 'TQ', 'Plan 2018', '2026', 'Zeta Química Vieja', 'Zeta Química Nueva', 'Prueba');
select pg_temp.debe_ser('publicada una carrera, el aviso nombra solo a la que falta', (select count(*) from public.asistente_buscar('si me cambio de plan 2018 al 2026 qué materias me homologan') where doc_titulo = 'Homologación del plan 2018 al plan 2026' and doc_texto like '%Farmacia%' and doc_texto not like '%estas carreras: Farmacia, Química%' and doc_texto not like '%Química.%'), 1);
insert into public.homologaciones (clave, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values (null, 'TF', '2018', '2026', 'Zeta Materia Vieja', 'Zeta Materia Nueva', 'Prueba');
select pg_temp.debe_ser('con todas las carreras publicadas el aviso desaparece', (select count(*) from public.asistente_buscar('si me cambio de plan 2018 al 2026 qué materias me homologan') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 0);
delete from public.homologaciones where materia_origen = 'Zeta Química Vieja';
update public.carreras set sigla = null where sigla in ('TQ', 'TF');
select pg_temp.debe_ser('el aviso sale primero aunque la pregunta nombre una materia', (select (doc_titulo = 'Homologación del plan 2018 al plan 2026')::int from public.asistente_buscar('¿Me homologan Química Orgánica I del plan 2018 al 2026?', 6) limit 1), 1);
select pg_temp.debe_ser('con años de plan, no mezcla otro par de planes', (select count(*) from public.asistente_buscar('¿Me homologan Química Orgánica I del plan 2018 al 2026?', 10) where doc_titulo like '%plan 2008 a plan 2018'), 0);
select pg_temp.debe_ser('una pregunta de reglamento no trae homologaciones ni plan de estudios', (select count(*) from public.asistente_buscar('¿qué porcentaje de asistencia necesito en la materia de laboratorio?', 10) where doc_titulo like 'Homologación%' or doc_titulo like 'Plan de estudios%'), 0);
select pg_temp.debe_ser('"qué pasa si falto en 2026" no trae el aviso', (select count(*) from public.asistente_buscar('¿Qué pasa si falto a un parcial en 2026?') where doc_titulo like 'Homologación%'), 0);
select pg_temp.debe_ser('"cuánto vale la matrícula 2026" no trae el aviso', (select count(*) from public.asistente_buscar('¿Cuánto vale la matrícula 2026?') where doc_titulo like 'Homologación%'), 0);
select pg_temp.debe_ser('"migrar al plan 2026" trae el aviso', (select count(*) from public.asistente_buscar('¿Cómo es migrar al plan 2026?') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 1);
select pg_temp.debe_ser('"plan nuevo" sin año trae el aviso primero', (select (doc_titulo = 'Homologación del plan 2018 al plan 2026')::int from public.asistente_buscar('¿Me homologan Química Orgánica I si me paso al plan nuevo?', 6) limit 1), 1);
select pg_temp.debe_ser('cambiarse de carrera trae su trámite primero', (select (doc_titulo like '%ambio de carrera%')::int from public.asistente_buscar('¿Cómo me cambio de carrera?', 6) limit 1), 1);
select pg_temp.debe_ser('el aviso aparece con "pasarme al plan 2026"', (select count(*) from public.asistente_buscar('¿Me conviene pasarme al plan 2026?') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 1);
select pg_temp.debe_ser('y con "qué pierdo" al pasar de plan', (select count(*) from public.asistente_buscar('Soy del plan 2018 y quiero pasar al plan 2026, ¿qué pierdo?') where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 1);
select pg_temp.debe_ser('"¿cambiaron las fechas de exámenes 2026?" no trae el aviso', (select count(*) from public.asistente_buscar('¿Cambiaron las fechas de exámenes finales 2026?') where doc_titulo like 'Homologación%'), 0);
select pg_temp.debe_ser('el aviso 2018 a 2026 no tapa al 2008 a 2018', (select count(*) from public.asistente_buscar('¿Me reconocen Química Orgánica I del plan 2008 al 2018?', 10) where doc_titulo = 'Homologación del plan 2018 al plan 2026'), 0);
select pg_temp.debe_ser('ni una pregunta sobre rendir finales', (select count(*) from public.asistente_buscar('¿cuántas veces puedo rendir el final de una materia?', 10) where doc_titulo like 'Homologación%' or doc_titulo like 'Plan de estudios%'), 0);
select pg_temp.debe_ser('y la fila cargada se encuentra', (select (count(*) >= 1)::int from public.asistente_buscar('¿qué pasa con Zeta Materia Vieja si me cambio de plan?') where doc_texto like '%Zeta Materia Nueva%'), 1);
update public.homologaciones set publicado = false where materia_origen = 'Zeta Materia Vieja';
select pg_temp.debe_ser('una homologación oculta no se usa', (select count(*) from public.asistente_buscar('¿me homologan Zeta Materia Vieja?') where doc_texto like '%Zeta Materia Nueva%'), 0);
delete from public.homologaciones where materia_origen = 'Zeta Materia Vieja';
select pg_temp.debe_ser('sin contactos cargados no inventa ninguno', (select count(*) from public.asistente_buscar('teléfono del representante estudiantil') where doc_titulo like 'Contacto:%'), 0);
insert into public.textos_app (clave, valor) values ('contactos', '{"buzon":"https://www.qui.una.py/buzon-de-sugerencias/","contactos":[{"grupo":"repres","seccion":"Consejo Superior Universitario","nombre":"Ana Prueba","cargo":"Representante","correo":"ana@ejemplo.com","telefono":"+595 981 000000","enlace":""},{"grupo":"ceq","nombre":"Sin Medios"},null,"texto",{"grupo":"ceq","nombre":"Enlace Malo","correo":"x@ejemplo.com","enlace":"javascript:alert(1)"}]}'::jsonb) on conflict (clave) do update set valor = excluded.valor;
select pg_temp.debe_ser('un contacto sin medios no se publica', (select count(*) from public.asistente_buscar('quiero el número de teléfono de Sin Medios') where doc_titulo = 'Contacto: Sin Medios'), 0);
select pg_temp.debe_ser('un enlace que no es https no aparece', (select count(*) from public.asistente_buscar('quiero el correo de Enlace Malo') where doc_titulo = 'Contacto: Enlace Malo' and doc_texto like '%javascript%'), 0);
select pg_temp.debe_ser('sin contexto de contacto no salen contactos', (select count(*) from public.asistente_buscar('¿Con qué número de cédula me matriculo?', 10) where doc_titulo like 'Contacto:%'), 0);
select pg_temp.debe_ser('el contacto cargado en el panel se encuentra con su teléfono', (select count(*) from public.asistente_buscar('quiero el número de teléfono de un representante') where doc_titulo = 'Contacto: Ana Prueba' and doc_texto like '%+595 981 000000%'), 1);
select pg_temp.debe_ser('el contacto trae su sección para que Curie sepa a quién corresponde', (select count(*) from public.asistente_buscar('quiero el número de teléfono de un representante') where doc_titulo = 'Contacto: Ana Prueba' and doc_texto like '%Sección: Consejo Superior Universitario%'), 1);
select pg_temp.debe_ser('el buzón de la facultad se encuentra con su enlace', (select count(*) from public.asistente_buscar('¿dónde está el buzón de sugerencias?') where doc_titulo = 'Buzón de sugerencias de la facultad' and doc_url like 'https://%'), 1);
delete from public.textos_app where clave = 'contactos';
insert into public.textos_app (clave, valor) values ('ajustes', '{"apagadas":["asistente"],"textos":{},"redes":[]}'::jsonb) on conflict (clave) do update set valor = excluded.valor;
select pg_temp.debe_ser('la clave ajustes se acepta en textos_app', (select count(*) from public.textos_app where clave = 'ajustes'), 1);
delete from public.textos_app where clave = 'ajustes';
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-0000000000f2', '20000000-0000-0000-0000-000000000001', 'Física II', 2);
insert into public.prerrequisitos (materia_id, requiere_id, tipo) values ('30000000-0000-0000-0000-0000000000f2', '30000000-0000-0000-0000-000000000002', 'aprobada');
select pg_temp.debe_ser('el plan de estudios se consulta: nivel y correlativas', (select count(*) from public.asistente_buscar('¿en qué nivel está Física II y cuáles son sus correlativas?') where doc_titulo = 'Plan de estudios: Química, Plan 2018' and doc_texto like '%"Física II"%semestre 2%Correlativas%Física I (aprobada)%'), 1);
select pg_temp.debe_ser('"qué desbloquea Física I" dice qué materias la piden', (select count(*) from public.asistente_buscar('¿Qué desbloquea Física I?') where doc_titulo = 'Plan de estudios: Química, Plan 2018' and doc_texto like '%"Física I"%Es correlativa de%Física II (aprobada)%'), 1);
select pg_temp.debe_ser('Física II va antes que Física I si se pregunta por Física II', (select (doc_texto like '%"Física II"%')::int from public.asistente_buscar('correlativas de Física II', 1)), 1);
update public.carreras set activa = false where nombre = 'Química';
select pg_temp.debe_ser('una carrera inactiva no se consulta', (select count(*) from public.asistente_buscar('¿en qué nivel está Física II y cuáles son sus correlativas?') where doc_titulo like 'Plan de estudios:%'), 0);
update public.carreras set activa = true where nombre = 'Química';
delete from public.materias where id = '30000000-0000-0000-0000-0000000000f2';
create temp table tram_ocultos as select id from public.tramites where publicado;
select pg_temp.debe_ser('un trámite publicado se encuentra', (select (count(*) >= 1)::int from public.asistente_buscar('cambio de plan académico') where doc_titulo like 'Guía de trámites:%'), 1);
update public.tramites set publicado = false;
select pg_temp.debe_ser('un trámite oculto no se usa', (select count(*) from public.asistente_buscar('cambio de plan académico') where doc_titulo like 'Guía de trámites:%'), 0);
update public.tramites set publicado = true where id in (select id from tram_ocultos);
drop table tram_ocultos;
delete from public.asistente_documentos where clave = 'doc-largo';
select pg_temp.debe_ser('al borrar el documento se borran sus pasajes', (select count(*) from public.asistente_fragmentos f where not exists (select 1 from public.asistente_documentos d where d.id = f.documento_id)), 0);
update public.asistente_ajustes set limite_usuario = 2, limite_total = 3;
select pg_temp.debe_ser('turno 1', (public.asistente_turno('00000000-0000-0000-0000-00000000000a') = 'ok')::int, 1);
select pg_temp.debe_ser('turno 2', (public.asistente_turno('00000000-0000-0000-0000-00000000000a') = 'ok')::int, 1);
select pg_temp.debe_ser('tope diario por persona', (public.asistente_turno('00000000-0000-0000-0000-00000000000a') = 'limite_usuario')::int, 1);
select public.asistente_devolver_turno('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('turno devuelto: vuelve a haber cupo', (public.asistente_turno('00000000-0000-0000-0000-00000000000a') = 'ok')::int, 1);
select pg_temp.debe_ser('y otra vez el tope', (public.asistente_turno('00000000-0000-0000-0000-00000000000a') = 'limite_usuario')::int, 1);
select pg_temp.debe_ser('otra persona sigue', (public.asistente_turno('00000000-0000-0000-0000-00000000000b') = 'ok')::int, 1);
select pg_temp.debe_ser('tope diario total', (public.asistente_turno('00000000-0000-0000-0000-0000000000ad') = 'limite_total')::int, 1);
update public.asistente_ajustes set activo = false;
select pg_temp.debe_ser('apagado desde el panel', (public.asistente_turno('00000000-0000-0000-0000-0000000000ad') = 'desactivado')::int, 1);
update public.asistente_ajustes set activo = true, limite_usuario = 15, limite_total = 500;
delete from public.asistente_consultas;
select public.asistente_turno('00000000-0000-0000-0000-00000000000a') from generate_series(1, 7);
select public.asistente_devolver_turno('00000000-0000-0000-0000-00000000000a') from generate_series(1, 7);
select pg_temp.debe_ser('las devoluciones tienen tope de 5 por día', (select count(*) from public.asistente_consultas where devuelta_en is not null), 5);
delete from public.asistente_consultas;
select pg_temp.debe_fallar('tope por persona fuera de rango', 'update public.asistente_ajustes set limite_usuario = 0');
-- Homologaciones: carga oficial, solo admin edita, estudiantes ven las publicadas ---
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee homologaciones', 'select * from public.homologaciones');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('la carga oficial 2008 a 2018 está completa', (select count(*) from public.homologaciones where clave like 'h2008-2018-%'), 316);
select pg_temp.debe_ser('admin oculta una homologación', pg_temp.filas($q$update public.homologaciones set publicado = false where clave = 'h2008-2018-IQ-01'$q$), 1);
insert into public.homologaciones (carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('IQ', '2018', '2026', 'Álgebra', 'Álgebra Lineal', 'Nota de prueba');
select pg_temp.debe_fallar('homologación sin materia', $$insert into public.homologaciones (carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('IQ', '2018', '2026', '', 'X', 'F')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve las ocultas', (select count(*) from public.homologaciones where clave = 'h2008-2018-IQ-01'), 0);
select pg_temp.debe_ser('Ana ve la homologación nueva', (select count(*) from public.homologaciones where fuente = 'Nota de prueba'), 1);
select pg_temp.debe_fallar('Ana no crea homologaciones', $$insert into public.homologaciones (carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('IQ', '2018', '2026', 'A', 'B', 'F')$$);
select pg_temp.debe_ser('Ana no edita homologaciones', pg_temp.filas($q$update public.homologaciones set nota = 'x'$q$), 0);
select pg_temp.debe_ser('Ana no borra homologaciones', pg_temp.filas($q$delete from public.homologaciones$q$), 0);
reset role;

-- Homologación y convalidación por separado ---
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('la carga oficial quedó como homologación', (select count(*) from public.homologaciones where clave like 'h2008-2018-%' and tipo = 'homologacion'), 316);
insert into public.homologaciones (tipo, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('convalidacion', 'IQ', 'Facultad Politécnica, plan 2018', '2026', 'Física I', 'Física', 'Prueba convalidación');
select pg_temp.debe_fallar('tipo inventado', $$insert into public.homologaciones (tipo, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('regalo', 'IQ', '2018', '2026', 'A', 'B', 'F')$$);
select pg_temp.debe_fallar('origen de más de 80 letras', $$insert into public.homologaciones (tipo, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('convalidacion', 'IQ', repeat('x', 81), '2018', 'A', 'B', 'F')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana ve la convalidación publicada', (select count(*) from public.homologaciones where tipo = 'convalidacion' and fuente = 'Prueba convalidación'), 1);
select pg_temp.debe_fallar('Ana no crea convalidaciones', $$insert into public.homologaciones (tipo, carrera, plan_origen, plan_destino, materia_origen, materia_destino, fuente) values ('convalidacion', 'IQ', 'X', '2018', 'A', 'B', 'F')$$);
reset role;
select pg_temp.debe_ser('Curie encuentra la convalidación con su título', (select count(*) from public.asistente_buscar('convalidación Física I Facultad Politécnica', 12) where doc_titulo like 'Convalidación de materias%Politécnica%'), 1);
select pg_temp.debe_ser('Curie no toma la convalidación por un plan', (select count(*) from public.asistente_buscar('convalidación Física I Facultad Politécnica', 12) where doc_titulo like 'Homologación de materias%Politécnica%'), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin no borra filas oficiales', pg_temp.filas($q$delete from public.homologaciones where clave = 'h2008-2018-IQ-02'$q$), 0);
select pg_temp.debe_ser('admin sí borra las propias', pg_temp.filas($q$delete from public.homologaciones where fuente = 'Prueba convalidación'$q$), 1);
reset role;

-- Carnet de socio con QR (solo quien pagó, verificable) -------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'vale@ejemplo.com', '{"full_name":"Vale"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'ceci@ejemplo.com', '{"full_name":"Ceci"}');
update public.perfiles set rol = 'validador' where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select pg_temp.debe_fallar('Ceci no se da de alta como socia', $$insert into public.socios (ci, nombre, usuario_id) values ('111', 'Ana', '00000000-0000-0000-0000-00000000000a')$$);
select pg_temp.debe_fallar('Ceci no verifica carnets', $$select public.verificar_carnet('CEQ-0001')$$);
select pg_temp.debe_fallar('Ceci no busca estudiantes', $$select * from public.buscar_estudiantes('ana')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin encuentra a Ana por correo', (select count(*) from public.buscar_estudiantes('ana@')), 1);
insert into public.socios (ci, nombre, usuario_id, vigente_hasta)
  values ('4.555.666', 'Ana', '00000000-0000-0000-0000-00000000000a', '2099-12-31');
insert into public.socios (ci, nombre, numero_socio) values ('888', 'A mano', 'CEQ-0003');
insert into public.socios (ci, nombre, vigente_hasta) values ('777', 'Vencida', '2020-12-31');
select pg_temp.debe_ser('número de socio automático sin chocar con uno a mano', (select count(*) from public.socios where numero_socio like 'CEQ-0%'), 3);
select pg_temp.debe_ser('C.I. sin puntos', (select count(*) from public.socios where ci = '4555666'), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana ve solo su carnet', (select count(*) from public.socios), 1);
select pg_temp.debe_ser('Ana no edita su vigencia', pg_temp.filas($q$update public.socios set vigente_hasta = '2199-01-01'$q$), 0);
select pg_temp.debe_fallar('Ana no ve verificaciones', $$select public.verificar_carnet('x')$$);
select pg_temp.debe_fallar('Ana no pone foto fuera de su carpeta', $$select public.poner_foto_carnet((select id from public.socios), '00000000-0000-0000-0000-00000000000b/f.jpg')$$);
select public.poner_foto_carnet((select id from public.socios), '00000000-0000-0000-0000-00000000000a/f.jpg');
create temp table if not exists codigos (socio uuid, viejo text, nuevo text);
grant all on codigos to authenticated;
insert into codigos (socio, viejo) select id, codigo_qr from public.socios;
update codigos set nuevo = public.renovar_codigo_carnet((select id from public.socios));
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select pg_temp.debe_fallar('Ceci no renueva el QR de Ana', $$select public.renovar_codigo_carnet((select socio from codigos))$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select pg_temp.debe_ser('validador no baja la lista de carnets ni sus códigos', (select count(*) from public.socios), 0);
select pg_temp.debe_ser('QR vigente', (select (public.verificar_carnet('CEQ1:' || nuevo)->>'resultado' = 'vigente')::int from codigos), 1);
select pg_temp.debe_ser('QR viejo ya no sirve', (select (public.verificar_carnet('CEQ1:' || viejo)->>'resultado' = 'no_encontrado')::int from codigos), 1);
select pg_temp.debe_ser('por C.I. con puntos', (public.verificar_carnet('4.555.666')->>'nombre' = 'Ana')::int, 1);
select pg_temp.debe_ser('carnet vencido', (public.verificar_carnet('777')->>'resultado' = 'vencido')::int, 1);
select pg_temp.debe_ser('QR con espacio tras el prefijo', (select (public.verificar_carnet('CEQ1: ' || nuevo)->>'resultado' = 'vigente')::int from codigos), 1);
select pg_temp.debe_ser('validador no edita socios', pg_temp.filas($q$update public.socios set activo = false$q$), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
update public.socios set activo = false where ci = '4555666';
select pg_temp.debe_ser('admin ve el registro de verificaciones', (select count(*) from public.verificaciones_carnet), 5);
select pg_temp.debe_ser('carnet dado de baja', (select (public.verificar_carnet('4555666')->>'resultado' = 'inactivo')::int), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve el registro', (select count(*) from public.verificaciones_carnet), 0);
select pg_temp.debe_fallar('nadie escribe el registro a mano', $$insert into public.verificaciones_carnet (resultado) values ('vigente')$$);
reset role;


-- Volver a cursar y deshacer ----------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.examenes_finales;
delete from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002';
insert into public.materias_estudiante (materia_id, estado, promedio_firma)
  values ('30000000-0000-0000-0000-000000000002', 'firmada', 65)
  on conflict (usuario_id, materia_id) do update set estado = 'firmada', promedio_firma = 65, nota_final = null, nota_desde_final = false;
insert into public.evaluaciones (materia_id, nombre, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', '1P', 1, 55), ('30000000-0000-0000-0000-000000000002', '2P', 1, 60);
insert into public.evaluaciones (materia_id, nombre, componente, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', 'Lab', 'laboratorio', 1, 80);
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas) values ('30000000-0000-0000-0000-000000000002', 'teoria', 20, 18);
insert into public.examenes_finales (materia_id, periodo, llamado, nota) values
  ('30000000-0000-0000-0000-000000000002', '2026-2', 1, 1), ('30000000-0000-0000-0000-000000000002', '2026-2', 2, 1), ('30000000-0000-0000-0000-000000000002', '2026-2', 3, 1);
select public.recursar_materia('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('recursar deja la materia cursando sin firma',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'cursando' and promedio_firma is null and respaldo_recursada is not null), 1);
select pg_temp.debe_fallar('no se recursa dos veces seguidas',
  $$select public.recursar_materia('30000000-0000-0000-0000-000000000002')$$);
select pg_temp.debe_ser('recursar borra parciales y conserva el laboratorio',
  (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002'), 1);
select pg_temp.debe_ser('recursar borra la asistencia de teoría',
  (select count(*) from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002'), 0);
select pg_temp.debe_ser('recursar deja los finales en la cursada anterior',
  (select count(*) from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000002' and cursada_anterior), 3);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('Beto no deshace la recursada de Ana',
  $$select public.deshacer_recursada('30000000-0000-0000-0000-000000000002')$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
-- Con un parcial nuevo cargado no se deshace (no se borra nada).
insert into public.evaluaciones (materia_id, nombre, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', 'Nuevo 1P', 1, 90);
select pg_temp.debe_fallar('no se deshace con datos nuevos',
  $$select public.deshacer_recursada('30000000-0000-0000-0000-000000000002')$$);
delete from public.evaluaciones where nombre = 'Nuevo 1P';
select public.deshacer_recursada('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('deshacer vuelve a firmada con su firma',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'firmada' and promedio_firma = 65 and respaldo_recursada is null), 1);
select pg_temp.debe_ser('deshacer devuelve los parciales',
  (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002'), 3);
select pg_temp.debe_ser('deshacer devuelve la asistencia',
  (select count(*) from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002' and clases_asistidas = 18), 1);
select pg_temp.debe_ser('deshacer devuelve los finales a la cursada',
  (select count(*) from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000002' and not cursada_anterior), 3);
select pg_temp.debe_fallar('no se deshace dos veces',
  $$select public.deshacer_recursada('30000000-0000-0000-0000-000000000002')$$);
reset role;
select pg_temp.debe_fallar('sin sesión no se recursa',
  $$set local role anon; select public.recursar_materia('30000000-0000-0000-0000-000000000002')$$);

-- Con 3 aplazos se cursa de nuevo teoría y práctica (Art. 62): también se va el laboratorio, y Deshacer lo devuelve.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas) values ('30000000-0000-0000-0000-000000000002', 'laboratorio', 5, 5);
select public.recursar_materia('30000000-0000-0000-0000-000000000002', true);
select pg_temp.debe_ser('recursar teoría y práctica no deja ninguna nota ni asistencia',
  (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002')
  + (select count(*) from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002'), 0);
-- El laboratorio nuevo es un dato de la cursada nueva: no se deshace encima.
insert into public.evaluaciones (materia_id, nombre, componente, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', 'Lab nuevo', 'laboratorio', 1, 90);
select pg_temp.debe_fallar('no se deshace con un laboratorio nuevo', $$select public.deshacer_recursada('30000000-0000-0000-0000-000000000002')$$);
delete from public.evaluaciones where nombre = 'Lab nuevo';
select public.deshacer_recursada('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('deshacer devuelve parciales y laboratorio',
  (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and (nombre, porcentaje) in (('1P', 55), ('2P', 60), ('Lab', 80))), 3);
select pg_temp.debe_ser('deshacer devuelve las dos asistencias',
  (select count(*) from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002' and (componente, clases_asistidas) in (('teoria', 18), ('laboratorio', 5))), 2);
select pg_temp.debe_ser('deshacer devuelve la firma y los finales',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'firmada' and promedio_firma = 65)
  + (select count(*) from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000002' and not cursada_anterior), 4);
-- La vuelve a cursar y tampoco llega: con parciales nuevos lo puede marcar otra vez, en normal o en opuesto.
select public.recursar_materia('30000000-0000-0000-0000-000000000002');
insert into public.evaluaciones (materia_id, nombre, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', 'Segunda vuelta', 1, 20);
select public.recursar_materia('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('se puede volver a cursar una segunda vez', (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria'), 0);
select pg_temp.debe_fallar('pero no dos veces sin nada nuevo', $$select public.recursar_materia('30000000-0000-0000-0000-000000000002')$$);
select pg_temp.debe_fallar('ni pasar al opuesto sin nada nuevo', $$select public.cursar_semestre_opuesto('30000000-0000-0000-0000-000000000002')$$);
insert into public.evaluaciones (materia_id, nombre, ponderacion, porcentaje) values ('30000000-0000-0000-0000-000000000002', 'Tercera vuelta', 1, 20);
select public.cursar_semestre_opuesto('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('después de recursar puede tomar el opuesto',
  (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and semestre_opuesto and estado = 'cursando'), 1);
select pg_temp.debe_ser('y el laboratorio sigue', (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'laboratorio'), 1);
select public.deshacer_recursada('30000000-0000-0000-0000-000000000002');
select pg_temp.debe_ser('deshacer el opuesto devuelve ese parcial', (select count(*) from public.evaluaciones where nombre = 'Tercera vuelta'), 1);
delete from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.asistencias where materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002';
-- Un final importado y aprobado no pasa a "cuando cursaste antes"; un aplazo importado sí.
insert into public.examenes_finales (materia_id, nota, fecha, origen, nota_extracto) values ('30000000-0000-0000-0000-000000000002', 4, '2025-12-01', 'extracto', 4), ('30000000-0000-0000-0000-000000000002', 1, '2025-07-01', 'extracto', 1);
select pg_temp.debe_fallar('un aprobado importado no pasa a una cursada anterior',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000002', (select id from public.examenes_finales where nota = 4), 1, '{"cursada_anterior":true}'::jsonb)$$);
select pg_temp.debe_ser('la materia sigue aprobada', (select nota_final::int from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'aprobada'), 4);
select public.guardar_final('30000000-0000-0000-0000-000000000002', (select id from public.examenes_finales where nota = 1), 1, '{"cursada_anterior":true}'::jsonb);
select pg_temp.debe_ser('el aplazo sí pasó', (select count(*) from public.examenes_finales where cursada_anterior and nota = 1), 1);
delete from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002';
reset role;
select pg_temp.debe_fallar('sin sesión no se recursa con laboratorio', $$set local role anon; select public.recursar_materia('30000000-0000-0000-0000-000000000002', true)$$);
select pg_temp.debe_ser('el resumen de Curie nombra el Art. 62 una sola vez',
  (select count(*) from regexp_matches((select string_agg(texto, '') from public.asistente_documentos), 'pierde el semestre opuesto', 'g')), 1);

-- Recordatorios antes de clase ----------------------------------------
-- Horas de Paraguay: lunes 23/11/2026.
create or replace function pg_temp.py(t text) returns timestamptz language sql as $$
  select t::timestamp at time zone 'America/Asuncion'
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.horario (titulo, dia_semana, hora_inicio, hora_fin, aula, aviso_minutos)
  values ('Química Orgánica', 1, '07:30', '09:30', 'Aula 12', 30);
insert into public.horario (titulo, dia_semana, hora_inicio, hora_fin) values ('Sin aviso', 1, '07:15', '08:00');
insert into public.horario (titulo, dia_semana, hora_inicio, hora_fin, aviso_minutos) values ('Muy temprano', 2, '00:15', '01:00', 60);
select pg_temp.debe_fallar('aviso de 1 minuto no se acepta',
  $$insert into public.horario (titulo, dia_semana, hora_inicio, hora_fin, aviso_minutos) values ('x', 3, '08:00', '09:00', 1)$$);
select pg_temp.debe_fallar('Beto no ejecuta el encolador', 'select public.encolar_recordatorios_clases()');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve el horario de Beto', (select count(*) from public.horario), 0);
select pg_temp.debe_ser('Ana no cambia el aviso de Beto', pg_temp.filas('update public.horario set aviso_minutos = 5'), 0);
reset role;

select pg_temp.debe_ser('a las 06:59 todavía no', public.encolar_recordatorios_clases(pg_temp.py('2026-11-23 06:59')), 0);
select pg_temp.debe_ser('a las 07:00 avisa la clase de las 07:30', public.encolar_recordatorios_clases(pg_temp.py('2026-11-23 07:00')), 1);
select pg_temp.debe_ser('no repite el mismo día', public.encolar_recordatorios_clases(pg_temp.py('2026-11-23 07:10')), 0);
select public.procesar_notificaciones();
select pg_temp.debe_ser('el aviso de clase llega a Beto con el aula',
  (select count(*) from net.pedidos where body -> 0 ->> 'title' = 'Química Orgánica'
     and body -> 0 ->> 'body' = 'Empieza a las 07:30 en Aula 12.' and body::text like '%celuCompartido01%'), 1);
select pg_temp.debe_ser('la semana siguiente vuelve a avisar', public.encolar_recordatorios_clases(pg_temp.py('2026-11-30 07:05')), 1);
select pg_temp.debe_ser('ya empezada la clase no avisa', public.encolar_recordatorios_clases(pg_temp.py('2026-12-07 07:31')), 0);
update public.horario set hora_inicio = '08:00' where titulo = 'Química Orgánica';
select pg_temp.debe_ser('si cambia la hora vuelve a avisar ese día', public.encolar_recordatorios_clases(pg_temp.py('2026-11-30 07:40')), 1);
select pg_temp.debe_ser('la clase de las 00:15 del martes se avisa el lunes a la noche',
  public.encolar_recordatorios_clases(pg_temp.py('2026-11-23 23:20')), 1);
-- Feriados y asuetos del calendario: no se avisan las clases (martes 08/12/2026, Virgen de Caacupé; lunes 14/12, asueto de prueba).
insert into public.horario (usuario_id, titulo, dia_semana, hora_inicio, hora_fin, aviso_minutos)
  values ('00000000-0000-0000-0000-00000000000b', 'Clase de martes', 2, '10:00', '11:00', 30);
select pg_temp.debe_ser('hay un feriado cargado el 08/12/2026',
  (select count(*) from public.calendario_academico where categoria = 'feriado' and desde = '2026-12-08'), 1);
select pg_temp.debe_ser('un feriado no se avisa la clase', public.encolar_recordatorios_clases(pg_temp.py('2026-12-08 09:40')), 0);
select pg_temp.debe_ser('tampoco la noche anterior, para la clase de las 00:15 del feriado',
  public.encolar_recordatorios_clases(pg_temp.py('2026-12-07 23:20')), 0);
select pg_temp.debe_ser('el martes siguiente se avisa como siempre', public.encolar_recordatorios_clases(pg_temp.py('2026-12-15 09:40')), 1);
insert into public.calendario_academico (clave, anio, categoria, titulo, desde, hasta) values
  ('prueba-asueto', 2026, 'asueto', 'Asueto de prueba', '2026-12-10', '2026-12-14'),
  ('prueba-examenes', 2026, 'examenes', 'Exámenes de prueba', '2026-12-21', '2026-12-21');
select pg_temp.debe_ser('el último día de un asueto largo no se avisa', public.encolar_recordatorios_clases(pg_temp.py('2026-12-14 07:40')), 0);
select pg_temp.debe_ser('otra fecha del calendario (exámenes) no frena el aviso', public.encolar_recordatorios_clases(pg_temp.py('2026-12-21 07:40')), 1);
delete from public.calendario_academico where clave = 'prueba-asueto';
select pg_temp.debe_ser('si se saca el asueto del calendario, el aviso vuelve a salir', public.encolar_recordatorios_clases(pg_temp.py('2026-12-14 07:40')), 1);
delete from public.calendario_academico where clave = 'prueba-examenes';
delete from public.calendario_claves_borradas where clave like 'prueba-%';
delete from public.horario where titulo = 'Clase de martes';
select pg_temp.debe_ser('la clase sin aviso nunca se encola',
  (select count(*) from public.notificaciones where titulo = 'Sin aviso'), 0);

-- Clases de otro plan: no se avisan (A4). Miércoles 25/11/2026 a las 10:00.
insert into public.planes (id, carrera_id, nombre) values ('20000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-000000000001', 'Plan viejo A4');
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-0000000000a4', 'Materia del plan viejo', 1);
create temp table plan_beto_a4 as select carrera_id, plan_id from public.perfiles where id = '00000000-0000-0000-0000-00000000000b';
update public.perfiles set carrera_id = '10000000-0000-0000-0000-000000000001', plan_id = '20000000-0000-0000-0000-000000000001' where id = '00000000-0000-0000-0000-00000000000b';
insert into public.horario (usuario_id, materia_id, titulo, dia_semana, hora_inicio, hora_fin, aviso_minutos) values
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-0000000000a4', null, 3, '10:00', '11:00', 30),
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', null, 3, '10:00', '11:00', 30),
  ('00000000-0000-0000-0000-00000000000b', null, 'Ahora es mía A4', 3, '10:00', '11:00', 30);
select pg_temp.debe_ser('A4: avisa la del plan y la propia, no la de otro plan',
  public.encolar_recordatorios_clases(pg_temp.py('2026-11-25 09:40')), 2);
select pg_temp.debe_ser('A4: la clase de otro plan no se encola',
  (select count(*) from public.notificaciones where titulo = 'Materia del plan viejo'), 0);
update public.perfiles set plan_id = null where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.debe_ser('A4: sin plan elegido, todas avisan',
  public.encolar_recordatorios_clases(pg_temp.py('2026-12-02 09:40')), 3);
update public.perfiles set carrera_id = (select carrera_id from plan_beto_a4), plan_id = (select plan_id from plan_beto_a4) where id = '00000000-0000-0000-0000-00000000000b';
delete from public.horario where dia_semana = 3 and hora_inicio = '10:00' and usuario_id = '00000000-0000-0000-0000-00000000000b';
delete from public.materias where id = '30000000-0000-0000-0000-0000000000a4';
delete from public.planes where id = '20000000-0000-0000-0000-0000000000a4';

-- Borrar mi cuenta ----------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000cc', 'carla@ejemplo.com', '{"full_name":"Carla"}');
insert into public.evaluaciones (usuario_id, materia_id, nombre, ponderacion, porcentaje)
  values ('00000000-0000-0000-0000-0000000000cc', '30000000-0000-0000-0000-000000000001', '1P de Carla', 30, 70);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no puede borrar cuentas', 'select public.eliminar_mi_cuenta()');
select pg_temp.como('00000000-0000-0000-0000-0000000000cc');
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('se borra el usuario', (select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000cc'), 0);
select pg_temp.debe_ser('se borra su perfil', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-0000000000cc'), 0);
select pg_temp.debe_ser('se borran sus notas', (select count(*) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-0000000000cc'), 0);
select pg_temp.debe_ser('los demás usuarios siguen', (select count(*) from auth.users where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), 2);
select pg_temp.debe_ser('las notas de Beto siguen', (select (count(*) > 0)::int from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'), 1);

-- Validar el carnet físico con una foto ------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.socios (ci, nombre, vigente_hasta) values ('5300222', 'Carla Duarte', '2025-12-31');
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select pg_temp.debe_fallar('carnet vencido no se valida', $$select public.solicitar_carnet('Carla Vencida', '5300222', null, '2020-12-31', '00000000-0000-0000-0000-0000000000c2/f.jpg')$$);
select pg_temp.debe_fallar('vencimiento imposible (más de 6 años)', $$select public.solicitar_carnet('Carla', '5300222', null, (current_date + 2600), '00000000-0000-0000-0000-0000000000c2/f.jpg')$$);
select pg_temp.debe_fallar('la foto tiene que ser suya', $$select public.solicitar_carnet('Carla', '5300222', null, (current_date + 300), '00000000-0000-0000-0000-00000000000a/f.jpg')$$);
select pg_temp.debe_fallar('no escribe la tabla a mano', $$insert into public.solicitudes_carnet (nombre, ci, vigente_hasta, foto_path) values ('x', '1234', current_date + 10, 'x')$$);
-- Otro diseño de carnet, que dura más de 3 años: se acepta.
select public.solicitar_carnet('Carla Duarte', '5.300.222', null, (current_date + 1500), '00000000-0000-0000-0000-0000000000c2/f1.jpg');
select public.solicitar_carnet('Carla Duarte', '5300222', 'CEQ-0777', (current_date + 400), '00000000-0000-0000-0000-0000000000c2/f2.jpg');
select pg_temp.debe_ser('una sola pendiente (la segunda la reemplaza)', (select count(*) from public.solicitudes_carnet), 1);
select pg_temp.debe_fallar('no se aprueba a sí misma', $$select public.aprobar_solicitud_carnet(id, created_at) from public.solicitudes_carnet$$);
select pg_temp.debe_ser('Carla ve su solicitud', (select count(*) from public.solicitudes_carnet), 1);
select pg_temp.debe_ser('sin aprobar no tiene carnet', (select count(*) from public.socios), 0);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no ve solicitudes ajenas', (select count(*) from public.solicitudes_carnet), 0);
reset role;
create temp table if not exists sols as select id, created_at from public.solicitudes_carnet;
grant select on sols to authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select pg_temp.debe_fallar('validador no aprueba', $$select public.aprobar_solicitud_carnet(id, created_at) from sols$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin ve la pendiente', (select count(*) from public.solicitudes_carnet where estado = 'pendiente'), 1);
select pg_temp.debe_fallar('no aprueba una versión que no vio', $$select public.aprobar_solicitud_carnet((select id from public.solicitudes_carnet where estado = 'pendiente'), '2000-01-01')$$);
select public.aprobar_solicitud_carnet(id, created_at) from public.solicitudes_carnet where estado = 'pendiente';
select pg_temp.debe_ser('se vincula al socio que el CEQ cargó con esa cédula', (select count(*) from public.socios where ci = '5300222' and usuario_id = '00000000-0000-0000-0000-0000000000c2' and numero_socio = 'CEQ-0777' and vigente_hasta = current_date + 400), 1);
select pg_temp.debe_fallar('no se aprueba dos veces', $$select public.aprobar_solicitud_carnet(id, created_at) from sols$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select pg_temp.debe_ser('Carla ve su carnet', (select count(*) from public.socios), 1);
select pg_temp.debe_fallar('con carnet vigente no pide otro', $$select public.solicitar_carnet('Carla', '5300222', null, (current_date + 300), '00000000-0000-0000-0000-0000000000c2/f3.jpg')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('socio dado de baja no se reactiva solo', $$select public.solicitar_carnet('Ana', '4555666', null, (current_date + 30), '00000000-0000-0000-0000-00000000000a/f.jpg')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.solicitar_carnet('Beto', '6000111', null, (current_date + 30), '00000000-0000-0000-0000-00000000000b/f.jpg');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.rechazar_solicitud_carnet((select id from public.solicitudes_carnet where estado = 'pendiente'), 'La foto no se lee');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto ve el motivo del rechazo', (select count(*) from public.solicitudes_carnet where estado = 'rechazada' and motivo = 'La foto no se lee'), 1);
select pg_temp.debe_ser('rechazada no habilita', (select count(*) from public.socios where activo), 0);
reset role;

-- El carnet vence al empezar el semestre siguiente --------------------
reset role;
select pg_temp.debe_ser('el del 2.º 2026 vale hasta el día anterior al 2/3/2027', (public.carnet_vale_hasta('2026-12-31') = '2027-03-01')::int, 1);
select pg_temp.debe_ser('una fecha a mitad de semestre vale lo mismo', (public.carnet_vale_hasta('2026-09-15') = '2027-03-01')::int, 1);
select pg_temp.debe_ser('el del 1.º 2026 mira las clases del 2.º (3/8/2026)', (public.carnet_vale_hasta('2026-07-31') = '2026-08-02')::int, 1);
select pg_temp.debe_ser('sin inicio de clases cargado: fin de febrero', (public.carnet_vale_hasta('2031-12-31') = '2032-02-29')::int, 1);
select pg_temp.debe_ser('sin inicio de clases cargado: 31 de julio', (public.carnet_vale_hasta('2031-07-31') = '2031-07-31')::int, 1);
select pg_temp.debe_ser('sin vencimiento no vence', (public.carnet_vale_hasta(null) is null)::int, 1);
select pg_temp.debe_ser('una fecha infinita no rompe la cuenta', (public.carnet_vale_hasta('infinity') = 'infinity')::int, 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.calendario_academico (anio, semestre, categoria, titulo, desde, hasta) values
  (2032, 1, 'clases', 'Inicio de clases', '2032-03-02', '2032-03-02');
select pg_temp.debe_ser('el CEQ carga el inicio de clases y cambia el vencimiento', (public.carnet_vale_hasta('2031-12-31') = '2032-03-01')::int, 1);
insert into public.calendario_academico (anio, semestre, categoria, titulo, desde, hasta) values
  (2032, 1, 'clases', 'Clases del primer semestre', '2032-03-08', '2032-06-19'),
  (2032, 1, 'clases', 'Fin de clases', '2032-06-19', '2032-06-19'),
  (2032, 1, 'inscripcion', 'Matriculación', '2032-02-16', '2032-03-16'),
  (2031, 2, 'clases', 'Fin de clases', '2031-11-15', '2031-11-15'),
  -- Mal clasificadas o que no son el inicio del semestre: no cortan los carnets de todos.
  (2032, 1, 'clases', 'Clases de nivelación', '2032-02-01', '2032-02-20'),
  (2032, 1, 'clases', 'Inicio de clases de nivelación', '2032-02-16', '2032-02-16'),
  (2032, 1, 'clases', 'Clases del curso probatorio para ingresantes', '2032-02-16', '2032-05-30'),
  (2032, 1, 'clases', 'Cierre de actas', '2032-02-18', '2032-02-18'),
  (2032, 1, 'clases', 'Presentación de solicitudes de fin de carrera', '2032-02-16', '2032-05-30'),
  (2032, 1, 'clases', 'Clases de recuperación de laboratorio', '2032-02-23', '2032-02-28'),
  (2031, 2, 'clases', 'Cierre de actas', '2031-07-20', '2031-07-20');
select pg_temp.debe_ser('el período de clases manda sobre la fecha suelta', (public.carnet_vale_hasta('2031-12-31') = '2032-03-07')::int, 1);
select pg_temp.debe_ser('el fin de clases no cuenta como inicio', (public.carnet_vale_hasta('2031-07-31') = '2031-07-31')::int, 1);
delete from public.calendario_academico where desde >= '2031-01-01';
-- Un carnet cuyo semestre (por fecha) ya terminó o es de ayer, y sigue valiendo. El 1/8 se usa el día mismo.
insert into public.socios (ci, nombre, usuario_id, vigente_hasta)
  values ('9100200', 'Socia En Espera', '00000000-0000-0000-0000-0000000000ad', current_date - (to_char(current_date, 'MM-DD') <> '08-01')::int);
select pg_temp.debe_ser('la app lee vale_hasta como una columna más', (select (s.vale_hasta = public.carnet_vale_hasta(s.vigente_hasta))::int from public.socios s where s.ci = '9100200'), 1);
select pg_temp.debe_ser('el panel la cuenta como vigente', (select count(*) from public.socios s where s.ci = '9100200' and s.vale_hasta >= current_date), 1);
select pg_temp.debe_ser('la lista de estudiantes también', (select socio_vigente::int from public.listar_estudiantes() where id = '00000000-0000-0000-0000-0000000000ad'), 1);
select pg_temp.debe_ser('al verificar da vigente y dice hasta cuándo', (select (r->>'resultado' = 'vigente' and (r->>'vale_hasta')::date >= current_date)::int from public.verificar_carnet('9100200') r), 1);
select pg_temp.debe_ser('uno de hace dos semestres da vencido', (public.verificar_carnet('777')->>'resultado' = 'vencido')::int, 1);
select pg_temp.debe_fallar('con el carnet todavía válido no pide otro que no agrega nada', $$select public.solicitar_carnet('Socia En Espera', '9100200', null, (select vigente_hasta from public.socios where ci = '9100200'), '00000000-0000-0000-0000-0000000000ad/f.jpg')$$);
select public.solicitar_carnet('Socia En Espera', '9100200', null, current_date + 400, '00000000-0000-0000-0000-0000000000ad/f.jpg');
select public.aprobar_solicitud_carnet(id, created_at) from public.solicitudes_carnet where ci = '9100200';
select pg_temp.debe_ser('con el carnet todavía válido puede mandar el renovado, y al aprobarlo se extiende', (select count(*) from public.socios where ci = '9100200' and vigente_hasta = current_date + 400), 1);
reset role;
delete from public.solicitudes_carnet where ci = '9100200';
delete from public.socios where ci = '9100200';
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no calcula vigencias', $$select public.carnet_vale_hasta('2026-12-31')$$);
reset role;

-- Calendario académico ----------------------------------------------
reset role;
select pg_temp.debe_ser('el calendario 2026 se cargó una sola vez', (select count(*) from public.calendario_academico where clave is not null), (select count(distinct clave) from public.calendario_academico));
select pg_temp.debe_ser('el calendario no está vacío', (select (count(*) >= 60)::int from public.calendario_academico), 1);
select pg_temp.debe_fallar('rango al revés', $$insert into public.calendario_academico (anio, categoria, titulo, desde, hasta) values (2026, 'clases', 'Algo', '2026-05-02', '2026-05-01')$$);
select pg_temp.debe_fallar('categoría inventada', $$insert into public.calendario_academico (anio, categoria, titulo, desde, hasta) values (2026, 'fiesta', 'Algo', '2026-05-01', '2026-05-01')$$);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee el calendario', 'select * from public.calendario_academico');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana lee el calendario', (select (count(*) >= 60)::int from public.calendario_academico), 1);
select pg_temp.debe_fallar('Ana no agrega fechas', $$insert into public.calendario_academico (anio, categoria, titulo, desde, hasta) values (2026, 'clases', 'Trucho', '2026-05-01', '2026-05-01')$$);
select pg_temp.debe_ser('Ana no edita fechas', pg_temp.filas($q$update public.calendario_academico set titulo = 'Sin clases'$q$), 0);
select pg_temp.debe_ser('Ana no borra fechas', pg_temp.filas($q$delete from public.calendario_academico$q$), 0);
select pg_temp.debe_fallar('Ana no ve las claves borradas', 'select * from public.calendario_claves_borradas');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.calendario_academico (anio, semestre, categoria, titulo, desde, hasta) values (2027, 1, 'clases', 'Clases 2027', '2027-02-22', '2027-06-05');
select pg_temp.debe_ser('admin edita una fecha', pg_temp.filas($q$update public.calendario_academico set titulo = 'Navidad (feriado)' where clave = '2026-fer-navidad'$q$), 1);
select pg_temp.debe_ser('admin borra una fecha', pg_temp.filas($q$delete from public.calendario_academico where clave = '2026-asu-noche-vieja'$q$), 1);
reset role;
\i supabase/migrations/20261123120000_calendario_academico.sql
select pg_temp.debe_ser('lo borrado no vuelve al re-ejecutar', (select count(*) from public.calendario_academico where clave = '2026-asu-noche-vieja'), 0);
select pg_temp.debe_ser('lo editado no se pisa', (select count(*) from public.calendario_academico where titulo = 'Navidad (feriado)'), 1);

-- Panel: aviso de carnets por validar --------------------------------
reset role;
select pg_temp.debe_ser('al admin le llega un aviso por cada pedido (el reenvío inmediato no repite)',
  (select count(*) from public.notificaciones where ruta = '/admin/solicitudes-carnet' and usuario_id = '00000000-0000-0000-0000-0000000000ad'), 2);
select pg_temp.debe_ser('a los estudiantes no les llega',
  (select count(*) from public.notificaciones where ruta = '/admin/solicitudes-carnet' and usuario_id <> '00000000-0000-0000-0000-0000000000ad'), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el resumen cuenta los carnets pendientes', (public.pendientes_panel() ->> 'carnets_pendientes')::int, 0);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no ve los pendientes del panel', 'select public.pendientes_panel()');

-- Horarios de finales ------------------------------------------------
select pg_temp.debe_fallar('Ana no carga horarios', $$insert into public.horarios_finales (carrera_id, titulo) values ('10000000-0000-0000-0000-000000000001', 'Trucho')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('no se crea ya publicado', $$insert into public.horarios_finales (carrera_id, titulo, publicado) values ('10000000-0000-0000-0000-000000000001', 'Diciembre', true)$$);
insert into public.horarios_finales (id, carrera_id, titulo) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Diciembre 2026');
select pg_temp.debe_fallar('no se publica vacío', $$select public.publicar_horario_finales('60000000-0000-0000-0000-000000000001')$$);
select pg_temp.debe_ser('guarda las fechas de una vez', public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001',
  '[{"materia":"Química General","llamado":1,"fecha":"2026-12-07","hora":"08:00"},{"materia":"Química General","llamado":2,"fecha":"2026-12-21","hora":""},{"materia":"Física I","llamado":1,"fecha":"2026-12-09","hora":"13:30","aula":"Aula 3"}]'::jsonb), 3);
select pg_temp.debe_fallar('fecha inválida no guarda nada', $$select public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001', '[{"materia":"Física I","llamado":1,"fecha":"2026-13-40"}]'::jsonb)$$);
select pg_temp.debe_ser('las fechas siguen enteras tras el error', (select count(*) from public.fechas_finales), 3);
-- Plan y semestre opuesto: opcionales; sin ellos, todos los planes.
select pg_temp.debe_ser('sin planes = todos', (select count(*) from public.fechas_finales where planes = '{}' and not semestre_opuesto), 3);
select pg_temp.debe_ser('guarda planes y semestre opuesto', public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001',
  '[{"materia":"Química General","llamado":1,"fecha":"2026-12-07","hora":"08:00","planes":[2026,2018,2018]},{"materia":"Química General","llamado":2,"fecha":"2026-12-21","planes":[2018],"semestre_opuesto":true},{"materia":"Física I","llamado":1,"fecha":"2026-12-09","hora":"13:30","aula":"Aula 3"}]'::jsonb), 3);
select pg_temp.debe_ser('planes sin repetir y en orden', (select count(*) from public.fechas_finales where materia = 'Química General' and llamado = 1 and planes = '{2018,2026}'), 1);
select pg_temp.debe_ser('marca de semestre opuesto', (select count(*) from public.fechas_finales where semestre_opuesto and planes = '{2018}'), 1);
select pg_temp.debe_fallar('plan fuera de rango no guarda', $$select public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001', '[{"materia":"Física I","llamado":1,"fecha":"2026-12-09","planes":[18]}]'::jsonb)$$);
select pg_temp.debe_fallar('planes con otro formato no guarda', $$select public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001', '[{"materia":"Física I","llamado":1,"fecha":"2026-12-09","planes":"2018"}]'::jsonb)$$);
select pg_temp.debe_ser('las fechas siguen tras los errores', (select count(*) from public.fechas_finales), 3);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve el borrador', (select count(*) from public.horarios_finales), 0);
select pg_temp.debe_ser('Beto no ve sus fechas', (select count(*) from public.fechas_finales), 0);
select pg_temp.debe_fallar('Beto no publica', $$select public.publicar_horario_finales('60000000-0000-0000-0000-000000000001')$$);
select pg_temp.debe_fallar('Beto no guarda fechas', $$select public.guardar_fechas_finales('60000000-0000-0000-0000-000000000001', '[]'::jsonb)$$);
select pg_temp.debe_ser('Beto no publica a mano', pg_temp.filas($q$update public.horarios_finales set publicado = true$q$), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('publicar devuelve las fechas', public.publicar_horario_finales('60000000-0000-0000-0000-000000000001'), 3);
select public.publicar_horario_finales('60000000-0000-0000-0000-000000000001');
update public.horarios_finales set publicado = false where id = '60000000-0000-0000-0000-000000000001';
select public.publicar_horario_finales('60000000-0000-0000-0000-000000000001');
reset role;
select pg_temp.debe_ser('avisa una sola vez a la carrera (ni al re-publicar tras ocultarlo)', (select count(*) from public.notificaciones where ruta = '/finales-fechas' and carrera_id = '10000000-0000-0000-0000-000000000001' and usuario_id is null), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto ve el horario publicado', (select count(*) from public.fechas_finales), 3);
select pg_temp.debe_ser('Beto no borra fechas', pg_temp.filas($q$delete from public.fechas_finales$q$), 0);

-- Horarios de clases oficiales ---------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no carga horarios de clases', $$insert into public.horarios_clases (carrera_id, titulo) values ('10000000-0000-0000-0000-000000000001', 'Trucho')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('no se crea ya publicado (clases)', $$insert into public.horarios_clases (carrera_id, titulo, publicado) values ('10000000-0000-0000-0000-000000000001', '1.er periodo', true)$$);
insert into public.horarios_clases (id, carrera_id, plan_anio, titulo) values ('61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 2018, '1.er periodo 2027');
select pg_temp.debe_fallar('no se publica sin clases', $$select public.publicar_horario_clases('61000000-0000-0000-0000-000000000001')$$);
select pg_temp.debe_ser('guarda las clases de una vez', public.guardar_clases_oficiales('61000000-0000-0000-0000-000000000001',
  '[{"materia":"Química General","nivel":1,"seccion":"A","dia_semana":1,"hora_inicio":"07:00","hora_fin":"08:30","aula":"Aula 12","tipo_clase":"teoria"},{"materia":"Física I","nivel":1,"dia_semana":2,"hora_inicio":"07:00","hora_fin":"08:30","aula":"","tipo_clase":""}]'::jsonb), 2);
select pg_temp.debe_fallar('hora al revés no guarda nada', $$select public.guardar_clases_oficiales('61000000-0000-0000-0000-000000000001', '[{"materia":"Física I","dia_semana":2,"hora_inicio":"09:00","hora_fin":"08:00"}]'::jsonb)$$);
select pg_temp.debe_fallar('tipo de clase inventado', $$select public.guardar_clases_oficiales('61000000-0000-0000-0000-000000000001', '[{"materia":"Física I","dia_semana":2,"hora_inicio":"07:00","hora_fin":"08:00","tipo_clase":"siesta"}]'::jsonb)$$);
select pg_temp.debe_ser('las clases siguen enteras tras el error', (select count(*) from public.clases_oficiales), 2);
select pg_temp.debe_ser('el panel cuenta el borrador', (public.pendientes_panel() ->> 'clases_borrador')::int, 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve el horario en borrador', (select count(*) from public.horarios_clases), 0);
select pg_temp.debe_ser('Beto no ve sus clases', (select count(*) from public.clases_oficiales), 0);
select pg_temp.debe_fallar('Beto no publica el horario de clases', $$select public.publicar_horario_clases('61000000-0000-0000-0000-000000000001')$$);
select pg_temp.debe_fallar('Beto no guarda clases', $$select public.guardar_clases_oficiales('61000000-0000-0000-0000-000000000001', '[]'::jsonb)$$);
select pg_temp.debe_ser('Beto no publica a mano (clases)', pg_temp.filas($q$update public.horarios_clases set publicado = true$q$), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('publicar devuelve las clases', public.publicar_horario_clases('61000000-0000-0000-0000-000000000001'), 2);
update public.horarios_clases set publicado = false where id = '61000000-0000-0000-0000-000000000001';
select public.publicar_horario_clases('61000000-0000-0000-0000-000000000001');
reset role;
select pg_temp.debe_ser('avisa una sola vez a la carrera (clases)', (select count(*) from public.notificaciones where ruta = '/agenda' and carrera_id = '10000000-0000-0000-0000-000000000001' and usuario_id is null and titulo = 'Salió el horario de clases'), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto ve el horario de clases publicado', (select count(*) from public.clases_oficiales), 2);
select pg_temp.debe_ser('Beto no borra clases oficiales', pg_temp.filas($q$delete from public.clases_oficiales$q$), 0);
select pg_temp.debe_ser('Beto no cambia clases oficiales', pg_temp.filas($q$update public.clases_oficiales set aula = 'Patio'$q$), 0);

-- Ventanas flotantes -------------------------------------------------
select pg_temp.debe_fallar('Beto no crea ventanas', $$insert into public.ventanas (titulo) values ('Hola')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('botón sin destino', $$insert into public.ventanas (titulo, boton_texto) values ('Hola', 'Ir')$$);
select pg_temp.debe_fallar('destino raro', $$insert into public.ventanas (titulo, boton_texto, boton_destino) values ('Hola', 'Ir', 'javascript:alert(1)')$$);
select pg_temp.debe_fallar('color inventado', $$insert into public.ventanas (titulo, color) values ('Hola', 'fucsia')$$);
select pg_temp.debe_fallar('imagen sin https', $$insert into public.ventanas (titulo, imagen_url) values ('Hola', 'http://x.com/a.png')$$);
insert into public.ventanas (titulo, cuerpo, boton_texto, boton_destino, color) values ('Para todos', 'Hola', 'Ver', '/calendario', '#1879B4');
insert into public.ventanas (titulo, carrera_id) values ('Para otra carrera', (select id from public.carreras where id <> '10000000-0000-0000-0000-000000000001' limit 1));
insert into public.ventanas (titulo, desde) values ('Programada', now() + interval '1 day');
insert into public.ventanas (titulo, activa) values ('Apagada', false);
insert into public.ventanas (titulo, desde, hasta) values ('Vencida', now() - interval '2 days', now() - interval '1 day');
select pg_temp.debe_ser('admin ve todas', (select count(*) from public.ventanas), 5);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto ve solo las vigentes para él', (select count(*) from public.ventanas), (select case when exists (select 1 from public.carreras where id <> '10000000-0000-0000-0000-000000000001') then 1 else 2 end));
select pg_temp.debe_ser('Beto no edita ventanas', pg_temp.filas($q$update public.ventanas set titulo = 'x'$q$), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no ve ventanas', 'select * from public.ventanas');
reset role;

-- Fin del semestre -----------------------------------------------------
-- Beto elige el sábado 05/12/2026 como último día de clases.
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto elige su fin de semestre',
  pg_temp.filas($q$update public.perfiles set fin_clases = '2026-12-05' where id = '00000000-0000-0000-0000-00000000000b'$q$), 1);
select pg_temp.debe_fallar('Beto no ejecuta el vaciado', 'select public.vaciar_horarios_terminados()');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana no cambia el fin de semestre de Beto',
  pg_temp.filas($q$update public.perfiles set fin_clases = '2030-01-01' where id = '00000000-0000-0000-0000-00000000000b'$q$), 0);
reset role;
select pg_temp.debe_ser('después del fin de semestre no se avisan clases',
  public.encolar_recordatorios_clases(pg_temp.py('2026-12-07 07:30')), 0);
create temp table clases_beto as
  select count(*) as n from public.horario where usuario_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.debe_ser('Beto tiene clases antes del vaciado', (select case when n > 0 then 1 else 0 end from clases_beto), 1);
select pg_temp.debe_ser('el último día de clases todavía no se vacía',
  public.vaciar_horarios_terminados(pg_temp.py('2026-12-05 23:59')), 0);
select pg_temp.debe_ser('al día siguiente se borra todo su horario',
  public.vaciar_horarios_terminados(pg_temp.py('2026-12-06 00:10')), (select n from clases_beto));
select pg_temp.debe_ser('y la fecha queda en blanco para el próximo semestre',
  (select count(*) from public.perfiles where fin_clases is not null), 0);
drop table clases_beto;

-- De qué semestre es cada clase del horario (cambiada_el) ---------------
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.horario (id, titulo, dia_semana, hora_inicio, hora_fin, avisado_el, cambiada_el) values
  ('7a000000-0000-0000-0000-000000000001', 'Clase de prueba', 1, '07:00', '08:00', '2026-12-28', '2020-01-01');
select pg_temp.debe_ser('la fecha la pone la base, no quien carga la clase',
  (select count(*) from public.horario where titulo = 'Clase de prueba' and cambiada_el > now() - interval '1 minute'), 1);
select pg_temp.debe_fallar('Beto no cambia esa fecha', $$update public.horario set cambiada_el = null where titulo = 'Clase de prueba'$$);
reset role;
alter table public.horario disable trigger fechar_clase;
update public.horario set cambiada_el = null where titulo = 'Clase de prueba';
alter table public.horario enable trigger fechar_clase;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
update public.horario set aviso_minutos = 15, aula = null, hora_inicio = '07:00' where titulo = 'Clase de prueba';
reset role;
update public.horario set avisado_el = '2027-01-04' where titulo = 'Clase de prueba';
select pg_temp.debe_ser('cambiar el aviso o avisar no la hace nueva',
  (select count(*) from public.horario where titulo = 'Clase de prueba' and cambiada_el is null), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
update public.horario set hora_inicio = '07:30' where titulo = 'Clase de prueba';
select pg_temp.debe_ser('cambiarle la hora, sí',
  (select count(*) from public.horario where titulo = 'Clase de prueba' and cambiada_el is not null), 1);
insert into public.horario (id, usuario_id, titulo, dia_semana, hora_inicio, hora_fin) values
  ('7a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Repetida', 1, '07:00', '08:00') on conflict (id) do nothing;
select pg_temp.debe_ser('devolver dos veces la misma clase no la repite',
  (select count(*) from public.horario where titulo in ('Clase de prueba', 'Repetida')), 1);
delete from public.horario where titulo = 'Clase de prueba';
reset role;

-- Lista de estudiantes y encuestas privadas --------------------------
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no ve la lista de estudiantes', 'select * from public.listar_estudiantes()');
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no ve la lista de estudiantes', 'select * from public.listar_estudiantes()');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin ve a todos los registrados',
  (select count(*) from public.listar_estudiantes()), (select count(*) from public.perfiles));
select pg_temp.debe_ser('admin ve el correo de Ana',
  (select count(*) from public.listar_estudiantes() where correo = 'ana@ejemplo.com'), 1);
select pg_temp.debe_ser('admin crea una encuesta privada',
  pg_temp.filas($q$insert into public.encuestas (id, pregunta, resultados_publicos) values ('40000000-0000-0000-0000-000000000009', '¿Privada?', false)$q$), 1);
select pg_temp.debe_ser('admin carga sus opciones',
  pg_temp.filas($q$insert into public.opciones_encuesta (id, encuesta_id, texto) values ('50000000-0000-0000-0000-000000000091', '40000000-0000-0000-0000-000000000009', 'A'), ('50000000-0000-0000-0000-000000000092', '40000000-0000-0000-0000-000000000009', 'B')$q$), 2);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.votar('40000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000091');
select pg_temp.debe_fallar('Beto no lee los votos directamente', 'select count(*) from public.votos');
select pg_temp.debe_ser('Beto no ve los resultados de la encuesta privada',
  (select count(*) from public.resultados_encuesta where encuesta_id = '40000000-0000-0000-0000-000000000009'), 0);
select pg_temp.debe_ser('Beto sigue viendo los de una encuesta pública',
  (select count(*) from public.resultados_encuesta where encuesta_id = '40000000-0000-0000-0000-000000000001'), 2);
do $d$ begin
  update public.encuestas set resultados_publicos = true where id = '40000000-0000-0000-0000-000000000009';
exception when others then null;
end $d$;
reset role;
select pg_temp.debe_ser('la encuesta sigue privada',
  (select count(*) from public.encuestas where id = '40000000-0000-0000-0000-000000000009' and not resultados_publicos), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('admin sí ve el voto de la encuesta privada',
  (select votos from public.resultados_encuesta where opcion_id = '50000000-0000-0000-0000-000000000091'), 1);
select pg_temp.debe_ser('admin puede hacer públicos los resultados después',
  pg_temp.filas($q$update public.encuestas set resultados_publicos = true where id = '40000000-0000-0000-0000-000000000009'$q$), 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('y entonces Beto los ve',
  (select votos from public.resultados_encuesta where opcion_id = '50000000-0000-0000-0000-000000000091'), 1);
reset role;

-- Marcar las que curso: no pisa ni deshace lo que ya tenía estado ----
reset role;
delete from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.materias_estudiante (materia_id, estado, nota_final) values ('30000000-0000-0000-0000-000000000001', 'aprobada', 4);
create temp table marcadas as
  with r as (
    insert into public.materias_estudiante (materia_id, estado)
    values ('30000000-0000-0000-0000-000000000001', 'cursando'), ('30000000-0000-0000-0000-000000000002', 'cursando')
    on conflict (usuario_id, materia_id) do nothing returning materia_id)
  select materia_id from r;
select pg_temp.debe_ser('marcar cursando solo crea las que no tenían estado', (select count(*) from marcadas), 1);
delete from public.materias_estudiante where materia_id in (select materia_id from marcadas) and estado = 'cursando';
select pg_temp.debe_ser('deshacer no toca la aprobada con su nota', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000001' and estado = 'aprobada' and nota_final = 4), 1);
select pg_temp.debe_ser('deshacer quita la que se marcó', (select count(*) from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002'), 0);
reset role;
drop table marcadas;
delete from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b';

-- Finales por ID, tope de 3 y Recu/Regu (auditoría 25/11) -------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.examenes_finales;
-- Un 4 importado del extracto (sin semestre ni llamado) corregido a 3: una sola fila.
insert into public.examenes_finales (materia_id, nota, fecha, origen, nota_extracto)
  values ('30000000-0000-0000-0000-000000000002', 4, '2025-12-01', 'extracto', 4);
select public.guardar_final('30000000-0000-0000-0000-000000000002',
  (select id from public.examenes_finales where origen = 'extracto'), 1,
  '{"periodo":"2025-2","llamado":1,"tipo":"final","nota":3,"fecha":"2025-12-01"}'::jsonb);
select pg_temp.debe_ser('editar un importado no lo duplica', (select count(*) from public.examenes_finales), 1);
select pg_temp.debe_ser('el importado conserva su origen y nota original',
  (select count(*) from public.examenes_finales where origen = 'extracto' and nota = 3 and nota_extracto = 4 and version = 2), 1);
select pg_temp.debe_ser('la materia queda aprobada con 3', (select nota_final::int from public.materias_estudiante where materia_id = '30000000-0000-0000-0000-000000000002'), 3);
select pg_temp.debe_fallar('versión vieja no pisa el cambio de otro dispositivo',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000002', (select id from public.examenes_finales limit 1), 1, '{"periodo":"2025-2","llamado":1,"tipo":"final","nota":5}'::jsonb)$$);
select pg_temp.debe_fallar('borrar con versión vieja', $$select public.borrar_final((select id from public.examenes_finales limit 1), 1)$$);
select public.borrar_final((select id from public.examenes_finales limit 1), 2);
select pg_temp.debe_ser('borrado por ID', (select count(*) from public.examenes_finales), 0);
-- Tope de 3 finales rendidos (pendiente cuenta, ausente no), venga de donde venga.
insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values
  ('30000000-0000-0000-0000-000000000002', '2026-1', 1, 'final', 1),
  ('30000000-0000-0000-0000-000000000002', '2026-1', 2, 'ausente', null),
  ('30000000-0000-0000-0000-000000000002', '2026-1', 3, 'final', 1),
  ('30000000-0000-0000-0000-000000000002', '2026-2', 1, 'pendiente', null);
select pg_temp.debe_fallar('cuarto final en la base',
  $$insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values ('30000000-0000-0000-0000-000000000002', '2026-2', 2, 'final', 4)$$);
select pg_temp.debe_fallar('cuarto final por guardar_llamados',
  $$select public.guardar_llamados('30000000-0000-0000-0000-000000000002', array['2026-2'], '[{"periodo":"2026-2","llamado":1,"tipo":"pendiente"},{"periodo":"2026-2","llamado":2,"tipo":"final","nota":4}]'::jsonb)$$);
select pg_temp.debe_fallar('cuarto final por guardar_final',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000002', null, null, '{"periodo":"2026-2","llamado":2,"tipo":"final","nota":4}'::jsonb)$$);
select pg_temp.debe_ser('ausente no gasta: otro ausente entra',
  pg_temp.filas($q$insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000002', '2026-2', 3, 'ausente')$q$), 1);
select pg_temp.debe_fallar('reemplazar un llamado ocupado sin que la app lo sepa',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000002', null, null, '{"periodo":"2026-1","llamado":2,"tipo":"ausente"}'::jsonb)$$);
select public.guardar_final('30000000-0000-0000-0000-000000000002', null, null, '{"periodo":"2026-1","llamado":2,"tipo":"ausente","fecha":"2026-07-10"}'::jsonb,
  (select id from public.examenes_finales where periodo = '2026-1' and llamado = 2), 1);
select pg_temp.debe_ser('reemplazo avisado: sigue una sola fila en ese llamado',
  (select count(*) from public.examenes_finales where periodo = '2026-1' and llamado = 2 and fecha = '2026-07-10'), 1);
delete from public.examenes_finales;
-- Regu con su llamado, en una transacción y con ID estable.
select public.guardar_parcial('30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
  '{"nombre":"Regularización","componente":"teoria","ponderacion":1,"porcentaje":70,"rendida":true}'::jsonb,
  '{"tipo":"regularizacion","periodo":"2026-2","llamado":2}'::jsonb);
select public.guardar_parcial('30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
  '{"nombre":"Regularización","componente":"teoria","ponderacion":1,"porcentaje":75,"rendida":true}'::jsonb,
  '{"tipo":"regularizacion","periodo":"2026-2","llamado":2}'::jsonb);
select pg_temp.debe_ser('reintentar la Regu no duplica la evaluación', (select count(*) from public.evaluaciones where id = '60000000-0000-0000-0000-000000000001' and porcentaje = 75), 1);
select pg_temp.debe_ser('ni el llamado', (select count(*) from public.examenes_finales where tipo = 'regularizacion' and llamado = 2 and evaluacion_id = '60000000-0000-0000-0000-000000000001'), 1);
select pg_temp.debe_ser('la Regu sin semestre_opuesto queda en semestre normal', (select count(*) from public.examenes_finales where tipo = 'regularizacion' and not semestre_opuesto), 1);
select public.guardar_parcial('30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
  '{"nombre":"Regularización","componente":"teoria","ponderacion":1,"porcentaje":75,"rendida":true}'::jsonb,
  '{"tipo":"regularizacion","periodo":"2026-2","llamado":2,"semestre_opuesto":true}'::jsonb);
select pg_temp.debe_ser('la Regu guarda que fue en semestre opuesto', (select count(*) from public.examenes_finales where tipo = 'regularizacion' and semestre_opuesto), 1);
select pg_temp.debe_fallar('Recu en el segundo llamado',
  $$select public.guardar_parcial('30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '{"nombre":"Recuperatorio","porcentaje":70}'::jsonb, '{"tipo":"recuperatorio","periodo":"2026-2","llamado":2}'::jsonb)$$);
select pg_temp.debe_ser('un fallo no deja la evaluación a medias', (select count(*) from public.evaluaciones where nombre = 'Recuperatorio'), 0);
select pg_temp.debe_fallar('Regu después de un final',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000001', null, null, '{"periodo":"2026-2","llamado":1,"tipo":"final","nota":1}'::jsonb)$$);
select public.borrar_parcial('60000000-0000-0000-0000-000000000001', true);
select pg_temp.debe_ser('borrar la Regu borra su llamado', (select count(*) from public.examenes_finales), 0);
select pg_temp.debe_ser('y la evaluación', (select count(*) from public.evaluaciones where id = '60000000-0000-0000-0000-000000000001'), 0);
select pg_temp.debe_fallar('Recu en semestre opuesto',
  $$select public.guardar_parcial('30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', '{"nombre":"Recuperatorio","porcentaje":70}'::jsonb, '{"tipo":"recuperatorio","periodo":"2026-2","llamado":1,"semestre_opuesto":true}'::jsonb)$$);
select pg_temp.debe_ser('el Recu en opuesto no deja nada a medias', (select count(*) from public.evaluaciones where id = '60000000-0000-0000-0000-000000000002'), 0);
-- Opuesto con importados sin ubicar: no se sabe cuántos quedan.
insert into public.examenes_finales (materia_id, nota, origen) values ('30000000-0000-0000-0000-000000000001', 1, 'extracto'), ('30000000-0000-0000-0000-000000000001', 1, 'extracto');
select pg_temp.debe_fallar('semestre opuesto con importados sin ubicar', $$select public.cursar_semestre_opuesto('30000000-0000-0000-0000-000000000001')$$);
delete from public.examenes_finales;
-- APK viejo: importar sin origen lo marca igual como del extracto.
insert into public.examenes_finales (materia_id, nota, fecha) values ('30000000-0000-0000-0000-000000000002', 2, '2024-12-01');
select pg_temp.debe_ser('import viejo queda como extracto', (select count(*) from public.examenes_finales where origen = 'extracto' and nota_extracto = 2), 1);
delete from public.examenes_finales;
-- guardar_llamados (APK viejo) conserva origen, nota del extracto y semestre opuesto.
insert into public.examenes_finales (materia_id, periodo, llamado, nota, origen, nota_extracto, semestre_opuesto)
  values ('30000000-0000-0000-0000-000000000002', '2026-1', 1, 3, 'extracto', 4, true);
select public.guardar_llamados('30000000-0000-0000-0000-000000000002', array['2026-1'], '[{"periodo":"2026-1","llamado":1,"tipo":"final","nota":3}]'::jsonb);
select pg_temp.debe_ser('guardar_llamados conserva lo del intento',
  (select count(*) from public.examenes_finales where origen = 'extracto' and nota_extracto = 4 and semestre_opuesto), 1);
delete from public.examenes_finales;
-- Con más de 3 de antes (la app vieja no limitaba), se pueden corregir igual.
reset role;
alter table public.examenes_finales disable trigger examenes_finales_tope;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.examenes_finales (materia_id, periodo, llamado, tipo, nota) values
  ('30000000-0000-0000-0000-000000000002', '2026-1', 1, 'final', 1), ('30000000-0000-0000-0000-000000000002', '2026-1', 2, 'final', 1),
  ('30000000-0000-0000-0000-000000000002', '2026-1', 3, 'final', 1), ('30000000-0000-0000-0000-000000000002', '2026-2', 1, 'pendiente', null);
reset role;
alter table public.examenes_finales enable trigger examenes_finales_tope;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.guardar_final('30000000-0000-0000-0000-000000000002', (select id from public.examenes_finales where tipo = 'pendiente'), 1,
  '{"periodo":"2026-2","llamado":1,"tipo":"final","nota":2}'::jsonb);
select pg_temp.debe_ser('completar la nota con 4 viejos se puede', (select count(*) from public.examenes_finales where periodo = '2026-2' and nota = 2), 1);
delete from public.examenes_finales;
-- La Regu no se convierte en final por guardar_final.
insert into public.examenes_finales (materia_id, periodo, llamado, tipo) values ('30000000-0000-0000-0000-000000000002', '2026-1', 1, 'regularizacion');
select pg_temp.debe_fallar('Regu a final por la API',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000002', (select id from public.examenes_finales limit 1), 1, '{"periodo":"2026-1","llamado":1,"tipo":"final","nota":1}'::jsonb)$$);
delete from public.examenes_finales;
-- Plan de otra carrera.
select pg_temp.debe_fallar('plan que no es de la carrera',
  $$update public.perfiles set carrera_id = null, plan_id = '20000000-0000-0000-0000-000000000001' where id = auth.uid()$$);
insert into public.examenes_finales (id, materia_id, periodo, llamado, nota) values ('70000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '2026-2', 1, 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.borrar_final('70000000-0000-0000-0000-000000000001', 1);
select pg_temp.debe_fallar('Beto no edita el final de Ana',
  $$select public.guardar_final('30000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 1, '{"periodo":"2026-2","llamado":1,"nota":5}'::jsonb)$$);
reset role;
select pg_temp.debe_ser('Beto no borra el final de Ana', (select count(*) from public.examenes_finales where id = '70000000-0000-0000-0000-000000000001' and nota = 1), 1);
delete from public.examenes_finales where id = '70000000-0000-0000-0000-000000000001';


-- Auditoría 2026-12-11 -----------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ declare m text; begin
  begin
    insert into public.eventos (titulo, fecha) select 'x', now() + interval '1 day' from generate_series(1, 700);
  exception when others then m := sqlerrm; end;
  if m is null or m not like 'Tenés demasiadas fechas%' then raise exception 'FALLÓ: tope de eventos (%)', m; end if;
end $$;
reset role;
select pg_temp.debe_ser('es_validador sin permiso para anon', has_function_privilege('anon', 'public.es_validador()', 'execute')::int, 0);
select pg_temp.debe_ser('es_admin sigue para anon (ping)', has_function_privilege('anon', 'public.es_admin()', 'execute')::int, 1);
-- Admin por correo: solo con el correo confirmado.
insert into public.admins_por_correo (email) values ('jefe@ejemplo.com');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000f1', 'jefe@ejemplo.com', null);
select pg_temp.debe_ser('correo sin confirmar no nace admin', (select (rol = 'estudiante')::int from public.perfiles where id = '00000000-0000-0000-0000-0000000000f1'), 1);
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.debe_ser('al confirmar pasa a admin', (select (rol = 'admin')::int from public.perfiles where id = '00000000-0000-0000-0000-0000000000f1'), 1);
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1';
delete from public.admins_por_correo where email = 'jefe@ejemplo.com';
-- El validador ve la foto solo del socio que acaba de verificar.
insert into public.socios (ci, nombre, foto_path) values ('9191', 'Foto Test', 'zz/foto-test.jpg');
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select pg_temp.debe_ser('validador no ve la foto sin verificar', public.validador_vio_foto('zz/foto-test.jpg')::int, 0);
select public.verificar_carnet('9191');
select pg_temp.debe_ser('validador ve la foto tras verificar', public.validador_vio_foto('zz/foto-test.jpg')::int, 1);
select pg_temp.debe_ser('validador no ve otras fotos', public.validador_vio_foto('zz/otra.jpg')::int, 0);
reset role;
delete from public.verificaciones_carnet; delete from public.socios where ci = '9191';
-- Una baja del CEQ no se reactiva por una solicitud.
reset role;
insert into public.socios (ci, nombre, activo) values ('4545', 'Baja Test', false);
insert into public.solicitudes_carnet (usuario_id, nombre, ci, vigente_hasta, foto_path)
  values ('00000000-0000-0000-0000-00000000000a', 'Ana', '4545', current_date + 30, '00000000-0000-0000-0000-00000000000a/f.jpg');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('no se reactiva una baja por solicitud',
  $$select public.aprobar_solicitud_carnet(id, created_at) from public.solicitudes_carnet where ci = '4545' and estado = 'pendiente'$$);
reset role;
delete from public.solicitudes_carnet where ci = '4545'; delete from public.socios where ci = '4545';

-- Topes ajustados (auditoría de código 2) ---------------------------
-- Los eventos pasados no cuentan para el tope de la agenda.
reset role;
insert into public.eventos (usuario_id, titulo, fecha)
  select '00000000-0000-0000-0000-00000000000a', 'viejo', now() - interval '30 days' from generate_series(1, 700);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.eventos where usuario_id = auth.uid() and fecha > now();
insert into public.eventos (titulo, fecha) values ('Final con muchos eventos viejos', now() + interval '3 days');
reset role;
select pg_temp.debe_ser('eventos pasados no llenan la agenda', (select count(*) from public.eventos where titulo = 'Final con muchos eventos viejos'), 1);
-- Pero hay un tope total: no se cargan fechas pasadas sin límite.
reset role;
insert into public.eventos (usuario_id, titulo, fecha)
  select '00000000-0000-0000-0000-00000000000a', 'viejo', now() - interval '60 days' from generate_series(1, 1299);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ declare m text; begin
  begin
    insert into public.eventos (titulo, fecha) values ('Una pasada de más', now() - interval '90 days');
  exception when others then m := sqlerrm; end;
  if m is null or m not like 'Llegaste al máximo de fechas%' then raise exception 'FALLÓ: tope total de eventos (%)', m; end if;
end $$;
reset role;
delete from public.eventos where usuario_id = '00000000-0000-0000-0000-00000000000a';
-- verificar_carnet: 60 búsquedas a mano por hora; el QR no cuenta.
insert into public.socios (ci, nombre) values ('8181', 'Tope Test');
create temp table qr_tope as select codigo_qr from public.socios where ci = '8181';
grant select on qr_tope to authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
do $$ declare m text; begin
  for i in 1..60 loop perform public.verificar_carnet('8181'); end loop;
  begin
    perform public.verificar_carnet('8181');
  exception when others then m := sqlerrm; end;
  if m is null or m not like 'Hiciste demasiadas consultas%' then raise exception 'FALLÓ: tope de 60 búsquedas a mano (%)', m; end if;
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select pg_temp.debe_ser('el QR sigue andando después del tope', (select (public.verificar_carnet('CEQ1:' || codigo_qr)->>'resultado' = 'vigente')::int from qr_tope), 1);
reset role;
-- El QR también tiene un tope (alto): 600 por hora.
insert into public.verificaciones_carnet (validador_id, resultado, por_qr)
  select '00000000-0000-0000-0000-0000000000c1', 'no_encontrado', true from generate_series(1, 600);
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
do $$ declare m text; q text; begin
  select codigo_qr into q from qr_tope;
  begin
    perform public.verificar_carnet('CEQ1:' || q);
  exception when others then m := sqlerrm; end;
  if m is null or m not like 'Hiciste demasiadas consultas%' then raise exception 'FALLÓ: tope de QR (%)', m; end if;
end $$;
reset role;
delete from public.verificaciones_carnet; delete from public.socios where ci = '8181';

-- Invitaciones de admin -------------------------------------------
delete from public.notificaciones;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'admin2@ejemplo.com', '{"full_name":"Admin Dos"}');
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no invita admins', $$select public.invitar_admin('nuevo@ejemplo.com')$$);
select pg_temp.debe_fallar('anon no ve su invitación', $$select * from public.mi_invitacion_admin()$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('un estudiante no invita admins', $$select public.invitar_admin('beto@ejemplo.com')$$);
select pg_temp.debe_fallar('un estudiante no crea invitaciones directo', $$insert into public.invitaciones_admin (email) values ('ana@ejemplo.com')$$);
select pg_temp.debe_fallar('un estudiante no ve la lista de invitaciones', $$select * from public.listar_invitaciones_admin()$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('correo inválido', $$select public.invitar_admin('no es un correo')$$);
select pg_temp.debe_fallar('correo vacío', $$select public.invitar_admin('   ')$$);
select pg_temp.debe_fallar('invitar a quien ya es admin', $$select public.invitar_admin('ADMIN2@ejemplo.com')$$);
select public.invitar_admin('  Ana@Ejemplo.COM ');
select pg_temp.debe_fallar('dos invitaciones pendientes al mismo correo', $$select public.invitar_admin('ana@ejemplo.com')$$);
select pg_temp.debe_fallar('reenviar enseguida', $$select public.reenviar_invitacion_admin((select id from public.invitaciones_admin where email = 'ana@ejemplo.com'))$$);
select pg_temp.debe_ser('el admin ve la invitación', (select count(*) from public.listar_invitaciones_admin() where email = 'ana@ejemplo.com' and estado = 'pendiente'), 1);
select pg_temp.debe_fallar('el admin tampoco escribe directo en la tabla', $$update public.invitaciones_admin set estado = 'aceptada'$$);
reset role;
select pg_temp.debe_ser('el correo se guarda en minúsculas y sin espacios', (select count(*) from public.invitaciones_admin where email = 'ana@ejemplo.com'), 1);
select pg_temp.debe_ser('sin clave de envío el correo queda sin configurar', (select count(*) from public.invitaciones_admin where email = 'ana@ejemplo.com' and correo_estado = 'sin_configurar'), 1);
select pg_temp.debe_ser('a Ana, que ya tiene cuenta, le llega la notificación',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-00000000000a' and ruta = '/invitacion-admin'), 1);

-- Ana ve su invitación; Beto no, y no la puede responder.
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve la invitación de Ana', (select count(*) from public.mi_invitacion_admin()), 0);
select pg_temp.debe_ser('Beto no ve la tabla de invitaciones', (select count(*) from public.invitaciones_admin), 0);
select pg_temp.debe_fallar('Beto no acepta la invitación de Ana', $$select public.responder_invitacion_admin((select id from public.mi_invitacion_admin()), true)$$);
reset role;
create temp table inv_ana as select id from public.invitaciones_admin where email = 'ana@ejemplo.com';
grant select on inv_ana to authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('Beto no acepta la invitación de Ana con su id', $$select public.responder_invitacion_admin((select id from inv_ana), true)$$);
select pg_temp.debe_fallar('Beto no rechaza la invitación de Ana', $$select public.responder_invitacion_admin((select id from inv_ana), false)$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana ve su invitación', (select count(*) from public.mi_invitacion_admin()), 1);
select pg_temp.debe_fallar('Ana no se pone admin sola', $$update public.perfiles set rol = 'admin' where id = auth.uid()$$);
select pg_temp.debe_fallar('Ana no cambia la invitación directo', $$update public.invitaciones_admin set estado = 'aceptada'$$);
select pg_temp.debe_fallar('Ana no revoca', $$select public.revocar_invitacion_admin((select id from inv_ana))$$);
select pg_temp.debe_fallar('Ana no reenvía', $$select public.reenviar_invitacion_admin((select id from inv_ana))$$);
reset role;

-- Sin el correo confirmado no se acepta.
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('sin correo confirmado no ve la invitación', (select count(*) from public.mi_invitacion_admin()), 0);
select pg_temp.debe_fallar('sin correo confirmado no acepta', $$select public.responder_invitacion_admin((select id from inv_ana), true)$$);
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000a';

-- Vencida: no se acepta, la lista la muestra vencida, se puede reenviar (renueva) o invitar de nuevo.
update public.invitaciones_admin set vence_en = now() - interval '1 minute', ultimo_envio = now() - interval '1 hour' where email = 'ana@ejemplo.com';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('vencida no se ve', (select count(*) from public.mi_invitacion_admin()), 0);
select pg_temp.debe_fallar('vencida no se acepta', $$select public.responder_invitacion_admin((select id from inv_ana), true)$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('la lista la trae pendiente con el plazo pasado', (select count(*) from public.listar_invitaciones_admin() where email = 'ana@ejemplo.com' and estado = 'pendiente' and vence_en <= now()), 1);
select public.reenviar_invitacion_admin((select id from inv_ana));
reset role;
select pg_temp.debe_ser('reenviar renueva el plazo y cuenta el envío',
  (select count(*) from public.invitaciones_admin where email = 'ana@ejemplo.com' and estado = 'pendiente' and envios = 2 and vence_en > now() + interval '6 days'), 1);
select pg_temp.debe_ser('reenviar vuelve a notificar a Ana',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-00000000000a' and ruta = '/invitacion-admin'), 2);
update public.invitaciones_admin set envios = 5, ultimo_envio = now() - interval '1 hour' where email = 'ana@ejemplo.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('más de 5 envíos', $$select public.reenviar_invitacion_admin((select id from inv_ana))$$);
reset role;
update public.invitaciones_admin set envios = 2 where email = 'ana@ejemplo.com';

-- Si quien invitó ya no es admin, la invitación no vale.
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
select public.invitar_admin('beto@ejemplo.com');
reset role;
update public.perfiles set rol = 'estudiante' where id = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('sin quien invitó como admin, no se ve', (select count(*) from public.mi_invitacion_admin()), 0);
select pg_temp.debe_fallar('sin quien invitó como admin, no se acepta',
  $$select public.responder_invitacion_admin((select id from public.invitaciones_admin where email = 'beto@ejemplo.com'), true)$$);
reset role;
-- Otro admin la reenvía: queda a su nombre y vuelve a valer.
update public.invitaciones_admin set ultimo_envio = now() - interval '1 hour' where email = 'beto@ejemplo.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.reenviar_invitacion_admin((select id from public.invitaciones_admin where email = 'beto@ejemplo.com'));
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('reenviada por un admin actual, vuelve a valer', (select count(*) from public.mi_invitacion_admin()), 1);
reset role;
select pg_temp.debe_ser('la reenviada queda a nombre de quien la reenvió',
  (select count(*) from public.invitaciones_admin where email = 'beto@ejemplo.com' and invitada_por = '00000000-0000-0000-0000-0000000000ad'), 1);
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
-- Beto la rechaza: sigue estudiante.
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.responder_invitacion_admin((select i.id from public.mi_invitacion_admin() i), false);
reset role;
select pg_temp.debe_ser('Beto rechazó y sigue con su rol (validador)',
  (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000b' and rol = 'validador'), 1);
select pg_temp.debe_ser('la invitación de Beto queda rechazada',
  (select count(*) from public.invitaciones_admin where email = 'beto@ejemplo.com' and estado = 'rechazada'), 1);

-- Revocada: no se acepta.
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.invitar_admin('beto@ejemplo.com');
select public.revocar_invitacion_admin((select id from public.listar_invitaciones_admin() where email = 'beto@ejemplo.com' and estado = 'pendiente'));
select pg_temp.debe_fallar('revocar dos veces', $$select public.revocar_invitacion_admin((select id from public.listar_invitaciones_admin() where email = 'beto@ejemplo.com' and estado = 'revocada'))$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('revocada no se ve', (select count(*) from public.mi_invitacion_admin()), 0);
select pg_temp.debe_fallar('revocada no se acepta', $$select public.responder_invitacion_admin((select id from public.invitaciones_admin where email = 'beto@ejemplo.com' and estado = 'revocada' limit 1), true)$$);
reset role;

-- Ana acepta: queda admin y se avisa a quien invitó.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.responder_invitacion_admin((select id from inv_ana), true);
select pg_temp.debe_fallar('aceptar dos veces', $$select public.responder_invitacion_admin((select id from inv_ana), true)$$);
select pg_temp.debe_ser('ya admin, no ve invitaciones propias', (select count(*) from public.mi_invitacion_admin()), 0);
reset role;
select pg_temp.debe_ser('Ana quedó admin', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000a' and rol = 'admin'), 1);
select pg_temp.debe_ser('la invitación de Ana queda aceptada', (select count(*) from public.invitaciones_admin where email = 'ana@ejemplo.com' and estado = 'aceptada' and respondida_por = '00000000-0000-0000-0000-00000000000a'), 1);
select pg_temp.debe_ser('a quien invitó le llega el aviso',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-0000000000ad' and ruta = '/admin/admins'), 1);
-- Ana, ahora admin, no puede quitarse el rol a sí misma; quitarle el rol a otro solo con cambiar_rol.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('no se cambia el rol propio', $$select public.cambiar_rol(auth.uid(), 'estudiante')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('un estudiante no le quita el rol a un admin', $$select public.cambiar_rol('00000000-0000-0000-0000-00000000000a', 'estudiante')$$);
select pg_temp.debe_ser('un estudiante no le quita el rol a un admin directo', pg_temp.filas($$update public.perfiles set rol = 'estudiante' where id = '00000000-0000-0000-0000-00000000000a'$$), 0);
reset role;
select pg_temp.debe_ser('Ana sigue admin', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000a' and rol = 'admin'), 1);

-- Solo un admin original (correo confirmado en admins_por_correo) le quita el rol a otro admin.
insert into public.admins_por_correo (email) values ('admin@ejemplo.com') on conflict do nothing;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana (invitada) no es admin original', (select count(*) from (select 1 where public.es_admin_original()) x), 0);
select pg_temp.debe_ser('Ana ve qué admins son originales', (select count(*) from public.listar_admins_originales() where id = '00000000-0000-0000-0000-0000000000ad'), 1);
select pg_temp.debe_fallar('una admin invitada no le quita el rol a otro admin', $$select public.cambiar_rol('00000000-0000-0000-0000-0000000000ad', 'estudiante')$$);
select pg_temp.debe_fallar('una admin invitada no pasa a validador a otro admin', $$select public.cambiar_rol('00000000-0000-0000-0000-0000000000ad', 'validador')$$);
select pg_temp.debe_fallar('una admin invitada no le quita el rol a otro admin directo', $$update public.perfiles set rol = 'estudiante' where id = '00000000-0000-0000-0000-0000000000ad'$$);
select public.cambiar_rol('00000000-0000-0000-0000-00000000000b', 'validador');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('un validador no ve los admins originales', $$select * from public.listar_admins_originales()$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el admin de la lista es original', (select count(*) from (select 1 where public.es_admin_original()) x), 1);
select public.cambiar_rol('00000000-0000-0000-0000-00000000000a', 'estudiante');
reset role;
select pg_temp.debe_ser('el admin original le quitó el rol a Ana', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000a' and rol = 'estudiante'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.cambiar_rol('00000000-0000-0000-0000-00000000000a', 'admin');
reset role;
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000000ad';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('sin el correo confirmado no es original', (select count(*) from (select 1 where public.es_admin_original()) x), 0);
select pg_temp.debe_fallar('sin el correo confirmado no le quita el rol a otro admin', $$select public.cambiar_rol('00000000-0000-0000-0000-00000000000a', 'estudiante')$$);
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000ad';
-- La invitada sí puede subir a otro a admin; bajarlo después le toca al original.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.cambiar_rol('00000000-0000-0000-0000-00000000000b', 'admin');
select pg_temp.debe_fallar('la invitada no baja a validador a otro admin directo', $$update public.perfiles set rol = 'validador' where id = '00000000-0000-0000-0000-00000000000b'$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el original baja a otro admin directo', pg_temp.filas($$update public.perfiles set rol = 'validador' where id = '00000000-0000-0000-0000-00000000000b'$$), 1);
reset role;
select pg_temp.debe_ser('Beto volvió a validador', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000b' and rol = 'validador'), 1);
-- El correo de la cuenta con mayúsculas igual cuenta como original.
update auth.users set email = 'Admin@Ejemplo.com' where id = '00000000-0000-0000-0000-0000000000ad';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('con mayúsculas en el correo sigue siendo original', (select count(*) from (select 1 where public.es_admin_original()) x), 1);
reset role;
update auth.users set email = 'admin@ejemplo.com' where id = '00000000-0000-0000-0000-0000000000ad';
-- Un correo de la lista cuya cuenta no es admin no es original.
insert into public.admins_por_correo (email) values ('beto@ejemplo.com') on conflict do nothing;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('en la lista pero sin rol admin no es original', (select count(*) from (select 1 where public.es_admin_original()) x), 0);
reset role;
delete from public.admins_por_correo where email in ('admin@ejemplo.com', 'beto@ejemplo.com');
select pg_temp.debe_ser('Ana sigue admin al final', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-00000000000a' and rol = 'admin'), 1);

-- Hasta 10 invitaciones por día por admin.
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
-- (la de Beto pasó a nombre del otro admin al reenviarla)
select public.invitar_admin('persona' || g || '@ejemplo.com') from generate_series(1, 10) g;
select pg_temp.debe_fallar('más de 10 invitaciones por día', $$select public.invitar_admin('once@ejemplo.com')$$);
reset role;
update public.invitaciones_admin set ultimo_envio = now() - interval '1 hour' where email = 'persona1@ejemplo.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
select pg_temp.debe_fallar('los reenvíos también cuentan para el tope diario',
  $$select public.reenviar_invitacion_admin((select id from public.invitaciones_admin where email = 'persona1@ejemplo.com'))$$);
reset role;

-- Correo por SMTP: la base solo avisa a la función (id + secreto); la función
-- toma el correo armado con la clave de servicio y anota cómo salió.
delete from public.invitaciones_admin;
create schema if not exists vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
insert into vault.decrypted_secrets values
  ('url_funcion_correo', 'https://prueba.supabase.co/functions/v1/correo-invitacion-admin'),
  ('secreto_funcion_correo', 'secreto-de-prueba-largo');
update public.perfiles set nombre = '<b>Admin</b>' where id = '00000000-0000-0000-0000-0000000000ad';
delete from net.pedidos;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.invitar_admin('nueva@ejemplo.com');
select pg_temp.debe_ser('la lista muestra el correo mandándose', (select count(*) from public.listar_invitaciones_admin() where email = 'nueva@ejemplo.com' and correo_estado = 'pendiente'), 1);
reset role;
create temp table inv_nueva as select id from public.invitaciones_admin where email = 'nueva@ejemplo.com';
grant select on inv_nueva to anon, authenticated, service_role;
select pg_temp.debe_ser('la base avisa a la función con el secreto',
  (select count(*) from net.pedidos p, inv_nueva i
    where p.url = 'https://prueba.supabase.co/functions/v1/correo-invitacion-admin'
      and p.headers ->> 'x-ceq-secreto' = 'secreto-de-prueba-largo'
      and p.body = jsonb_build_object('id', i.id)), 1);
select pg_temp.debe_ser('el aviso no lleva el correo ni el texto', (select count(*) from net.pedidos where body ? 'email' or body ? 'html' or body::text like '%nueva@%'), 0);
select pg_temp.debe_ser('la invitación guarda el pedido', (select count(*) from public.invitaciones_admin where email = 'nueva@ejemplo.com' and correo_pedido is not null), 1);

-- Solo la clave de servicio toma y marca el correo.
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no toma el correo', $$select * from public.tomar_correo_invitacion_admin((select id from inv_nueva))$$);
select pg_temp.debe_fallar('anon no marca el correo', $$select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'enviado')$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('un estudiante no toma el correo', $$select * from public.tomar_correo_invitacion_admin((select id from inv_nueva))$$);
select pg_temp.debe_fallar('un estudiante no marca el correo', $$select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'enviado')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('un admin no toma el correo', $$select * from public.tomar_correo_invitacion_admin((select id from inv_nueva))$$);
select pg_temp.debe_fallar('un admin no marca el correo', $$select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'enviado')$$);
reset role;
set role service_role;
create temp table correo_tomado as select * from public.tomar_correo_invitacion_admin((select id from inv_nueva));
select pg_temp.debe_ser('la función toma el correo una vez', (select count(*) from correo_tomado where destinatario = 'nueva@ejemplo.com'), 1);
select pg_temp.debe_ser('el correo trae el link', (select count(*) from correo_tomado where html like '%abrir.html?ruta=invitacion-admin%' and texto like '%abrir.html?ruta=invitacion-admin%'), 1);
select pg_temp.debe_ser('el nombre de quien invita va escapado', (select count(*) from correo_tomado where html like '%&lt;b&gt;Admin&lt;/b&gt;%' and html not like '%<b>Admin%'), 1);
select pg_temp.debe_ser('tomarlo de nuevo no devuelve nada', (select count(*) from public.tomar_correo_invitacion_admin((select id from inv_nueva))), 0);
select pg_temp.debe_ser('un id que no existe no devuelve nada', (select count(*) from public.tomar_correo_invitacion_admin(gen_random_uuid())), 0);
select pg_temp.debe_fallar('estado de correo inválido', $$select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'aceptada')$$);
select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'enviado');
select public.marcar_correo_invitacion_admin((select id from inv_nueva), 'error');
reset role;
select pg_temp.debe_ser('queda enviado (marcar solo cambia uno que se está enviando)', (select count(*) from public.invitaciones_admin where email = 'nueva@ejemplo.com' and correo_estado = 'enviado'), 1);
-- Uno que quedó "enviando" se retoma a los 5 minutos; antes no.
update public.invitaciones_admin set correo_estado = 'enviando', correo_tomado_en = now() - interval '1 minute' where email = 'nueva@ejemplo.com';
set role service_role;
select pg_temp.debe_ser('enviando hace 1 minuto no se retoma', (select count(*) from public.tomar_correo_invitacion_admin((select id from inv_nueva))), 0);
reset role;
update public.invitaciones_admin set correo_tomado_en = now() - interval '6 minutes' where email = 'nueva@ejemplo.com';
set role service_role;
select pg_temp.debe_ser('enviando hace 6 minutos se retoma', (select count(*) from public.tomar_correo_invitacion_admin((select id from inv_nueva))), 1);
reset role;
-- Sin anotar nada a los 10 minutos, la lista lo muestra como error.
update public.invitaciones_admin set correo_estado = 'pendiente', ultimo_envio = now() - interval '11 minutes' where email = 'nueva@ejemplo.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('sin respuesta de la función, la lista muestra error', (select count(*) from public.listar_invitaciones_admin() where email = 'nueva@ejemplo.com' and correo_estado = 'error'), 1);
reset role;
-- Revocada o vencida: la función no la toma.
update public.invitaciones_admin set correo_estado = 'pendiente', estado = 'revocada' where email = 'nueva@ejemplo.com';
set role service_role;
select pg_temp.debe_ser('revocada no se toma', (select count(*) from public.tomar_correo_invitacion_admin((select id from inv_nueva))), 0);
reset role;
update public.invitaciones_admin set estado = 'pendiente', vence_en = now() - interval '1 minute' where email = 'nueva@ejemplo.com';
set role service_role;
select pg_temp.debe_ser('vencida no se toma', (select count(*) from public.tomar_correo_invitacion_admin((select id from inv_nueva))), 0);
reset role;
-- Sin la dirección https de la función, queda sin configurar.
update vault.decrypted_secrets set decrypted_secret = 'http://prueba' where name = 'url_funcion_correo';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.invitar_admin('otra@ejemplo.com');
reset role;
select pg_temp.debe_ser('sin dirección https queda sin configurar', (select count(*) from public.invitaciones_admin where email = 'otra@ejemplo.com' and correo_estado = 'sin_configurar'), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('ninguna cuenta llama directo al envío del correo', $$select public.enviar_correo_invitacion_admin((select id from inv_nueva))$$);
select pg_temp.debe_fallar('ninguna cuenta llama directo al aviso', $$select public.avisar_invitacion_admin(gen_random_uuid())$$);
reset role;
delete from net._http_response; delete from net.pedidos;
drop table correo_tomado; drop table inv_nueva;
drop schema vault cascade;
update public.perfiles set nombre = 'Admin' where id = '00000000-0000-0000-0000-0000000000ad';

update public.perfiles set rol = 'estudiante' where id = '00000000-0000-0000-0000-00000000000a';
delete from public.invitaciones_admin; delete from public.notificaciones;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a2';
drop table inv_ana;

-- Cola de recordatorios (auditoría 13/12, N-M1) ---------------------
-- Una cuenta con 300 fechas que vencen a la vez no deja sin aviso a otra.
reset role;
delete from public.notificaciones; delete from public.eventos;
insert into public.eventos (usuario_id, titulo, fecha, aviso_minutos)
  select '00000000-0000-0000-0000-00000000000b', 'Spam ' || g, now() + interval '1 day', 10080 from generate_series(1, 300) g;
insert into public.eventos (usuario_id, titulo, fecha, aviso_minutos)
  values ('00000000-0000-0000-0000-00000000000a', 'Parcial de Ana', now() + interval '30 minutes', 60);
select public.procesar_notificaciones();
select pg_temp.debe_ser('el cartero toma hasta 10 fechas por persona en cada pasada',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'), 10);
select pg_temp.debe_ser('el recordatorio de Ana sale en la primera pasada',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-00000000000a' and estado <> 'pendiente'), 1);
-- Con muchas pendientes de una sola cuenta, el envío va por turnos.
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, programada_para)
  select 'recordatorio', 'Viejo ' || g, 'x', '00000000-0000-0000-0000-00000000000b', now() - interval '1 hour' from generate_series(1, 120) g;
insert into public.eventos (usuario_id, titulo, fecha, aviso_minutos)
  values ('00000000-0000-0000-0000-00000000000a', 'Otro parcial de Ana', now() + interval '20 minutes', 60);
select public.procesar_notificaciones();
select pg_temp.debe_ser('con 120 pendientes de otra cuenta, el de Ana no espera',
  (select count(*) from public.notificaciones where titulo = 'Otro parcial de Ana' and estado <> 'pendiente'), 1);
-- Cambiar el aviso a un momento que ya pasó no vuelve a mandar el recordatorio.
update public.eventos set aviso_minutos = 120 where titulo = 'Parcial de Ana';
select pg_temp.debe_ser('cambiar el aviso a un momento pasado no lo reenvía',
  (select count(*) from public.eventos where titulo = 'Parcial de Ana' and notificado), 1);
update public.eventos set fecha = now() + interval '3 days' where titulo = 'Parcial de Ana';
select pg_temp.debe_ser('moverlo a otra fecha sí lo vuelve a programar',
  (select count(*) from public.eventos where titulo = 'Parcial de Ana' and not notificado), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no cambia cuándo se avisó su clase', $$update public.horario set avisado_el = current_date$$);
select pg_temp.debe_fallar('título de fecha gigante', $$insert into public.eventos (titulo, fecha) values (repeat('x', 5000), now() + interval '1 day')$$);
select pg_temp.debe_fallar('nombre gigante', $$update public.perfiles set nombre = repeat('x', 5000) where id = auth.uid()$$);
select pg_temp.debe_fallar('categoría de sugerencia gigante', $$insert into public.sugerencias (categoria, texto) values (repeat('x', 5000), 'Hola CEQ')$$);
-- Reportar una respuesta de Curie: entra como sugerencia propia con el id que arma la app, y reintentar no la repite.
insert into public.sugerencias (id, categoria, texto) values ('00000000-0000-0000-0000-00000000c001', 'Reporte de Curie', 'Motivo: Otro problema' || chr(10) || 'Respuesta de Curie: prueba');
-- La app toma el 23505 como "ya había llegado": tiene que ser ese error y no otro.
do $$ begin
  insert into public.sugerencias (id, categoria, texto) values ('00000000-0000-0000-0000-00000000c001', 'Reporte de Curie', 'Motivo: Otro problema');
  raise exception 'FALLÓ: el mismo reporte dos veces (se esperaba un error y no lo hubo)';
exception when unique_violation then null;
end $$;
select pg_temp.debe_ser('el reporte quedó una sola vez', (select count(*) from public.sugerencias where categoria = 'Reporte de Curie'), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve el reporte de Ana', (select count(*) from public.sugerencias where categoria = 'Reporte de Curie'), 0);
reset role;
delete from public.sugerencias where usuario_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.sugerencias (categoria, texto) select 'Otra', 'Sugerencia ' || g from generate_series(1, 10) g;
select pg_temp.debe_fallar('más de 10 sugerencias por día', $$insert into public.sugerencias (categoria, texto) values ('Otra', 'Una más')$$);
-- La app reconoce el tope por este texto (src/lib/sugerencias.ts).
do $$ begin
  insert into public.sugerencias (categoria, texto) values ('Reporte de Curie', 'Una más');
  raise exception 'FALLÓ: tope diario (se esperaba un error y no lo hubo)';
exception when raise_exception then
  if sqlerrm not like 'Ya mandaste muchas sugerencias hoy%' then raise; end if;
end $$;
reset role;
delete from public.sugerencias where usuario_id = '00000000-0000-0000-0000-00000000000a';
delete from public.notificaciones; delete from public.eventos;
select pg_temp.debe_ser('los topes de largo quedan validados sobre todas las filas',
  (select count(*) from pg_constraint where convalidated and conname in
    ('sugerencias_categoria_largo', 'eventos_titulo_largo', 'perfiles_nombre_largo', 'horario_titulo_largo', 'horario_aula_largo')), 5);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'largo@ejemplo.com', jsonb_build_object('full_name', repeat('n', 300)));
select pg_temp.debe_ser('una cuenta con nombre larguísimo igual se crea, con el nombre recortado',
  (select char_length(nombre) from public.perfiles where id = '00000000-0000-0000-0000-0000000000e1'), 120);
delete from public.perfiles where id = '00000000-0000-0000-0000-0000000000e1';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1';

-- Segunda auditoría (14/12): avisos y celulares ---------------------
reset role;
delete from public.notificaciones; delete from public.eventos; delete from public.envios_push; delete from net._http_response;
-- N2-B2: posponer una fecha que ya se avisó vuelve a avisar.
insert into public.eventos (id, usuario_id, titulo, fecha, aviso_minutos)
  values ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Parcial pospuesto', now() + interval '3 days', 10080);
select public.procesar_notificaciones();
select pg_temp.debe_ser('el aviso de 1 semana sale enseguida',
  (select count(*) from public.eventos where id = '70000000-0000-0000-0000-000000000001' and notificado), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.eventos set fecha = fecha + interval '2 days' where id = '70000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.debe_ser('posponerla la vuelve a programar aunque el momento del aviso ya pasó',
  (select count(*) from public.eventos where id = '70000000-0000-0000-0000-000000000001' and not notificado), 1);
select public.procesar_notificaciones();
select pg_temp.debe_ser('sale un aviso para la fecha nueva',
  (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-000000000001'), 2);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.eventos set titulo = 'Parcial pospuesto (aula 3)' where id = '70000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.debe_ser('cambiar solo el título no lo reenvía',
  (select count(*) from public.eventos where id = '70000000-0000-0000-0000-000000000001' and notificado), 1);
update public.eventos set fecha = now() - interval '1 hour' where id = '70000000-0000-0000-0000-000000000001';
select pg_temp.debe_ser('pasarla a una fecha que ya pasó no la reprograma',
  (select count(*) from public.eventos where id = '70000000-0000-0000-0000-000000000001' and notificado), 1);
delete from public.notificaciones; delete from public.eventos;

-- N2-M1: 60 cuentas con la cola llena no atrasan el aviso de otra.
insert into auth.users (id, email)
  select ('00000000-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid, 'spam' || g || '@ejemplo.com' from generate_series(1, 60) g;
insert into public.eventos (usuario_id, titulo, fecha, aviso_minutos)
  select ('00000000-0000-0000-0001-' || lpad(c::text, 12, '0'))::uuid, 'Spam ' || g, now() + interval '2 days', 10080
  from generate_series(1, 60) c, generate_series(1, 40) g;
select public.procesar_notificaciones(); select public.procesar_notificaciones(); select public.procesar_notificaciones();
select pg_temp.debe_ser('ninguna cuenta pasa de 10 pendientes en la cola',
  (select count(*) from (select usuario_id from public.notificaciones where estado = 'pendiente'
                         group by usuario_id having count(*) > 10) x), 0);
insert into public.eventos (usuario_id, titulo, fecha, aviso_minutos)
  values ('00000000-0000-0000-0000-00000000000a', 'Parcial de Ana', now() + interval '30 minutes', 60);
select public.procesar_notificaciones();
select pg_temp.debe_ser('el recordatorio de Ana sale en la primera pasada aunque haya 60 cuentas llenando la cola',
  (select count(*) from public.notificaciones where titulo = 'Parcial de Ana' and estado <> 'pendiente'), 1);
-- Tope diario: una cuenta no recibe más de 100 recordatorios de fechas por día.
delete from public.notificaciones; delete from public.eventos;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, evento_id, programada_para, estado, enviada_en)
  select 'recordatorio', 'Hoy ' || g, 'x', '00000000-0000-0000-0001-000000000001', null, now(), 'enviada', now() from generate_series(1, 5) g;
insert into public.eventos (id, usuario_id, titulo, fecha, aviso_minutos)
  select gen_random_uuid(), '00000000-0000-0000-0001-000000000001', 'Movida ' || g, now() + interval '1 day', 10080 from generate_series(1, 150) g;
do $$ begin for i in 1 .. 20 loop
  perform public.procesar_notificaciones();
  update public.notificaciones set estado = 'enviada', enviada_en = now() where estado = 'pendiente';
end loop; end $$;
select pg_temp.debe_ser('hasta 100 recordatorios de fechas por día por cuenta',
  (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0001-000000000001' and evento_id is not null), 100);
delete from public.notificaciones; delete from public.eventos;
delete from auth.users where email like 'spam%@ejemplo.com';

-- N2-B1: las personales ya enviadas se borran a los 2 días; las pendientes y las generales, no.
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, programada_para, estado, created_at) values
  ('recordatorio', 'Vieja enviada', 'x', '00000000-0000-0000-0000-00000000000a', now() - interval '3 days', 'enviada', now() - interval '3 days'),
  ('recordatorio', 'Reciente enviada', 'x', '00000000-0000-0000-0000-00000000000a', now() - interval '1 day', 'enviada', now() - interval '1 day'),
  ('mensaje', 'General vieja', 'x', null, now() - interval '3 days', 'enviada', now() - interval '3 days');
select public.procesar_notificaciones();
select pg_temp.debe_ser('se borra solo la personal enviada hace más de 2 días',
  (select count(*) from public.notificaciones where titulo in ('Reciente enviada', 'General vieja')), 2);
select pg_temp.debe_ser('la personal vieja ya no está',
  (select count(*) from public.notificaciones where titulo = 'Vieja enviada'), 0);
delete from public.notificaciones;

-- N2-M2: celulares solo por la función, con formato y con tope.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('Ana no carga un celular directo en la tabla',
  $$insert into public.dispositivos (token) values ('no-es-un-token')$$);
select pg_temp.debe_fallar('Ana no carga un token válido directo en la tabla',
  $$insert into public.dispositivos (token) values ('ExponentPushToken[directoEnTabla01]')$$);
select pg_temp.debe_fallar('Ana no cambia sus celulares directo en la tabla',
  $$update public.dispositivos set plataforma = repeat('x', 2000)$$);
select public.registrar_dispositivo('ExponentPushToken[celuAnaNumero' || lpad(g::text, 2, '0') || ']', 'android') from generate_series(1, 12) g;
select pg_temp.debe_ser('Ana tiene hasta 10 celulares', (select count(*) from public.dispositivos), 10);
select pg_temp.debe_ser('quedan los 10 más nuevos',
  (select count(*) from public.dispositivos where token = 'ExponentPushToken[celuAnaNumero12]'), 1);
select pg_temp.debe_ser('Ana borra un celular suyo (al cerrar sesión)',
  pg_temp.filas($$delete from public.dispositivos where token = 'ExponentPushToken[celuAnaNumero12]'$$), 1);
reset role;
select pg_temp.debe_fallar('la tabla no acepta tokens sin formato',
  $$insert into public.dispositivos (token, usuario_id) values ('basura', '00000000-0000-0000-0000-00000000000a')$$);
delete from public.dispositivos;
-- Expo rechaza un lote que mezcla celulares de dos apps: se borran los ajenos y se reenvía una vez,
-- aunque la otra app tenga más celulares en el lote: se queda siempre la del CEQ.
update public.perfiles set notif_avisos = true;
insert into public.dispositivos (token, usuario_id) values
  ('ExponentPushToken[ceqPropio000001]', '00000000-0000-0000-0000-00000000000a'),
  ('ExponentPushToken[ceqPropio000002]', '00000000-0000-0000-0000-0000000000ad'),
  ('ExponentPushToken[otraAppAjena0001]', '00000000-0000-0000-0000-00000000000b'),
  ('ExponentPushToken[otraAppAjena0002]', '00000000-0000-0000-0000-00000000000b'),
  ('ExponentPushToken[otraAppAjena0003]', '00000000-0000-0000-0000-00000000000b');
insert into public.notificaciones (id, tipo, titulo, cuerpo, programada_para)
  values ('71000000-0000-0000-0000-000000000001', 'mensaje', 'Aviso general', 'Hola', now());
select public.procesar_notificaciones();
insert into net._http_response (id, status_code, content)
  select request_id, 400, jsonb_build_object('errors', jsonb_build_array(jsonb_build_object(
    'code', 'PUSH_TOO_MANY_EXPERIENCE_IDS', 'message', 'mezcla',
    'details', jsonb_build_object(
      '@ceq-una/ceq-app', jsonb_build_array('ExponentPushToken[ceqPropio000001]', 'ExponentPushToken[ceqPropio000002]'),
      '@otro/app', jsonb_build_array('ExponentPushToken[otraAppAjena0001]', 'ExponentPushToken[otraAppAjena0002]', 'ExponentPushToken[otraAppAjena0003]')))))::text
  from public.envios_push where notificacion_id = '71000000-0000-0000-0000-000000000001';
select public.procesar_notificaciones();
select pg_temp.debe_ser('se borran los celulares de la otra app',
  (select count(*) from public.dispositivos where token like 'ExponentPushToken[otraAppAjena%'), 0);
select pg_temp.debe_ser('quedan los del CEQ',
  (select count(*) from public.dispositivos where token like 'ExponentPushToken[ceqPropio%'), 2);
select pg_temp.debe_ser('el lote se reenvía una vez solo con los del CEQ',
  (select count(*) from public.envios_push where reintento and tokens = array['ExponentPushToken[ceqPropio000001]', 'ExponentPushToken[ceqPropio000002]']), 1);
-- Si el reenvío también falla, queda en error (no se reintenta para siempre).
insert into net._http_response (id, status_code, content)
  select request_id, 400, '{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS","details":{}}]}' from public.envios_push where reintento;
select public.procesar_notificaciones();
select pg_temp.debe_ser('el reenvío fallido deja la notificación en error y no se reenvía otra vez',
  (select count(*) from public.notificaciones where id = '71000000-0000-0000-0000-000000000001' and estado = 'error')
  + (select count(*) from public.envios_push where reintento), 2);
-- Otro rechazo de Expo también queda en error en el panel.
insert into public.notificaciones (id, tipo, titulo, cuerpo, programada_para)
  values ('71000000-0000-0000-0000-000000000002', 'mensaje', 'Otro aviso', 'Hola', now());
select public.procesar_notificaciones();
insert into net._http_response (id, status_code, content)
  select request_id, 500, 'Internal Server Error' from public.envios_push where notificacion_id = '71000000-0000-0000-0000-000000000002';
select public.procesar_notificaciones();
select pg_temp.debe_ser('un 500 de Expo deja la notificación en error',
  (select count(*) from public.notificaciones where id = '71000000-0000-0000-0000-000000000002' and estado = 'error'), 1);
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from public.dispositivos;

-- N2-B4: topes de largo y de evaluaciones.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('cédula gigante', $$update public.perfiles set ci = repeat('1', 5000) where id = auth.uid()$$);
select pg_temp.debe_fallar('foto de perfil gigante', $$update public.perfiles set avatar_url = repeat('x', 5000) where id = auth.uid()$$);
select pg_temp.debe_fallar('evaluación con nombre gigante',
  $$insert into public.evaluaciones (materia_id, nombre, ponderacion) values ('30000000-0000-0000-0000-000000000002', repeat('x', 5000), 1)$$);
insert into public.evaluaciones (materia_id, nombre, ponderacion)
  select '30000000-0000-0000-0000-000000000002', 'Parcial ' || g, 1
  from generate_series(1, 40 - (select count(*) from public.evaluaciones where usuario_id = auth.uid() and materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria')) g;
select pg_temp.debe_fallar('más de 40 evaluaciones de teoría en una materia',
  $$insert into public.evaluaciones (materia_id, nombre, ponderacion) values ('30000000-0000-0000-0000-000000000002', 'Una más', 1)$$);
reset role;
delete from public.evaluaciones where nombre like 'Parcial %' and materia_id = '30000000-0000-0000-0000-000000000002'
  and usuario_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.debe_ser('los topes nuevos quedan validados sobre todas las filas',
  (select count(*) from pg_constraint where convalidated and conname in
    ('dispositivos_token_formato', 'dispositivos_plataforma_largo', 'perfiles_ci_largo', 'perfiles_avatar_largo',
     'evaluaciones_nombre_largo', 'materias_estudiante_periodo_largo', 'examenes_finales_periodo_largo')), 7);
-- Un respaldo de recursada grande (cada evaluación entera) se guarda sin tope.
insert into public.materias_estudiante (usuario_id, materia_id, estado, respaldo_recursada)
  values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000002', 'cursando',
          jsonb_build_object('evaluaciones', (select jsonb_agg(jsonb_build_object('nombre', 'Parcial ' || g, 'porcentaje', 70, 'detalle', repeat('x', 400))) from generate_series(1, 30) g)))
  on conflict (usuario_id, materia_id) do update set respaldo_recursada = excluded.respaldo_recursada;
select pg_temp.debe_ser('respaldo de 15 KB guardado',
  (select count(*) from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002' and octet_length(respaldo_recursada::text) > 12000), 1);
delete from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
-- Deshacer una recursada no lo frenan las reglas nuevas.
-- Caso 1: 35 de teoría y 5 de laboratorio, recursa, carga 3 de laboratorio y deshace.
delete from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
insert into public.evaluaciones (usuario_id, materia_id, nombre, componente, ponderacion, porcentaje)
  select '00000000-0000-0000-0000-00000000000b'::uuid, '30000000-0000-0000-0000-000000000002'::uuid, 'Teórico ' || g, 'teoria'::public.componente_eval, 1, 40 from generate_series(1, 35) g
  union all
  select '00000000-0000-0000-0000-00000000000b'::uuid, '30000000-0000-0000-0000-000000000002'::uuid, 'Lab ' || g, 'laboratorio'::public.componente_eval, 1, 70 from generate_series(1, 5) g;
insert into public.materias_estudiante (usuario_id, materia_id, estado, promedio_firma, periodo)
  values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000002', 'firmada', 55, '2026-1');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.recursar_materia('30000000-0000-0000-0000-000000000002');
insert into public.evaluaciones (materia_id, nombre, componente, ponderacion, porcentaje)
  select '30000000-0000-0000-0000-000000000002', 'Lab nuevo ' || g, 'laboratorio', 1, 80 from generate_series(1, 3) g;
select public.deshacer_recursada('30000000-0000-0000-0000-000000000002');
reset role;
select pg_temp.debe_ser('deshacer devuelve las 35 de teoría',
  (select count(*) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria'), 35);
select pg_temp.debe_ser('y la materia vuelve a firmada',
  (select count(*) from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002' and estado = 'firmada' and respaldo_recursada is null), 1);
-- Caso 2: respaldo viejo con más de 40 de teoría y un nombre de 200 caracteres.
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.recursar_materia('30000000-0000-0000-0000-000000000002');
reset role;
update public.materias_estudiante
   set respaldo_recursada = jsonb_set(respaldo_recursada, '{evaluaciones}',
         (select jsonb_agg(case when n = 1 then x || jsonb_build_object('nombre', repeat('n', 200)) else x end)
          from jsonb_array_elements(respaldo_recursada->'evaluaciones') with ordinality as t(x, n))
         || (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'usuario_id', '00000000-0000-0000-0000-00000000000b',
                'materia_id', '30000000-0000-0000-0000-000000000002', 'nombre', 'Viejo ' || g, 'componente', 'teoria',
                'ponderacion', 1, 'porcentaje', 50, 'rendida', true, 'falto', false, 'orden', 0, 'created_at', now()))
             from generate_series(1, 10) g))
 where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.deshacer_recursada('30000000-0000-0000-0000-000000000002');
reset role;
select pg_temp.debe_ser('deshacer devuelve las 45 de teoría de un respaldo viejo',
  (select count(*) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria'), 45);
select pg_temp.debe_ser('con el nombre largo recortado a 120',
  (select max(char_length(nombre)) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002'), 120);
-- El respaldo lo puede escribir el estudiante: deshacer no sirve para saltear el tope (hasta 200).
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
delete from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002';
update public.materias_estudiante
   set estado = 'cursando',
       respaldo_recursada = jsonb_build_object('estado', 'firmada', 'promedio_firma', 55, 'evaluaciones',
         (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'usuario_id', auth.uid(),
                'materia_id', '30000000-0000-0000-0000-000000000002', 'nombre', 'Truchada ' || g, 'componente', 'teoria',
                'ponderacion', 1, 'porcentaje', 100, 'rendida', true, 'falto', false, 'orden', 0, 'created_at', now()))
          from generate_series(1, 500) g))
 where materia_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.debe_fallar('deshacer con un respaldo cambiado a 500 evaluaciones',
  $$select public.deshacer_recursada('30000000-0000-0000-0000-000000000002')$$);
reset role;
select pg_temp.debe_ser('no se insertó ninguna',
  (select count(*) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b'
     and materia_id = '30000000-0000-0000-0000-000000000002'), 0);
-- Se vuelve a dejar como estaba (45 de teoría) para la prueba que sigue.
insert into public.evaluaciones (usuario_id, materia_id, nombre, componente, ponderacion)
  select '00000000-0000-0000-0000-00000000000b'::uuid, '30000000-0000-0000-0000-000000000002'::uuid, 'Otra ' || g, 'teoria'::public.componente_eval, 1 from generate_series(1, 45) g;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('fuera de deshacer, el tope de 40 por componente sigue',
  $$insert into public.evaluaciones (materia_id, nombre, componente, ponderacion) values ('30000000-0000-0000-0000-000000000002', 'Una más', 'teoria', 1)$$);
-- Con las 45 de teoría, editar una que ya existe (guardar_parcial: insert … on conflict do update) funciona.
select public.guardar_parcial('30000000-0000-0000-0000-000000000002',
  (select id from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria' order by nombre limit 1),
  '{"nombre": "Primer parcial (corregido)", "componente": "teoria", "porcentaje": 77, "rendida": true}'::jsonb, null);
select pg_temp.debe_ser('guardar_parcial edita una evaluación existente con 45 en el componente',
  (select count(*) from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and nombre = 'Primer parcial (corregido)' and porcentaje = 77), 1);
select pg_temp.debe_ser('editar sin cambiar de componente no lo frena',
  pg_temp.filas($$update public.evaluaciones set porcentaje = 60 where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria'$$), 45);
-- Cambiar de componente por PATCH cuenta para el tope del componente nuevo.
select pg_temp.debe_ser('pasar 40 de teoría a laboratorio entra justo',
  pg_temp.filas($$update public.evaluaciones set componente = 'laboratorio' where id in (
     select id from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria' order by nombre limit 40)$$), 40);
select pg_temp.debe_fallar('pasar una más a laboratorio supera el tope de 40',
  $$update public.evaluaciones set componente = 'laboratorio' where id = (
     select id from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000002' and componente = 'teoria' limit 1)$$);
reset role;
delete from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
delete from public.examenes_finales where usuario_id = '00000000-0000-0000-0000-00000000000b' and materia_id = '30000000-0000-0000-0000-000000000002';
-- N2-I2
select pg_temp.debe_ser('anon no tiene permisos en textos_app ni reglamento_ajustes',
  (select count(*) from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public' and table_name in ('textos_app', 'reglamento_ajustes')), 0);

-- M21 (auditoría externa 16/12): revisión de materias compartida entre admins -------
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.revision_materias (materia_id) values ('30000000-0000-0000-0000-000000000001');
select pg_temp.debe_ser('el admin marca una materia y queda a su nombre',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001' and revisada_por = '00000000-0000-0000-0000-0000000000ad'), 1);
select pg_temp.debe_ser('marcarla de nuevo no duplica ni falla',
  pg_temp.filas($$insert into public.revision_materias (materia_id) values ('30000000-0000-0000-0000-000000000001') on conflict (materia_id) do nothing$$), 0);
select pg_temp.debe_fallar('el admin no puede poner a otro como autor',
  $$insert into public.revision_materias (materia_id, revisada_por) values ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a')$$);
select pg_temp.debe_fallar('el admin no puede inventar la fecha',
  $$insert into public.revision_materias (materia_id, revisada_en) values ('30000000-0000-0000-0000-000000000002', now() - interval '1 year')$$);
select pg_temp.debe_fallar('nadie edita una marca (se marca o se desmarca)',
  $$update public.revision_materias set revisada_en = now() where materia_id = '30000000-0000-0000-0000-000000000001'$$);
-- Validada por la Secretaría (20261221010000): solo validada_en, y quién/cuándo los pone la base.
select pg_temp.debe_ser('el admin la marca validada por la Secretaría',
  pg_temp.filas($$update public.revision_materias set validada_en = '2000-01-01' where materia_id = '30000000-0000-0000-0000-000000000001'$$), 1);
select pg_temp.debe_ser('la validación queda a su nombre y con la fecha de la base',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001'
     and validada_por = '00000000-0000-0000-0000-0000000000ad' and validada_en > now() - interval '1 minute'), 1);
select pg_temp.debe_fallar('no se puede poner a otro como quien validó',
  $$update public.revision_materias set validada_por = '00000000-0000-0000-0000-00000000000a' where materia_id = '30000000-0000-0000-0000-000000000001'$$);
select pg_temp.debe_ser('validarla de nuevo afecta la fila',
  pg_temp.filas($$update public.revision_materias set validada_en = '2000-01-01' where materia_id = '30000000-0000-0000-0000-000000000001'$$), 1);
select pg_temp.debe_ser('pero no le pone la fecha que manda la app',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001' and validada_en > now() - interval '1 minute'), 1);
select pg_temp.debe_ser('una confirmada no se desmarca (por ejemplo, desde un APK viejo)',
  pg_temp.filas($$delete from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001'$$), 0);
select pg_temp.debe_ser('y sigue estando',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001' and validada_en is not null), 1);
select pg_temp.debe_ser('el admin le quita la validación',
  pg_temp.filas($$update public.revision_materias set validada_en = null where materia_id = '30000000-0000-0000-0000-000000000001'$$), 1);
select pg_temp.debe_ser('sin validación tampoco queda quién',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001' and validada_por is null and validada_en is null), 1);
reset role;
select pg_temp.debe_ser('la app no puede ejecutar la función del trigger',
  (select count(*) from (values ('anon'), ('authenticated')) r(rol) where has_function_privilege(r.rol, 'public.revision_materias_validacion()', 'execute')), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('un estudiante no ve las marcas', (select count(*) from public.revision_materias), 0);
select pg_temp.debe_fallar('un estudiante no marca',
  $$insert into public.revision_materias (materia_id) values ('30000000-0000-0000-0000-000000000002')$$);
select pg_temp.debe_ser('un estudiante no desmarca',
  pg_temp.filas($$delete from public.revision_materias$$), 0);
select pg_temp.debe_ser('un estudiante no valida',
  pg_temp.filas($$update public.revision_materias set validada_en = now()$$), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee las marcas', $$select * from public.revision_materias$$);
-- Borrar la cuenta de quien revisó o validó no falla: la marca queda sin nombre.
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'revisora@ejemplo.com', '{"full_name":"Revisora"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'validadora@ejemplo.com', '{"full_name":"Validadora"}');
insert into public.revision_materias (materia_id, revisada_por) values ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000e1');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
update public.revision_materias set validada_en = now() where materia_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.debe_ser('la validación queda a nombre de quien la anotó',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000002' and validada_por = '00000000-0000-0000-0000-0000000000e2'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000e1');
select public.eliminar_mi_cuenta();
select pg_temp.como('00000000-0000-0000-0000-0000000000e2');
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('se borran las dos cuentas', (select count(*) from auth.users where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2')), 0);
select pg_temp.debe_ser('la marca sigue, sin quién revisó ni quién validó, y sigue validada',
  (select count(*) from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000002'
     and revisada_por is null and validada_por is null and validada_en is not null), 1);
delete from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el admin desmarca',
  pg_temp.filas($$delete from public.revision_materias where materia_id = '30000000-0000-0000-0000-000000000001'$$), 1);
reset role;

-- A8: de dónde sale cada asistencia -----------------------------------
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-0000000000a8', '20000000-0000-0000-0000-000000000001', 'Materia A8', 1);
create or replace function pg_temp.origen_ana() returns text language sql as $$
  select origen from public.asistencias where materia_id = '30000000-0000-0000-0000-0000000000a8' and componente = 'teoria'
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas, clases_totales)
  values ('30000000-0000-0000-0000-0000000000a8', 'teoria', 2, 2, 0);
select pg_temp.debe_ser('A8: 2 de 2 sin origen queda como supuesta', (select count(*) from public.asistencias where origen = 'supuesta' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
update public.asistencias set clases_dictadas = 1, clases_asistidas = 1 where materia_id = '30000000-0000-0000-0000-0000000000a8';
select pg_temp.debe_ser('A8: la casilla sin origen queda como cumplida', (select count(*) from public.asistencias where origen = 'cumplida' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
update public.asistencias set clases_dictadas = 20, clases_asistidas = 15, clases_totales = 30 where materia_id = '30000000-0000-0000-0000-0000000000a8';
select pg_temp.debe_ser('A8: contada a mano', (select count(*) from public.asistencias where origen = 'contada' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
update public.asistencias set clases_dictadas = 1000, clases_asistidas = 855, clases_totales = 0, origen = 'porcentaje' where materia_id = '30000000-0000-0000-0000-0000000000a8';
select pg_temp.debe_ser('A8: el origen que manda la app se respeta', (select count(*) from public.asistencias where origen = 'porcentaje' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
update public.asistencias set clases_dictadas = 0, clases_asistidas = 0, clases_totales = null where materia_id = '30000000-0000-0000-0000-0000000000a8';
select pg_temp.debe_ser('A8: vacía queda sin origen', (select count(*) from public.asistencias where origen is null and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
select pg_temp.debe_fallar('A8: un origen inventado no se acepta',
  $$update public.asistencias set origen = 'trucha', clases_dictadas = 3, clases_asistidas = 3 where materia_id = '30000000-0000-0000-0000-0000000000a8'$$);
-- Sin origen (APK viejo): 1000 de x con total 0 es un porcentaje escrito.
delete from public.asistencias where materia_id = '30000000-0000-0000-0000-0000000000a8';
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas, clases_totales)
  values ('30000000-0000-0000-0000-0000000000a8', 'teoria', 1000, 855, 0);
select pg_temp.debe_ser('A8: 1000 de x sin origen queda como porcentaje', (select count(*) from public.asistencias where origen = 'porcentaje' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
-- Un INSERT con origen explícito se respeta aunque los números parezcan otro.
delete from public.asistencias where materia_id = '30000000-0000-0000-0000-0000000000a8';
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas, clases_totales, origen)
  values ('30000000-0000-0000-0000-0000000000a8', 'teoria', 2, 2, 0, 'contada');
select pg_temp.debe_ser('A8: INSERT con origen explícito', (select count(*) from public.asistencias where origen = 'contada' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
-- La app nueva (guardar_asistencia, camino ON CONFLICT): la columna manda.
select public.guardar_asistencia('30000000-0000-0000-0000-0000000000a8', 'teoria', 20, 15, 30, 'contada');
select public.guardar_asistencia('30000000-0000-0000-0000-0000000000a8', 'teoria', 2, 2, 0, 'contada');
select pg_temp.debe_ser('A8: con guardar_asistencia, contada sigue contada aunque sea 2 de 2', (select count(*) from public.asistencias where origen = 'contada' and clases_dictadas = 2 and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
-- La casilla marcada conserva las clases contadas: manda el origen, no los valores.
select public.guardar_asistencia('30000000-0000-0000-0000-0000000000a8', 'teoria', 20, 17, 32, 'cumplida');
select pg_temp.debe_ser('la casilla no borra las clases contadas', (select count(*) from public.asistencias where origen = 'cumplida' and clases_dictadas = 20 and clases_asistidas = 17 and clases_totales = 32 and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
select public.guardar_asistencia('30000000-0000-0000-0000-0000000000a8', 'teoria', 2, 2, 0, 'supuesta');
select pg_temp.debe_ser('A8: con guardar_asistencia, el origen nuevo se guarda', (select count(*) from public.asistencias where origen = 'supuesta' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
select pg_temp.debe_ser('A8: guardar_asistencia no deja la marca prendida', (select count(*) from (select current_setting('ceq.origen_explicito', true) v) x where coalesce(v, '') = 'si'), 0);
-- Un APK viejo con upsert (ON CONFLICT sin origen) que pasa a la casilla: se recalcula.
insert into public.asistencias (materia_id, componente, clases_dictadas, clases_asistidas, clases_totales)
  values ('30000000-0000-0000-0000-0000000000a8', 'teoria', 1, 1, 0)
  on conflict (usuario_id, materia_id, componente) do update
  set clases_dictadas = excluded.clases_dictadas, clases_asistidas = excluded.clases_asistidas, clases_totales = excluded.clases_totales;
select pg_temp.debe_ser('A8: upsert viejo sin origen recalcula', (select count(*) from public.asistencias where origen = 'cumplida' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
select pg_temp.debe_fallar('A8: guardar_asistencia con un origen inventado no se acepta',
  $$select public.guardar_asistencia('30000000-0000-0000-0000-0000000000a8', 'teoria', 3, 3, null, 'trucha')$$);
select pg_temp.debe_ser('A8: Ana no guarda la asistencia de Beto (sigue la RLS)',
  (select count(*) from public.asistencias where materia_id = '30000000-0000-0000-0000-0000000000a8' and usuario_id <> '00000000-0000-0000-0000-00000000000a'), 0);
reset role;
select pg_temp.debe_ser('A8: la app no puede llamar al trigger',
  (select case when has_function_privilege('authenticated', 'public.asistencias_origen()', 'execute') then 1 else 0 end), 0);
select pg_temp.debe_ser('A8: la app no puede rellenar orígenes',
  (select case when has_function_privilege('authenticated', 'public.completar_origen_asistencias()', 'execute') then 1 else 0 end), 0);
select pg_temp.debe_ser('A8: anon no guarda asistencias',
  (select case when has_function_privilege('anon', 'public.guardar_asistencia(uuid, public.componente_eval, integer, integer, integer, text)', 'execute') then 1 else 0 end), 0);
select pg_temp.debe_ser('A8: anon no usa la regla de valores',
  (select case when has_function_privilege('anon', 'public.origen_por_valores(integer, integer, integer)', 'execute') then 1 else 0 end), 0);
-- Rellenado: filas sin origen (de antes de la migración) quedan con su origen.
alter table public.asistencias disable trigger asistencias_origen;
update public.asistencias set clases_dictadas = 2, clases_asistidas = 2, clases_totales = 0, origen = null where materia_id = '30000000-0000-0000-0000-0000000000a8';
alter table public.asistencias enable trigger asistencias_origen;
select pg_temp.debe_ser('A8: el rellenado completa las filas viejas', public.completar_origen_asistencias(), 1);
select pg_temp.debe_ser('A8: y quedan como supuesta', (select count(*) from public.asistencias where origen = 'supuesta' and materia_id = '30000000-0000-0000-0000-0000000000a8'), 1);
delete from public.asistencias where materia_id = '30000000-0000-0000-0000-0000000000a8';
delete from public.materias where id = '30000000-0000-0000-0000-0000000000a8';

-- Historial de cambios del panel -----------------------------------
reset role;
delete from public.cambios_admin;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.textos_app (clave, valor) values ('ajustes', '{"apagadas":["asistente"]}'::jsonb);
update public.textos_app set valor = '{"apagadas":[]}'::jsonb where clave = 'ajustes';
select pg_temp.debe_ser('el admin ve el historial de sus cambios', (select count(*) from public.cambios_admin where clave = 'ajustes'), 2);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('un estudiante no escribe textos_app', $$insert into public.textos_app (clave, valor) values ('ajustes', '{}'::jsonb)$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el historial guarda el valor de antes', (select count(*) from public.cambios_admin where clave = 'ajustes' and antes = '{"apagadas":["asistente"]}'::jsonb), 1);
select pg_temp.debe_ser('el cambio queda con su autor y sin guardar el nombre', (select count(*) from public.cambios_admin where clave = 'ajustes' and usuario_id = '00000000-0000-0000-0000-0000000000ad'), 2);
update public.textos_app set valor = '{"apagadas":[]}'::jsonb where clave = 'ajustes';
select pg_temp.debe_ser('un update sin cambios no registra nada', (select count(*) from public.cambios_admin where clave = 'ajustes'), 2);
update public.reglamento_ajustes set final_minimo = 55;
select pg_temp.debe_ser('el reglamento registra qué cambió', (select count(*) from public.cambios_admin where clave = 'reglamento' and (antes->>'final_minimo')::numeric = 60 and (despues->>'final_minimo')::numeric = 55), 1);
delete from public.textos_app where clave = 'ajustes';
select pg_temp.debe_ser('borrar también queda registrado', (select count(*) from public.cambios_admin where clave = 'ajustes' and despues is null), 1);
insert into public.textos_app (clave, valor) values ('ajustes', '{}'::jsonb);
select pg_temp.debe_fallar('el admin no modifica el historial', $$update public.cambios_admin set clave = 'x'$$);
select pg_temp.debe_fallar('el admin no escribe el historial a mano', $$insert into public.cambios_admin (tabla, clave) values ('textos_app', 'x')$$);
select pg_temp.debe_fallar('el admin no borra el historial', $$delete from public.cambios_admin where id > 0$$);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('un estudiante no ve el historial', (select count(*) from public.cambios_admin), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee el historial', $$select 1 from public.cambios_admin$$);
reset role;
delete from public.textos_app where clave = 'ajustes';
update public.reglamento_ajustes set final_minimo = 60;
update public.reglamento_ajustes set nota_2_desde = 50, nota_3_desde = 55, nota_4_desde = 60, nota_5_desde = 65;
update public.reglamento_ajustes set nota_5_desde = 70;
select pg_temp.debe_ser('deshacer un solo número con una escala no original funciona (update, no upsert)', pg_temp.filas($q$update public.reglamento_ajustes set nota_5_desde = 65 where id$q$), 1);
update public.reglamento_ajustes set nota_2_desde = 60, nota_3_desde = 71, nota_4_desde = 81, nota_5_desde = 91;
delete from public.cambios_admin;
-- Avisos con formato -------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
insert into public.avisos (id, titulo, cuerpo, contenido) values ('60000000-0000-0000-0000-0000000000f1', 'Con formato', 'Hola', '{"v":1,"bloques":[{"t":"texto","texto":"Hola"}]}');
select pg_temp.debe_ser('admin guarda un aviso con formato', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000000f1' and contenido is not null), 1);
select pg_temp.debe_fallar('contenido que no es un objeto', $$update public.avisos set contenido = '[1]' where id = '60000000-0000-0000-0000-0000000000f1'$$);
select pg_temp.debe_fallar('contenido enorme', $$update public.avisos set contenido = jsonb_build_object('x', repeat('a', 70000)) where id = '60000000-0000-0000-0000-0000000000f1'$$);
update public.avisos set cuerpo = 'Texto corregido desde un APK viejo' where id = '60000000-0000-0000-0000-0000000000f1';
select pg_temp.debe_ser('editar solo el texto descarta el formato viejo', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000000f1' and contenido is null), 1);
update public.avisos set cuerpo = 'Otra vez', contenido = '{"v":1,"bloques":[{"t":"texto","texto":"Otra vez"}]}' where id = '60000000-0000-0000-0000-0000000000f1';
select pg_temp.debe_ser('si el formato cambia a la par, se conserva', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000000f1' and contenido is not null), 1);
update public.avisos set cuerpo = 'Solo cambió el título', contenido = jsonb_build_object('v', 1, 'guardado', now()::text, 'bloques', contenido->'bloques') where id = '60000000-0000-0000-0000-0000000000f1';
select pg_temp.debe_ser('el editor nuevo conserva el formato aunque cambie solo el cuerpo derivado', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000000f1' and contenido is not null), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no cambia el formato de un aviso', pg_temp.filas($q$update public.avisos set contenido = null where id = '60000000-0000-0000-0000-0000000000f1'$q$), 0);
reset role;
delete from public.avisos where id = '60000000-0000-0000-0000-0000000000f1';

-- Fotos de avisos sin uso ----------------------------------------------
-- Se simula un almacenamiento mínimo (el stub no trae Storage) para probar qué fotos se consideran sin uso.
create schema if not exists storage;
create table storage.objects (bucket_id text, name text, created_at timestamptz default now());
insert into storage.objects (bucket_id, name) values
  ('avisos', '1700000000001-portada.jpg'),
  ('avisos', '1700000000002-contenido.jpg'),
  ('avisos', '1700000000003-suelta.jpg'),
  ('avisos', '1700000000004-programado.png'),
  ('avisos', '1700000000005-ventana.webp'),
  ('avisos', '1700000000006-texto.jpg'),
  ('avisos', 'subida a mano.jpg'),
  ('ventanas', '1700000000007-otra-cosa.jpg');
insert into public.avisos (id, titulo, cuerpo, imagen_url, publicado, publicar_en, contenido) values
  ('60000000-0000-0000-0000-0000000000f2', 'Oculto con fotos', 'x', 'https://p.supabase.co/storage/v1/object/public/avisos/1700000000001-portada.jpg?t=1', false, now(),
   '{"v":1,"bloques":[{"t":"imagen","url":"https://p.supabase.co/storage/v1/object/public/avisos/1700000000002-contenido.jpg"}]}'),
  ('60000000-0000-0000-0000-0000000000f3', 'Programado', 'x', 'https://p.supabase.co/storage/v1/object/public/avisos/1700000000004-programado.png', true, now() + interval '5 days', null),
  ('60000000-0000-0000-0000-0000000000f4', 'Con enlace', 'Mirá https://p.supabase.co/storage/v1/object/public/avisos/1700000000006-texto.jpg', null, true, now(), null);
insert into public.ventanas (titulo, imagen_url) values ('Con foto', 'https://p.supabase.co/storage/v1/object/public/avisos/1700000000005-ventana.webp');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('recién detectada: todavía no se borra nada', (select count(*) from public.fotos_aviso_sin_uso()), 0);
reset role;
select pg_temp.debe_ser('solo se anota la suelta (sin uso)', (select count(*) from public.fotos_aviso_sin_uso_desde), 1);
select pg_temp.debe_ser('es la foto suelta', (select count(*) from public.fotos_aviso_sin_uso_desde where nombre = '1700000000003-suelta.jpg'), 1);
-- Pasan 8 días sin uso: ahora sí se puede borrar. Una que vuelve a usarse deja de contar.
update public.fotos_aviso_sin_uso_desde set desde = now() - interval '6 days';
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('a los 6 días todavía no se devuelve', (select count(*) from public.fotos_aviso_sin_uso()), 0);
reset role;
update public.fotos_aviso_sin_uso_desde set desde = now() - interval '8 days';
insert into public.fotos_aviso_sin_uso_desde (nombre, desde) values ('1700000000002-contenido.jpg', now() - interval '30 days');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('a los 8 días la suelta se devuelve y la que volvió a usarse no', (select count(*) from public.fotos_aviso_sin_uso() n where n = '1700000000003-suelta.jpg'), 1);
select pg_temp.debe_ser('solo una', (select count(*) from public.fotos_aviso_sin_uso()), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('Beto no pide las fotos sin uso', 'select * from public.fotos_aviso_sin_uso()');
select pg_temp.debe_fallar('Beto no lee la tabla de control', 'select * from public.fotos_aviso_sin_uso_desde');
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no pide las fotos sin uso', 'select * from public.fotos_aviso_sin_uso()');
reset role;
delete from public.avisos where id in ('60000000-0000-0000-0000-0000000000f2', '60000000-0000-0000-0000-0000000000f3', '60000000-0000-0000-0000-0000000000f4');
delete from public.ventanas where titulo = 'Con foto';
delete from public.fotos_aviso_sin_uso_desde;
drop schema storage cascade;

-- Borrar el historial de notificaciones ---------------------------
reset role;
-- Más arriba se re-ejecutó la migración vieja de notificaciones (que vuelve a crear la política de borrado original).
\ir ../migrations/20261226010000_borrar_historial_notificaciones.sql
delete from public.notificaciones;
insert into public.avisos (id, titulo, cuerpo, publicado, notificar, publicar_en) values ('60000000-0000-0000-0000-0000000000b1', 'Aviso para historial', 'x', false, false, now());
insert into public.notificaciones (tipo, titulo, cuerpo, aviso_id, estado, enviada_en, destinatarios, programada_para) values ('aviso', 'Aviso enviado', 'x', '60000000-0000-0000-0000-0000000000b1', 'enviada', now(), 5, now());
insert into public.notificaciones (tipo, titulo, cuerpo, estado, enviada_en, destinatarios, programada_para) values ('mensaje', 'Mensaje enviado', 'x', 'enviada', now(), 5, now());
insert into public.notificaciones (tipo, titulo, cuerpo, estado, programada_para) values ('mensaje', 'Mensaje programado', 'x', 'pendiente', now() + interval '1 day');
insert into public.notificaciones (tipo, titulo, cuerpo, estado, usuario_id, programada_para) values ('recordatorio', 'Privado de Ana', 'x', 'enviada', '00000000-0000-0000-0000-00000000000a', now());
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_fallar('un estudiante no borra el historial', 'select public.borrar_historial_notificaciones()');
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no borra el historial', 'select public.borrar_historial_notificaciones()');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('borrar a mano no puede sacar la fila de un aviso', pg_temp.filas($q$delete from public.notificaciones where tipo = 'aviso'$q$), 0);
select pg_temp.debe_ser('borrar todo quita el aviso (oculto) y el mensaje enviados', public.borrar_historial_notificaciones(), 2);
select pg_temp.debe_ser('la fila del aviso se conserva oculta (no se reenvía al editarlo)', (select count(*) from public.notificaciones where tipo = 'aviso' and oculta), 1);
select pg_temp.debe_ser('el mensaje enviado se borró', (select count(*) from public.notificaciones where titulo = 'Mensaje enviado'), 0);
select pg_temp.debe_ser('lo programado no se toca', (select count(*) from public.notificaciones where titulo = 'Mensaje programado'), 1);
select pg_temp.debe_ser('una segunda vez no quita nada', public.borrar_historial_notificaciones(), 0);
reset role;
insert into public.avisos (id, titulo, cuerpo, publicado, notificar, publicar_en) values ('60000000-0000-0000-0000-0000000000b2', 'Aviso cancelado', 'x', true, true, now() + interval '1 day');
update public.avisos set publicado = false where id = '60000000-0000-0000-0000-0000000000b2';
select pg_temp.debe_ser('despublicar cancela la notificación del aviso', (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-0000000000b2' and estado = 'cancelada'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el admin borra la notificación cancelada de un aviso', public.borrar_historial_notificaciones(), 1);
reset role;
update public.avisos set publicado = true where id = '60000000-0000-0000-0000-0000000000b2';
select pg_temp.debe_ser('al republicar queda pendiente y visible', (select count(*) from public.notificaciones where aviso_id = '60000000-0000-0000-0000-0000000000b2' and estado = 'pendiente' and not oculta), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
reset role;
select pg_temp.debe_ser('el recordatorio privado de Ana no se tocó', (select count(*) from public.notificaciones where titulo = 'Privado de Ana'), 1);
delete from public.notificaciones;
delete from public.avisos where id in ('60000000-0000-0000-0000-0000000000b1', '60000000-0000-0000-0000-0000000000b2');

-- Recorrido editable: solo el admin original escribe 'recorrido_pasos' ----
reset role;
\ir ../migrations/20261227040000_recorrido_editable_admin_original.sql
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
insert into public.admins_por_correo (email) values ('admin@ejemplo.com') on conflict do nothing;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el admin original escribe el recorrido', pg_temp.filas($q$insert into public.textos_app (clave, valor) values ('recorrido_pasos', '{"pasos":[],"version":2}'::jsonb)$q$), 1);
select pg_temp.debe_ser('el admin original lo modifica', pg_temp.filas($q$update public.textos_app set valor = '{"pasos":[],"version":3}'::jsonb where clave = 'recorrido_pasos'$q$), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('otro admin lee el recorrido', (select count(*) from public.textos_app where clave = 'recorrido_pasos'), 1);
select pg_temp.debe_ser('un admin que no es original no modifica el recorrido', pg_temp.filas($q$update public.textos_app set valor = '{"pasos":[]}'::jsonb where clave = 'recorrido_pasos'$q$), 0);
select pg_temp.debe_ser('un admin que no es original no borra el recorrido', pg_temp.filas($q$delete from public.textos_app where clave = 'recorrido_pasos'$q$), 0);
select pg_temp.debe_fallar('un admin que no es original no crea otro recorrido', $$insert into public.textos_app (clave, valor) values ('recorrido_pasos', '{}'::jsonb) on conflict (clave) do update set valor = excluded.valor$$);
select pg_temp.debe_ser('el resto de textos sigue para cualquier admin', pg_temp.filas($q$insert into public.textos_app (clave, valor) values ('ajustes', '{}'::jsonb)$q$), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_fallar('quien no es admin no escribe el recorrido', $$insert into public.textos_app (clave, valor) values ('recorrido_pasos', '{}'::jsonb)$$);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el admin original lo borra (volver al original)', pg_temp.filas($q$delete from public.textos_app where clave = 'recorrido_pasos'$q$), 1);
reset role;
delete from public.textos_app where clave in ('recorrido_pasos', 'ajustes');
delete from public.admins_por_correo where email = 'admin@ejemplo.com';

-- Proteger las notas y topes por cuenta -----------------------------
reset role;
\ir ../migrations/20261229010000_proteger_notas_y_topes.sql
-- La anterior repone su versión de solicitar_carnet: se vuelve a dejar la vigente.
\ir ../migrations/20261230010000_carnet_vence_con_el_semestre.sql
-- Cuenta y catálogo propios de esta prueba.
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000caf5', 'caro@ejemplo.com', '{"full_name":"Caro"}');
insert into public.carreras (id, nombre, semestres) values ('10000000-0000-0000-0000-00000000caf5', 'Carrera de prueba', 10);
insert into public.planes (id, carrera_id, nombre) values ('20000000-0000-0000-0000-00000000caf5', '10000000-0000-0000-0000-00000000caf5', 'Plan de prueba');
insert into public.materias (id, plan_id, nombre, semestre)
  select ('30000000-0000-0000-0000-0000000001' || lpad(g::text, 2, '0'))::uuid, '20000000-0000-0000-0000-00000000caf5', 'Materia ' || g, 1 from generate_series(1, 80) g;
-- Una materia con un solo dato de cada clase: 01 estado, 02 evaluación, 03 asistencia, 04 final. La 05 no la usa nadie.
insert into public.materias_estudiante (usuario_id, materia_id, estado) values ('00000000-0000-0000-0000-00000000caf5', '30000000-0000-0000-0000-000000000101', 'cursando');
insert into public.evaluaciones (usuario_id, materia_id, nombre, ponderacion) values ('00000000-0000-0000-0000-00000000caf5', '30000000-0000-0000-0000-000000000102', '1P', 1);
insert into public.asistencias (usuario_id, materia_id, componente) values ('00000000-0000-0000-0000-00000000caf5', '30000000-0000-0000-0000-000000000103', 'teoria');
insert into public.examenes_finales (usuario_id, materia_id, nota, cursada_anterior) values ('00000000-0000-0000-0000-00000000caf5', '30000000-0000-0000-0000-000000000104', 1, true);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_fallar('el admin no borra todas las materias', 'delete from public.materias');
select pg_temp.debe_fallar('ni una con estado cargado', $$delete from public.materias where id = '30000000-0000-0000-0000-000000000101'$$);
select pg_temp.debe_fallar('ni una con evaluaciones', $$delete from public.materias where id = '30000000-0000-0000-0000-000000000102'$$);
select pg_temp.debe_fallar('ni una con asistencia', $$delete from public.materias where id = '30000000-0000-0000-0000-000000000103'$$);
select pg_temp.debe_fallar('ni una con finales', $$delete from public.materias where id = '30000000-0000-0000-0000-000000000104'$$);
select pg_temp.debe_fallar('ni borrando el plan', $$delete from public.planes where id = '20000000-0000-0000-0000-00000000caf5'$$);
select pg_temp.debe_fallar('ni borrando la carrera', $$delete from public.carreras where id = '10000000-0000-0000-0000-00000000caf5'$$);
select pg_temp.debe_ser('una que nadie usa se borra como siempre', pg_temp.filas($q$delete from public.materias where id = '30000000-0000-0000-0000-000000000105'$q$), 1);
select pg_temp.debe_fallar('el admin no borra socios', 'delete from public.socios');
select pg_temp.como('00000000-0000-0000-0000-00000000caf5');
-- Respaldo de recursada: por materia y por cuenta (también en un solo envío con muchas filas).
select pg_temp.debe_fallar('respaldo de más de 200.000 bytes',
  $$update public.materias_estudiante set respaldo_recursada = jsonb_build_object('x', repeat('a', 200000)) where materia_id = '30000000-0000-0000-0000-000000000101'$$);
select pg_temp.debe_ser('uno de 190.000 entra', pg_temp.filas(
  $q$update public.materias_estudiante set respaldo_recursada = jsonb_build_object('x', repeat('a', 190000)) where materia_id = '30000000-0000-0000-0000-000000000101'$q$), 1);
select pg_temp.debe_ser('y volver a guardarlo no se cuenta dos veces', pg_temp.filas(
  $q$insert into public.materias_estudiante (materia_id, estado, respaldo_recursada) values ('30000000-0000-0000-0000-000000000101', 'cursando', jsonb_build_object('x', repeat('b', 190000)))
     on conflict (usuario_id, materia_id) do update set respaldo_recursada = excluded.respaldo_recursada$q$), 1);
select pg_temp.debe_fallar('más de 2 MB de respaldos en una cuenta',
  $$insert into public.materias_estudiante (materia_id, estado, respaldo_recursada)
    select id, 'cursando', jsonb_build_object('x', repeat('a', 190000)) from public.materias where plan_id = '20000000-0000-0000-0000-00000000caf5' and id > '30000000-0000-0000-0000-000000000105' order by id limit 10$$);
-- Finales y evaluaciones por cuenta.
select pg_temp.debe_ser('hasta 2.000 finales entran', pg_temp.filas(
  $q$insert into public.examenes_finales (materia_id, nota, cursada_anterior) select '30000000-0000-0000-0000-000000000104', 1, true from generate_series(1, 1999)$q$), 1999);
select pg_temp.debe_fallar('uno más no',
  $$insert into public.examenes_finales (materia_id, nota, cursada_anterior) values ('30000000-0000-0000-0000-000000000106', 1, true)$$);
select pg_temp.debe_ser('corregir en el tope sí', pg_temp.filas(
  $q$update public.examenes_finales set nota = 2 where id = (select id from public.examenes_finales where materia_id = '30000000-0000-0000-0000-000000000104' limit 1)$q$), 1);
insert into public.evaluaciones (materia_id, nombre, ponderacion)
  select m.id, 'E' || g, 1 from public.materias m, generate_series(1, 40) g
   where m.plan_id = '20000000-0000-0000-0000-00000000caf5' and m.id > '30000000-0000-0000-0000-000000000105' limit 2999;
select pg_temp.debe_fallar('más de 3.000 evaluaciones en una cuenta',
  $$insert into public.evaluaciones (materia_id, nombre, componente, ponderacion) values ('30000000-0000-0000-0000-000000000101', 'Una más', 'laboratorio', 1)$$);
select public.guardar_parcial('30000000-0000-0000-0000-000000000102',
  (select id from public.evaluaciones where materia_id = '30000000-0000-0000-0000-000000000102'),
  '{"nombre": "1P corregido", "componente": "teoria", "porcentaje": 77, "rendida": true}'::jsonb, null);
select pg_temp.debe_ser('editar un parcial en el tope sí',
  (select count(*) from public.evaluaciones where nombre = '1P corregido' and porcentaje = 77), 1);
-- Carnet.
select pg_temp.debe_fallar('número de socio gigante',
  $$select public.solicitar_carnet('Caro Prueba', '7654321', repeat('9', 5000), current_date + 30, auth.uid()::text || '/c.jpg')$$);
select pg_temp.debe_fallar('ruta de foto gigante',
  $$select public.solicitar_carnet('Caro Prueba', '7654321', 'CEQ-0999', current_date + 30, auth.uid()::text || '/' || repeat('c', 5000))$$);
select pg_temp.debe_ser('la solicitud normal entra',
  (select count(public.solicitar_carnet('Caro Prueba', '7654321', 'CEQ-0999', current_date + 30, auth.uid()::text || '/carnet-1798000000000.jpg'))), 1);
reset role;
insert into public.socios (id, usuario_id, nombre, ci) values ('70000000-0000-0000-0000-00000000caf5', '00000000-0000-0000-0000-00000000caf5', 'Caro Prueba', '7654321');
select pg_temp.como('00000000-0000-0000-0000-00000000caf5');
select pg_temp.debe_fallar('foto de carnet con ruta gigante', $$select public.poner_foto_carnet('70000000-0000-0000-0000-00000000caf5', auth.uid()::text || '/' || repeat('c', 5000))$$);
select public.poner_foto_carnet('70000000-0000-0000-0000-00000000caf5', auth.uid()::text || '/foto.jpg');
-- Eliminar la cuenta sigue borrando todo lo de esa persona.
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('eliminar la cuenta borra todas sus notas',
  (select count(*) from public.materias_estudiante where usuario_id = '00000000-0000-0000-0000-00000000caf5')
  + (select count(*) from public.evaluaciones where usuario_id = '00000000-0000-0000-0000-00000000caf5')
  + (select count(*) from public.asistencias where usuario_id = '00000000-0000-0000-0000-00000000caf5')
  + (select count(*) from public.examenes_finales where usuario_id = '00000000-0000-0000-0000-00000000caf5'), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('sin nadie usándola, la carrera entera se borra', pg_temp.filas($q$delete from public.carreras where id = '10000000-0000-0000-0000-00000000caf5'$q$), 1);
reset role;
delete from public.socios where id = '70000000-0000-0000-0000-00000000caf5';

-- Entregas con tilde -------------------------------------------------
reset role;
delete from public.notificaciones; delete from public.eventos;
insert into public.eventos (id, usuario_id, titulo, tipo, fecha, aviso_minutos) values
  ('70000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'Informe hecho', 'entrega', now() + interval '3 hours', 1440),
  ('70000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000000a', 'Informe pendiente', 'entrega', now() + interval '4 hours', 1440),
  ('70000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-00000000000a', 'Parcial', 'examen', now() + interval '5 days', 1440),
  ('70000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-00000000000b', 'Informe de Beto', 'entrega', now() + interval '5 days', 1440);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana marca su entrega', pg_temp.filas($q$update public.eventos set entregado_el = '2001-01-01' where id = '70000000-0000-0000-0000-0000000000e1'$q$), 1);
select pg_temp.debe_ser('el momento lo pone la base, no el celular',
  (select count(*) from public.eventos where id = '70000000-0000-0000-0000-0000000000e1' and entregado_el > now() - interval '1 minute'), 1);
select pg_temp.debe_ser('Ana no marca la entrega de Beto', pg_temp.filas($q$update public.eventos set entregado_el = now() where id = '70000000-0000-0000-0000-0000000000e4'$q$), 0);
update public.eventos set entregado_el = now() where id = '70000000-0000-0000-0000-0000000000e3';
select pg_temp.debe_ser('un examen no se marca como entregado', (select count(*) from public.eventos where id = '70000000-0000-0000-0000-0000000000e3' and entregado_el is null), 1);
select pg_temp.debe_fallar('marcar no abre la columna del cartero', $$update public.eventos set entregado_el = now(), notificado = true where id = '70000000-0000-0000-0000-0000000000e1'$$);
reset role;
select public.procesar_notificaciones();
select pg_temp.debe_ser('una entrega hecha no manda recordatorio', (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-0000000000e1'), 0);
select pg_temp.debe_ser('la pendiente sí', (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-0000000000e2'), 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.eventos set entregado_el = null where id = '70000000-0000-0000-0000-0000000000e1';
reset role;
select public.procesar_notificaciones();
select pg_temp.debe_ser('con Deshacer vuelve a avisar', (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-0000000000e1'), 1);
-- Se marcó con el recordatorio todavía en la cola.
update public.notificaciones set estado = 'pendiente', programada_para = now() where evento_id = '70000000-0000-0000-0000-0000000000e2';
update public.eventos set entregado_el = now() where id = '70000000-0000-0000-0000-0000000000e2';
select public.procesar_notificaciones();
select pg_temp.debe_ser('el recordatorio que estaba en la cola no sale', (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-0000000000e2'), 0);
-- Pasa a ser un examen: la marca se va y el recordatorio vuelve.
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.eventos set tipo = 'examen' where id = '70000000-0000-0000-0000-0000000000e2';
select pg_temp.debe_ser('al cambiar el tipo se borra la marca', (select count(*) from public.eventos where id = '70000000-0000-0000-0000-0000000000e2' and entregado_el is null), 1);
reset role;
select public.procesar_notificaciones();
select pg_temp.debe_ser('y vuelve a avisar', (select count(*) from public.notificaciones where evento_id = '70000000-0000-0000-0000-0000000000e2'), 1);
delete from public.notificaciones; delete from public.eventos;

-- Apuntes y enlaces por materia --------------------------------------
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee apuntes', 'select * from public.apuntes_materia');
reset role;
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', 'Solo con apuntes', 1);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', 'De Beto', 'Privado de Beto');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.apuntes_materia (id, materia_id, tipo, titulo, url) values
  ('80000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', 'enlace', 'Carpeta de Drive', 'https://drive.google.com/drive/folders/abc?usp=sharing');
insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', 'Para el laboratorio', 'Llevar guardapolvo.');
select pg_temp.debe_ser('Ana ve solo sus apuntes', (select count(*) from public.apuntes_materia), 2);
select pg_temp.debe_ser('y quedan a su nombre', (select count(*) from public.apuntes_materia where usuario_id = auth.uid()), 2);
select pg_temp.debe_ser('Ana no edita los de Beto', pg_temp.filas($q$update public.apuntes_materia set titulo = 'x' where titulo = 'De Beto'$q$), 0);
select pg_temp.debe_ser('Ana no borra los de Beto', pg_temp.filas($q$delete from public.apuntes_materia where titulo = 'De Beto'$q$), 0);
select pg_temp.debe_fallar('Ana no crea apuntes a nombre de Beto',
  $$insert into public.apuntes_materia (usuario_id, materia_id, tipo, titulo, texto) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', 'nota', 'x', 'x')$$);
select pg_temp.debe_fallar('Ana no le pasa un apunte a Beto', $$update public.apuntes_materia set usuario_id = '00000000-0000-0000-0000-00000000000b'$$);
select pg_temp.debe_ser('Ana edita el suyo', pg_temp.filas($q$update public.apuntes_materia set titulo = 'Drive', url = 'https://classroom.google.com' where id = '80000000-0000-0000-0000-0000000000a1'$q$), 1);
do $enlaces$
declare u text; m text;
begin
  foreach u in array array['http://drive.google.com', 'javascript:alert(1)', 'https://', 'https://sinpunto', 'https://google.com@otro.com', 'https://a.com/con espacio', 'intent://x.com', 'https:\\x.com', 'HTTPS//x.com', ' https://x.com', 'https://x.com' || chr(10) || 'javascript:1'] loop
    m := null;
    begin
      insert into public.apuntes_materia (materia_id, tipo, titulo, url) values ('30000000-0000-0000-0000-000000000001', 'enlace', 'x', u);
    exception when check_violation then m := 'bien';
    end;
    if m is null then raise exception 'FALLÓ: entró el enlace %', u; end if;
  end loop;
end $enlaces$;
select pg_temp.debe_fallar('una nota no lleva enlace', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto, url) values ('30000000-0000-0000-0000-000000000001', 'nota', 'x', 'x', 'https://a.com')$$);
select pg_temp.debe_fallar('una nota no va vacía', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', 'x', '  ')$$);
select pg_temp.debe_fallar('un enlace no va sin dirección', $$insert into public.apuntes_materia (materia_id, tipo, titulo) values ('30000000-0000-0000-0000-000000000001', 'enlace', 'x')$$);
select pg_temp.debe_fallar('un apunte no va sin título', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', ' ', 'x')$$);
select pg_temp.debe_fallar('nota gigante', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', 'x', repeat('x', 1001))$$);
select pg_temp.debe_fallar_con('más de 25 en una materia', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto) select '30000000-0000-0000-0000-000000000001', 'nota', 'n', 'x' from generate_series(1, 25)$$, 'máximo de 25');
insert into public.apuntes_materia (materia_id, tipo, titulo, texto) select '30000000-0000-0000-0000-000000000001', 'nota', 'n', 'x' from generate_series(1, 23);
insert into public.apuntes_materia (id, materia_id, tipo, titulo, texto) values ('80000000-0000-0000-0000-000000000025', '30000000-0000-0000-0000-000000000001', 'nota', 'El 25', 'x');
do $reintento$
declare m text := 'entró';
begin
  begin
    insert into public.apuntes_materia (id, materia_id, tipo, titulo, texto) values ('80000000-0000-0000-0000-000000000025', '30000000-0000-0000-0000-000000000001', 'nota', 'El 25', 'x');
  exception when unique_violation then m := 'repetido'; when others then m := sqlerrm;
  end;
  if m <> 'repetido' then raise exception 'FALLÓ: reintentar el apunte 25 tiene que dar repetido, dio: %', m; end if;
end $reintento$;
select pg_temp.debe_ser('y sigue habiendo 25', (select count(*) from public.apuntes_materia where materia_id = '30000000-0000-0000-0000-000000000001'), 25);
select pg_temp.debe_fallar_con('el 26 no entra', $$insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-000000000001', 'nota', 'n', 'x')$$, 'máximo de 25');
select pg_temp.debe_fallar_con('ni con el id de un apunte de otra materia', $$insert into public.apuntes_materia (id, materia_id, tipo, titulo, texto) values ('80000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-000000000001', 'nota', 'n', 'x')$$, 'máximo de 25');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('la administración no lee apuntes', (select count(*) from public.apuntes_materia), 0);
select pg_temp.debe_ser('el panel cuenta a quien solo tiene apuntes', public.materia_en_uso('30000000-0000-0000-0000-0000000000a1'), 1);
select pg_temp.debe_fallar('no se borra una materia con apuntes', $$delete from public.materias where id = '30000000-0000-0000-0000-0000000000a1'$$);
reset role;
-- Eliminar la cuenta se lleva sus apuntes.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'apuntes@ejemplo.com');
select pg_temp.como('00000000-0000-0000-0000-0000000000a9');
insert into public.apuntes_materia (materia_id, tipo, titulo, texto) values ('30000000-0000-0000-0000-0000000000a1', 'nota', 'x', 'x');
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('eliminar la cuenta borra sus apuntes', (select count(*) from public.apuntes_materia where usuario_id = '00000000-0000-0000-0000-0000000000a9'), 0);
delete from public.apuntes_materia;
delete from public.materias where id = '30000000-0000-0000-0000-0000000000a1';

-- Varias carreras por estudiante ---------------------------------------
insert into public.carreras (id, nombre, semestres) values ('10000000-0000-0000-0000-0000000c0001', 'Carrera de varias', 8);
insert into public.planes (id, carrera_id, nombre) values
  ('20000000-0000-0000-0000-0000000c0001', '10000000-0000-0000-0000-0000000c0001', 'V1'),
  ('20000000-0000-0000-0000-0000000c0002', '10000000-0000-0000-0000-0000000c0001', 'V2'),
  ('20000000-0000-0000-0000-0000000c0003', '10000000-0000-0000-0000-0000000c0001', 'V3'),
  ('20000000-0000-0000-0000-0000000c0004', '10000000-0000-0000-0000-0000000c0001', 'V4'),
  ('20000000-0000-0000-0000-0000000c0005', '10000000-0000-0000-0000-0000000c0001', 'V5'),
  ('20000000-0000-0000-0000-0000000c0006', '10000000-0000-0000-0000-0000000c0001', 'V6');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('Ana carga una carrera', pg_temp.filas($q$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id, anio_ingreso) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001', 2021)$q$), 1);
select pg_temp.debe_fallar('Ana no carga carreras a nombre de Beto', $$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0002')$$);
select pg_temp.debe_fallar('el plan tiene que ser de la carrera', $$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values (auth.uid(), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000c0002')$$);
select pg_temp.debe_fallar('año de ingreso fuera de rango', $$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id, anio_ingreso) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0002', 1850)$$);
select pg_temp.debe_fallar('el mismo plan no se carga dos veces', $$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001')$$);
select pg_temp.debe_ser('Ana llega a 5 carreras', pg_temp.filas($q$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) select auth.uid(), '10000000-0000-0000-0000-0000000c0001', id from public.planes where id between '20000000-0000-0000-0000-0000000c0002' and '20000000-0000-0000-0000-0000000c0005'$q$), 4);
select pg_temp.debe_fallar('la 6.ª carrera no entra', $$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0006')$$);
select pg_temp.debe_ser('repetir el guardado con 5 carreras no falla', pg_temp.filas($q$insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id, anio_ingreso) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001', 2022) on conflict (usuario_id, plan_id) do update set anio_ingreso = excluded.anio_ingreso$q$), 1);
select pg_temp.debe_ser('Ana ve sus 5 carreras', (select count(*) from public.carreras_estudiante), 5);
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.debe_ser('Beto no ve las de Ana', (select count(*) from public.carreras_estudiante), 0);
select pg_temp.debe_ser('Beto no edita las de Ana', pg_temp.filas($q$update public.carreras_estudiante set anio_ingreso = 2000$q$), 0);
select pg_temp.debe_ser('Beto no borra las de Ana', pg_temp.filas($q$delete from public.carreras_estudiante$q$), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee las carreras de nadie', 'select * from public.carreras_estudiante');
reset role;

-- Las migraciones de arriba repusieron versiones viejas: se vuelve a dejar la vigente.
\ir ../migrations/20261231060000_avisos_de_todas_las_carreras.sql
\ir ../migrations/20261231090000_lista_sigue_al_cambio_de_plan.sql
\ir ../migrations/20261231100000_recordatorios_en_lote.sql
-- Avisos de todas las carreras de la lista: Dani tiene a la vista Química y en su lista la carrera de varias.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000c0d01', 'dani@ejemplo.com', '{"full_name":"Dani"}'),
  ('00000000-0000-0000-0000-0000000c0e01', 'eli@ejemplo.com', '{"full_name":"Eli"}');
update public.perfiles set carrera_id = '10000000-0000-0000-0000-000000000001', plan_id = '20000000-0000-0000-0000-000000000001' where id = '00000000-0000-0000-0000-0000000c0d01';
insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values
  ('00000000-0000-0000-0000-0000000c0d01', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-0000000c0d01', '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001');
insert into public.carreras (id, nombre, semestres) values ('10000000-0000-0000-0000-0000000c0009', 'Carrera ajena', 8);
insert into public.avisos (id, titulo, cuerpo, publicado, carrera_id) values
  ('60000000-0000-0000-0000-0000000c0001', 'Solo carrera de varias', 'x', true, '10000000-0000-0000-0000-0000000c0001'),
  ('60000000-0000-0000-0000-0000000c0002', 'Solo Química', 'x', true, '10000000-0000-0000-0000-000000000001'),
  ('60000000-0000-0000-0000-0000000c0003', 'Solo otra carrera', 'x', true, '10000000-0000-0000-0000-0000000c0009');
select pg_temp.como('00000000-0000-0000-0000-0000000c0d01');
select pg_temp.debe_ser('Dani ve el aviso de la carrera de su lista', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000c0001'), 1);
select pg_temp.debe_ser('Dani ve el aviso de la carrera que tiene a la vista', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000c0002'), 1);
select pg_temp.debe_ser('Dani no ve el aviso de una carrera que no tiene', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000c0003'), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000c0e01');
select pg_temp.debe_ser('Eli no ve avisos de carreras que no tiene', (select count(*) from public.avisos where id in ('60000000-0000-0000-0000-0000000c0001', '60000000-0000-0000-0000-0000000c0002', '60000000-0000-0000-0000-0000000c0003')), 0);
reset role;
insert into public.ventanas (id, titulo, carrera_id) values ('80000000-0000-0000-0000-0000000c0001', 'Ventana carrera de varias', '10000000-0000-0000-0000-0000000c0001');
insert into public.dispositivos (token, usuario_id, plataforma) values ('ExponentPushToken[c0d01abcdefgh]', '00000000-0000-0000-0000-0000000c0d01', 'android');
select pg_temp.como('00000000-0000-0000-0000-0000000c0d01');
select pg_temp.debe_ser('Dani ve la ventana de la carrera de su lista', (select count(*) from public.ventanas where id = '80000000-0000-0000-0000-0000000c0001'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000c0e01');
select pg_temp.debe_ser('Eli no ve la ventana de una carrera que no tiene', (select count(*) from public.ventanas where id = '80000000-0000-0000-0000-0000000c0001'), 0);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.debe_ser('el panel cuenta los celulares de quien la tiene en su lista', public.alcance_notificacion('10000000-0000-0000-0000-0000000c0001'), 1);
reset role;
delete from public.ventanas where id = '80000000-0000-0000-0000-0000000c0001';
-- Se manda de verdad: que lo dirigido a la carrera de su lista llegue al celular de Dani, y a nadie que no la tenga.
insert into public.dispositivos (token, usuario_id, plataforma) values ('ExponentPushToken[c0e01abcdefgh]', '00000000-0000-0000-0000-0000000c0e01', 'android');
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
insert into public.horarios_finales (id, carrera_id, titulo) values
  ('90000000-0000-0000-0000-0000000c0001', '10000000-0000-0000-0000-0000000c0001', 'Finales de varias'),
  ('90000000-0000-0000-0000-0000000c0009', '10000000-0000-0000-0000-0000000c0009', 'Finales ajenos');
insert into public.fechas_finales (horario_id, materia, llamado, fecha) values
  ('90000000-0000-0000-0000-0000000c0001', 'Materia de varias', 1, '2027-02-01'),
  ('90000000-0000-0000-0000-0000000c0009', 'Materia ajena', 1, '2027-02-01');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.publicar_horario_finales('90000000-0000-0000-0000-0000000c0001');
select public.publicar_horario_finales('90000000-0000-0000-0000-0000000c0009');
reset role;
insert into public.notificaciones (tipo, titulo, cuerpo, ruta, plan_id, programada_para) values
  ('mensaje', 'Para el plan V1', 'x', '/avisos', '20000000-0000-0000-0000-0000000c0001', now()),
  ('mensaje', 'Para el plan V2', 'x', '/avisos', '20000000-0000-0000-0000-0000000c0002', now());
select public.procesar_notificaciones();
select pg_temp.debe_ser('los finales de la carrera de su lista le llegan a Dani, con la carrera para abrirla',
  (select count(*) from net.pedidos where body::text like '%c0d01abcdefgh%' and body -> 0 ->> 'body' like '%Finales de varias%'
     and body -> 0 -> 'data' = '{"ruta": "/finales-fechas", "carrera": "10000000-0000-0000-0000-0000000c0001"}'), 1);
select pg_temp.debe_ser('los de una carrera que no tiene, no', (select count(*) from net.pedidos where body::text like '%Finales ajenos%'), 0);
select pg_temp.debe_ser('lo dirigido al plan de su lista también le llega', (select count(*) from net.pedidos where body::text like '%c0d01abcdefgh%' and body -> 0 ->> 'title' = 'Para el plan V1'), 1);
select pg_temp.debe_ser('lo de otro plan de esa carrera, no', (select count(*) from net.pedidos where body -> 0 ->> 'title' = 'Para el plan V2'), 0);
select pg_temp.debe_ser('a Eli no le llega nada de esas carreras', (select count(*) from net.pedidos where body::text like '%c0e01abcdefgh%'), 0);
-- El reenvío de un lote rechazado también dice la carrera.
insert into net._http_response (id, status_code, content)
  select id, 400, '{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS","details":{"@ceq-una/ceq-app":["ExponentPushToken[c0d01abcdefgh]"]}}]}' from net.pedidos where body::text like '%Finales de varias%';
select public.procesar_notificaciones();
select pg_temp.debe_ser('el reenvío de un lote rechazado también dice la carrera',
  (select count(*) from net.pedidos where body -> 0 -> 'data' ->> 'carrera' = '10000000-0000-0000-0000-0000000c0001'), 2);

-- Recordatorio de una clase de la otra carrera (un lunes lejano: el de una clase que ya pasó no sale): llega con la carrera en la lista y no llega sin ella.
insert into public.materias (id, plan_id, nombre, semestre) values ('30000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001', 'Materia de varias', 1);
insert into public.horario (usuario_id, materia_id, dia_semana, hora_inicio, hora_fin, aviso_minutos) values
  ('00000000-0000-0000-0000-0000000c0d01', '30000000-0000-0000-0000-0000000c0001', 1, '08:00', '10:00', 30);
select pg_temp.debe_ser('la clase de la otra carrera se avisa', public.encolar_recordatorios_clases(pg_temp.py('2060-03-08 07:40')), 1);
select public.procesar_notificaciones();
select pg_temp.debe_ser('y el recordatorio le llega a Dani', (select count(*) from net.pedidos where body::text like '%c0d01abcdefgh%' and body -> 0 ->> 'title' = 'Materia de varias'), 1);
delete from public.carreras_estudiante where usuario_id = '00000000-0000-0000-0000-0000000c0d01' and plan_id = '20000000-0000-0000-0000-0000000c0001';
select pg_temp.debe_ser('sin la carrera en la lista esa clase no se avisa', public.encolar_recordatorios_clases(pg_temp.py('2060-03-15 07:40')), 0);
insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id) values ('00000000-0000-0000-0000-0000000c0d01', '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0001');

-- La lista sigue al perfil, aunque el cambio venga de la app 0.1.296, que solo toca perfiles.
create or replace function pg_temp.lista_de(u uuid) returns text language sql as $$
  select coalesce(string_agg(pl.nombre, ',' order by pl.nombre), '') from public.carreras_estudiante ce join public.planes pl on pl.id = ce.plan_id where ce.usuario_id = u
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000c0d01');
update public.perfiles set carrera_id = '10000000-0000-0000-0000-0000000c0001', plan_id = '20000000-0000-0000-0000-0000000c0001' where id = auth.uid();
select pg_temp.debe_ser('pasar a otra carrera de la lista no saca ninguna', (select count(*) from public.carreras_estudiante), 2);
update public.perfiles set carrera_id = '10000000-0000-0000-0000-0000000c0001', plan_id = '20000000-0000-0000-0000-0000000c0002' where id = auth.uid();
select pg_temp.debe_ser('cambiar a un plan que no estaba reemplaza al de antes', (pg_temp.lista_de(auth.uid()) like '%V2%' and pg_temp.lista_de(auth.uid()) not like '%V1%')::int, 1);
select pg_temp.debe_ser('y la otra carrera sigue en la lista', (select count(*) from public.carreras_estudiante where plan_id = '20000000-0000-0000-0000-000000000001'), 1);
select pg_temp.debe_ser('siguen siendo dos', (select count(*) from public.carreras_estudiante), 2);
-- El arreglo de la app nueva (guardar la lista después del perfil) no la duplica.
insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id, anio_ingreso) values (auth.uid(), '10000000-0000-0000-0000-0000000c0001', '20000000-0000-0000-0000-0000000c0002', 2020)
  on conflict (usuario_id, plan_id) do update set anio_ingreso = excluded.anio_ingreso;
select pg_temp.debe_ser('la app nueva guarda la lista después y no la repite', (select count(*) from public.carreras_estudiante), 2);
update public.perfiles set nombre = 'Dani D' where id = auth.uid();
select pg_temp.debe_ser('guardar otra cosa del perfil no toca la lista', (select count(*) from public.carreras_estudiante), 2);
select pg_temp.debe_ser('después de cambiar de plan no se ve el aviso del CEQ de una carrera que no tiene', (select count(*) from public.avisos where id = '60000000-0000-0000-0000-0000000c0003'), 0);
select pg_temp.debe_fallar('la función de la lista no se llama a mano', 'select public.lista_sigue_al_perfil()');
select pg_temp.como('00000000-0000-0000-0000-0000000c0e01');
update public.perfiles set carrera_id = '10000000-0000-0000-0000-0000000c0001', plan_id = '20000000-0000-0000-0000-0000000c0001' where id = auth.uid();
update public.perfiles set carrera_id = '10000000-0000-0000-0000-0000000c0001', plan_id = '20000000-0000-0000-0000-0000000c0003' where id = auth.uid();
select pg_temp.debe_ser('quien no tiene lista sigue sin lista', (select count(*) from public.carreras_estudiante), 0);
reset role;
select pg_temp.debe_ser('el cambio de Eli no toca la lista de Dani', (select count(*) from public.carreras_estudiante where usuario_id = '00000000-0000-0000-0000-0000000c0d01'), 2);
delete from public.horarios_finales where id in ('90000000-0000-0000-0000-0000000c0001', '90000000-0000-0000-0000-0000000c0009');
delete from public.dispositivos where token in ('ExponentPushToken[c0d01abcdefgh]', 'ExponentPushToken[c0e01abcdefgh]');
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
delete from public.avisos where id in ('60000000-0000-0000-0000-0000000c0001', '60000000-0000-0000-0000-0000000c0002', '60000000-0000-0000-0000-0000000c0003');
delete from auth.users where id in ('00000000-0000-0000-0000-0000000c0d01', '00000000-0000-0000-0000-0000000c0e01');
delete from public.carreras where id in ('10000000-0000-0000-0000-0000000c0001', '10000000-0000-0000-0000-0000000c0009');

-- Recordatorios en lote (A2, 30/12/2026) -----------------------------
select pg_temp.como(null); reset role;
-- 230 personas con clase a la misma hora: salen en una pasada, en pedidos de hasta 100, cada una con lo suyo.
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
insert into auth.users (id, email)
  select ('00000000-0000-0000-0002-' || lpad(g::text, 12, '0'))::uuid, 'lote' || g || '@ejemplo.com' from generate_series(1, 230) g;
insert into public.dispositivos (token, usuario_id)
  select 'ExponentPushToken[lote' || lpad(g::text, 6, '0') || 'x]', ('00000000-0000-0000-0002-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 230) g;
-- La persona 100 tiene 3 celulares: no se parten entre dos pedidos.
insert into public.dispositivos (token, usuario_id)
  select 'ExponentPushToken[lote000100' || k || ']', '00000000-0000-0000-0002-000000000100' from generate_series(1, 2) k;
insert into public.horario (usuario_id, titulo, dia_semana, hora_inicio, hora_fin, aula, aviso_minutos)
  select ('00000000-0000-0000-0002-' || lpad(g::text, 12, '0'))::uuid, 'Clase de ' || g, 1, '07:30', '09:30', 'Aula ' || g, 10 from generate_series(1, 230) g;
select pg_temp.debe_ser('se encolan las 230 clases', public.encolar_recordatorios_clases(pg_temp.py('2060-03-08 07:20')), 230);
select pg_temp.debe_ser('con la hora en que empieza', (select count(*) from public.notificaciones where vence_en = pg_temp.py('2060-03-08 07:30')), 230);
select pg_temp.debe_ser('los 230 salen en una sola pasada', public.procesar_notificaciones(), 230);
select pg_temp.debe_ser('en 3 pedidos', (select count(*) from net.pedidos), 3);
select pg_temp.debe_ser('ninguno pasa de 100 mensajes', ((select max(jsonb_array_length(body)) from net.pedidos) <= 100)::int, 1);
select pg_temp.debe_ser('cada celular recibe uno solo', (select count(*) from (select m ->> 'to' from net.pedidos, jsonb_array_elements(body) m group by 1 having count(*) > 1) x), 0);
select pg_temp.debe_ser('y son los 232 celulares', (select count(*) from net.pedidos, jsonb_array_elements(body) m), 232);
select pg_temp.debe_ser('a nadie le llega la clase de otro',
  (select count(*) from net.pedidos, jsonb_array_elements(body) m join public.dispositivos d on d.token = m ->> 'to'
    where m ->> 'title' <> 'Clase de ' || ltrim(right(d.usuario_id::text, 12), '0') or m ->> 'body' not like '%Aula ' || ltrim(right(d.usuario_id::text, 12), '0') || '.'), 0);
select pg_temp.debe_ser('los 3 celulares de una persona van en el mismo pedido', (select count(*) from net.pedidos where body::text like '%lote000100%'), 1);
select pg_temp.debe_ser('después de empezar la clase no se entrega', (select count(*) from net.pedidos, jsonb_array_elements(body) m where (m ->> 'ttl')::int > 0), 232);
select pg_temp.debe_ser('otra pasada no repite ninguno', public.procesar_notificaciones(), 0);

-- Un pedido con respuesta buena, uno que Expo rechaza por exceso y uno cortado por tiempo.
create temp table lotes as select id, row_number() over (order by id) as nro, body from net.pedidos;
insert into net._http_response (id, status_code, content)
  select id, 200, (select jsonb_build_object('data', jsonb_agg(case when o = 2 then '{"status":"error","details":{"error":"DeviceNotRegistered"}}'::jsonb else '{"status":"ok"}' end order by o))
                   from generate_series(1, jsonb_array_length(body)) o)::text from lotes where nro = 1;
insert into net._http_response (id, status_code, content) select id, 429, '{"errors":[{"code":"TOO_MANY_REQUESTS"}]}' from lotes where nro = 2;
-- Como lo guarda pg_net 0.14: al cortarse por tiempo solo llena el mensaje y deja timed_out vacío.
alter table net._http_response add column timed_out boolean, add column error_msg text;
insert into net._http_response (id, error_msg) select id, 'Timeout of 10000 ms reached. Total time: 10001.2 ms (DNS time: 1.2 ms, TCP/SSL handshake time: 30.1 ms, HTTP Request/Response time: 9969.9 ms)' from lotes where nro = 3;
create temp table baja as select body -> 1 ->> 'to' as token from lotes where nro = 1;
select pg_temp.debe_ser('la pasada siguiente revisa las respuestas', public.procesar_notificaciones(), 0);
select pg_temp.debe_ser('se da de baja solo el celular que Expo dijo, el del mismo lugar',
  (select count(*) from baja where exists (select 1 from public.dispositivos d where d.token = baja.token)) + (select 232 - 1 - count(*) from public.dispositivos where token like '%[lote%'), 0);
select pg_temp.debe_ser('los del pedido rechazado vuelven a la cola', (select count(*) from public.notificaciones where estado = 'pendiente' and intentos = 1),
  (select count(distinct m ->> 'title') from lotes, jsonb_array_elements(body) m where nro = 2));
select pg_temp.debe_ser('los del cortado por tiempo no se repiten', (select count(*) from public.notificaciones where estado = 'error'),
  (select count(distinct m ->> 'title') from lotes, jsonb_array_elements(body) m where nro = 3));
delete from net.pedidos;
select public.procesar_notificaciones();
select pg_temp.debe_ser('salen otra vez los rechazados y nadie más', (select count(*) from net.pedidos p, jsonb_array_elements(p.body) m
  where not exists (select 1 from lotes, jsonb_array_elements(body) v where nro = 2 and v ->> 'to' = m ->> 'to')), 0);
select pg_temp.debe_ser('todos los rechazados', (select sum(jsonb_array_length(body)) from net.pedidos), (select jsonb_array_length(body) from lotes where nro = 2));

-- Rechazo por el contenido: van de a uno y solo el malo queda en error. Nunca más de 3 intentos.
insert into net._http_response (id, status_code, content) select id, 400, '{"errors":[{"code":"VALIDATION_ERROR"}]}' from net.pedidos;
delete from net.pedidos;
select public.procesar_notificaciones(); select public.procesar_notificaciones();
select pg_temp.debe_ser('después de un rechazo por el contenido van de a uno', (select count(*) from net.pedidos where jsonb_array_length(body) > 3), 0);
insert into net._http_response (id, status_code, content)
  select id, case when id = (select min(id) from net.pedidos) then 400 else 200 end, '{"data":[{"status":"ok"}]}' from net.pedidos;
create temp table antes as select count(*) as n from public.notificaciones where estado = 'error';
select public.procesar_notificaciones();
select pg_temp.debe_ser('queda en error solo el malo', (select count(*) from public.notificaciones where estado = 'error') - (select n from antes), 1);
select pg_temp.debe_ser('y no queda ninguno esperando', (select count(*) from public.notificaciones where estado = 'pendiente'), 0);
-- Expo caído: 3 intentos y se termina.
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id) values ('recordatorio', 'Parcial', 'x', '00000000-0000-0000-0002-000000000005');
do $$ begin for i in 1 .. 6 loop
  perform public.procesar_notificaciones();
  insert into net._http_response (id, status_code, content) select id, 503, '<html>no es json</html>' from net.pedidos p where not exists (select 1 from net._http_response h where h.id = p.id);
  -- Revisa la respuesta de esta vuelta sin mandar: lo que vuelve a la cola sale en la próxima.
  perform public.revisar_envios_personales();
end loop; end $$;
select pg_temp.debe_ser('con Expo caído prueba 3 veces y no más', (select count(*) from net.pedidos), 3);
select pg_temp.debe_ser('y queda en error', (select count(*) from public.notificaciones where estado = 'error'), 1);

-- Sin respuesta: se repite solo si el mensaje dice que no llegó a conectar.
create temp table sin_respuesta (nro int, timed_out boolean, error_msg text, pedidos int);
insert into sin_respuesta values
  (11, null, 'Timeout of 10000 ms reached. Total time: 10001.2 ms', 1), (12, true, 'Timeout was reached', 1),
  (13, null, 'Failure when receiving data from the peer', 1), (14, null, 'Server returned nothing (no headers, no data)', 1), (15, null, null, 1),
  (16, null, 'Couldn''t connect to server', 3), (17, false, 'Could not connect to server', 3),
  (18, null, 'Couldn''t resolve host name', 3), (19, false, 'Could not resolve hostname', 3);
do $$ declare c record; n int; e text; begin
  for c in select * from sin_respuesta loop
    delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
    insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id) values ('recordatorio', 'Parcial', 'x', '00000000-0000-0000-0002-000000000005');
    for i in 1 .. 5 loop
      perform public.procesar_notificaciones();
      insert into net._http_response (id, timed_out, error_msg) select id, c.timed_out, c.error_msg from net.pedidos p where not exists (select 1 from net._http_response h where h.id = p.id);
      perform public.revisar_envios_personales();
    end loop;
    select count(*) into n from net.pedidos;
    select estado into e from public.notificaciones;
    perform pg_temp.debe_ser('sin respuesta, "' || coalesce(c.error_msg, 'sin mensaje') || '"', n, c.pedidos);
    perform pg_temp.debe_ser('y termina en error', (e = 'error')::int, 1);
  end loop;
end $$;
drop table sin_respuesta;

-- Una clase que ya empezó no se avisa; una fecha sin vencimiento sale igual.
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, vence_en, programada_para) values
  ('recordatorio', 'Clase empezada', 'x', '00000000-0000-0000-0002-000000000005', now() - interval '1 second', now() - interval '10 minutes'),
  ('recordatorio', 'Clase por empezar', 'x', '00000000-0000-0000-0002-000000000006', now() + interval '5 minutes', now() - interval '10 minutes'),
  ('recordatorio', 'Parcial', 'x', '00000000-0000-0000-0002-000000000007', null, now() - interval '10 minutes');
select pg_temp.debe_ser('salen la que falta empezar y el parcial', public.procesar_notificaciones(), 2);
select pg_temp.debe_ser('la empezada no sale', (select count(*) from net.pedidos where body::text like '%Clase empezada%'), 0);
select pg_temp.debe_ser('el tiempo de entrega es hasta que empieza', (select count(*) from net.pedidos, jsonb_array_elements(body) m where m ->> 'title' = 'Clase por empezar' and (m ->> 'ttl')::int between 200 and 300), 1);
select pg_temp.debe_ser('un parcial no lleva tiempo de entrega', (select count(*) from net.pedidos, jsonb_array_elements(body) m where m ->> 'title' = 'Parcial' and not m ? 'ttl'), 1);
-- Un lote con celulares de otra app: se borran esos y el resto sale.
insert into net._http_response (id, status_code, content)
  select id, 400, '{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS","details":{"@ceq-una/ceq-app":["ExponentPushToken[lote000006x]"],"@otro/app":["ExponentPushToken[lote000007x]"]}}]}' from net.pedidos;
delete from net.pedidos;
select public.procesar_notificaciones(); select public.procesar_notificaciones();
select pg_temp.debe_ser('el del CEQ sale de nuevo', (select count(*) from net.pedidos where body::text like '%lote000006x%'), 1);
select pg_temp.debe_ser('el de otra app se borra', (select count(*) from public.dispositivos where token = 'ExponentPushToken[lote000007x]'), 0);
-- El orden de los turnos no cambia: 700 de una cuenta no atrasan a otra.
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, programada_para)
  select 'recordatorio', 'Viejo ' || g, 'x', '00000000-0000-0000-0002-000000000008', now() - interval '1 hour' from generate_series(1, 700) g;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id) values ('recordatorio', 'El de otra', 'x', '00000000-0000-0000-0002-000000000009');
select pg_temp.debe_ser('hasta 500 por pasada', public.procesar_notificaciones(), 500);
select pg_temp.debe_ser('y el de la otra cuenta entre ellos', (select count(*) from net.pedidos where body::text like '%El de otra%'), 1);
-- 40 personas con 3 celulares: 99 y 21, nunca 102.
delete from public.notificaciones; delete from public.envios_push; delete from net.pedidos; delete from public.dispositivos where token like '%[lote%';
insert into public.dispositivos (token, usuario_id)
  select 'ExponentPushToken[lote' || lpad(g::text, 6, '0') || 'k' || k || ']', ('00000000-0000-0000-0002-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 40) g, generate_series(1, 3) k;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id)
  select 'recordatorio', 'Parcial', 'x', ('00000000-0000-0000-0002-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 40) g;
select pg_temp.debe_ser('salen las 40', public.procesar_notificaciones(), 40);
select pg_temp.debe_ser('el pedido más grande lleva 99', (select max(jsonb_array_length(body)) from net.pedidos), 99);
select pg_temp.debe_ser('y entre todos, los 120 celulares', (select sum(jsonb_array_length(body)) from net.pedidos), 120);
select pg_temp.como('00000000-0000-0000-0002-000000000009');
select pg_temp.debe_fallar('nadie manda lotes desde la app', $$select public.mandar_lote_personal('{}', '{}', '[]')$$);
select pg_temp.debe_fallar('ni devuelve avisos a la cola', $$select public.devolver_a_la_cola('{}', false)$$);
select pg_temp.debe_fallar('ni manda los personales', 'select public.enviar_notificaciones_personales()');
select pg_temp.debe_fallar('ni revisa los envíos', 'select public.revisar_envios_personales()');
reset role;
alter table net._http_response drop column timed_out, drop column error_msg;
drop table lotes; drop table baja; drop table antes;
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos;
delete from auth.users where email like 'lote%@ejemplo.com';

-- Tutorías ------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007a1', 'tuti1@ejemplo.com', '{"full_name":"Tuti Uno"}'),
  ('00000000-0000-0000-0000-0000000007a2', 'tuti2@ejemplo.com', '{"full_name":"Tuti Dos"}'),
  ('00000000-0000-0000-0000-0000000007a3', 'tuti3@ejemplo.com', '{"full_name":"Tuti Tres"}'),
  ('00000000-0000-0000-0000-0000000007a4', 'tuti4@ejemplo.com', '{"full_name":"Tuti Cuatro"}');
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no lee la vista de tutorías', 'select * from public.tutorias_publicas');
select pg_temp.debe_fallar('anon no lee tutorías', 'select * from public.tutorias');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a1');
select pg_temp.debe_fallar('materia de una letra', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['a'], 'virtual', '595981123456')$$);
select pg_temp.debe_fallar('materia nula', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array[null]::text[], 'virtual', '595981123456')$$);
select pg_temp.debe_fallar('materia nula entre otras', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['Física I', null], 'virtual', '595981123456')$$);
select pg_temp.debe_fallar('más de 8 materias', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['m1','m2','m3','m4','m5','m6','m7','m8','m9'], 'virtual', '595981123456')$$);
select pg_temp.debe_fallar('whatsapp que no es celular paraguayo', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['Física I'], 'virtual', '5952123456')$$);
select pg_temp.debe_fallar('modalidad rara', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['Física I'], 'por carta', '595981123456')$$);
-- Intenta saltearse la moderación: la base la ignora.
insert into public.tutorias (nombre, materias, modalidad, whatsapp, descripcion, moderacion, pausada)
  values ('  Tuti Uno ', array['Física I', ' física  i ', 'Cálculo'], 'virtual', '595981123456', 'Clases por videollamada', 'quitada', true);
select pg_temp.debe_ser('la publicación sale directo y se limpia', (select count(*) from public.tutorias where moderacion = 'aprobada' and not pausada and nombre = 'Tuti Uno' and cardinality(materias) = 2), 1);
select pg_temp.debe_fallar('una sola publicación por persona', $$insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Tuti Uno', array['Química'], 'virtual', '595981123456')$$);
update public.tutorias set moderacion = 'quitada', motivo_quitada = 'hackeo' where usuario_id = auth.uid();
select pg_temp.debe_ser('nadie se cambia su propia moderación', (select count(*) from public.tutorias where moderacion = 'aprobada' and motivo_quitada is null), 1);
select pg_temp.debe_ser('veo la mía en la vista, marcada como mía', (select count(*) from public.tutorias_publicas where es_mia), 1);
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000007a2');
select pg_temp.debe_ser('otra persona ve la publicación en la vista', (select count(*) from public.tutorias_publicas where nombre = 'Tuti Uno' and not es_mia), 1);
select pg_temp.debe_ser('pero no lee la tabla (ahí está el id de la persona)', (select count(*) from public.tutorias), 0);
select pg_temp.debe_ser('no puede cambiar la ajena', pg_temp.filas($q$update public.tutorias set nombre = 'Hackeada'$q$), 0);
select pg_temp.debe_ser('no puede borrar la ajena', pg_temp.filas($q$delete from public.tutorias$q$), 0);
select pg_temp.debe_fallar('la vista no se puede cambiar', $$update public.tutorias_publicas set nombre = 'Hackeada'$$);
select pg_temp.debe_fallar('la vista no se puede borrar', $$delete from public.tutorias_publicas$$);
select pg_temp.debe_fallar('la vista no recibe inserciones', $$insert into public.tutorias_publicas (nombre, materias, modalidad) values ('X', array['Y'], 'virtual')$$);
select pg_temp.debe_ser('la tabla de reportes está vacía para ella', (select count(*) from public.tutorias_reportes), 0);
select pg_temp.debe_fallar('no inserta reportes a mano', $$insert into public.tutorias_reportes (tutoria_id, motivo) select id, 'spam' from public.tutorias_publicas$$);
select pg_temp.debe_fallar('no inserta bloqueos a mano', $$insert into public.tutorias_bloqueos (tutor_id) values ('00000000-0000-0000-0000-0000000007a1')$$);
select pg_temp.debe_fallar('motivo de reporte inventado', $$select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'porque sí')$$);
select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'datos_falsos', 'No es de la facultad');
select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'datos_falsos');
reset role;
select pg_temp.debe_ser('reportar dos veces cuenta una sola', (select count(*) from public.tutorias_reportes), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000007a1');
select pg_temp.debe_fallar('no se reporta la propia publicación', $$select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'spam')$$);
select pg_temp.debe_fallar('no se bloquea a sí mismo', $$select public.bloquear_tutor((select id from public.tutorias_publicas limit 1))$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a3');
select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'spam');
select pg_temp.debe_ser('con 2 reportes sigue visible', (select count(*) from public.tutorias_publicas), 1);
select pg_temp.debe_fallar('quien no es del CEQ no ve la lista de moderación', $$select * from public.tutorias_para_moderar()$$);
select pg_temp.debe_fallar('quien no es del CEQ no modera', $$select public.moderar_tutoria((select id from public.tutorias_publicas limit 1), 'quitar')$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a4');
select public.reportar_tutoria((select id from public.tutorias_publicas limit 1), 'ofensivo');
select pg_temp.debe_ser('con 3 reportes sigue visible: solo la saca el CEQ', (select count(*) from public.tutorias_publicas), 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el CEQ ve la publicación reportada con sus 3 reportes', (select count(*) from public.tutorias_para_moderar('revisar') where reportes = 3 and moderacion = 'aprobada'), 1);
select pg_temp.debe_ser('y le llega el aviso', public.tutorias_por_revisar(), 1);
select public.moderar_tutoria((select id from public.tutorias_para_moderar('revisar') limit 1), 'aprobar');
select pg_temp.debe_ser('al mantenerla se cierran los reportes', (select count(*) from public.tutorias_reportes where not resuelto), 0);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a2');
select pg_temp.debe_ser('vuelve a verse', (select count(*) from public.tutorias_publicas), 1);
-- Bloquear
select public.bloquear_tutor((select id from public.tutorias_publicas limit 1));
select pg_temp.debe_ser('quien bloquea ya no la ve', (select count(*) from public.tutorias_publicas), 0);
select pg_temp.debe_ser('y ve a quién bloqueó', (select count(*) from public.tutores_bloqueados() where nombre = 'Tuti Uno'), 1);
select pg_temp.debe_fallar('no ve el id de quien bloqueó', $$select tutor_id from public.tutorias_bloqueos$$);
select pg_temp.debe_ser('puede desbloquear', pg_temp.filas($q$delete from public.tutorias_bloqueos$q$), 1);
select pg_temp.debe_ser('y vuelve a verla', (select count(*) from public.tutorias_publicas), 1);
reset role;
-- El CEQ la saca y la dueña no la puede editar
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.moderar_tutoria((select id from public.tutorias_para_moderar('publicadas') limit 1), 'quitar', 'No cumple');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a1');
select pg_temp.debe_fallar('una publicación quitada no se edita', $$update public.tutorias set descripcion = 'otra' where usuario_id = auth.uid()$$);
select pg_temp.debe_ser('una publicación quitada no se borra para volver a publicarla', pg_temp.filas($q$delete from public.tutorias where usuario_id = auth.uid()$q$), 0);
select pg_temp.debe_ser('veo el motivo de la baja', (select count(*) from public.tutorias where moderacion = 'quitada' and motivo_quitada = 'No cumple'), 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a2');
select pg_temp.debe_ser('nadie más la ve quitada', (select count(*) from public.tutorias_publicas), 0);
reset role;
-- Pausa propia y borrado de cuenta
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.moderar_tutoria((select id from public.tutorias_para_moderar('quitadas') limit 1), 'aprobar');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a2');
select pg_temp.debe_ser('el CEQ la vuelve a publicar y se ve', (select count(*) from public.tutorias_publicas), 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a1');
update public.tutorias set pausada = true where usuario_id = auth.uid();
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007a2');
select pg_temp.debe_ser('en pausa no se ve', (select count(*) from public.tutorias_publicas), 0);
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000007a1';
select pg_temp.debe_ser('al eliminar la cuenta se borra la publicación y sus reportes', (select count(*) from public.tutorias) + (select count(*) from public.tutorias_reportes), 0);
delete from auth.users where id in ('00000000-0000-0000-0000-0000000007a2', '00000000-0000-0000-0000-0000000007a3', '00000000-0000-0000-0000-0000000007a4');

-- Tutorías: borrar y volver a publicar no borra los reportes; se puede volver a reportar tras una resolución.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007b1', 'tutb1@ejemplo.com', '{"full_name":"B Uno"}'),
  ('00000000-0000-0000-0000-0000000007b2', 'tutb2@ejemplo.com', '{"full_name":"B Dos"}'),
  ('00000000-0000-0000-0000-0000000007b3', 'tutb3@ejemplo.com', '{"full_name":"B Tres"}'),
  ('00000000-0000-0000-0000-0000000007b4', 'tutb4@ejemplo.com', '{"full_name":"B Cuatro"}');
select pg_temp.como('00000000-0000-0000-0000-0000000007b1');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('B Uno', array['Física I'], 'virtual', '595981123456');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007b2');
select public.reportar_tutoria((select id from public.tutorias_publicas where not es_mia limit 1), 'spam');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007b3');
select public.reportar_tutoria((select id from public.tutorias_publicas where not es_mia limit 1), 'spam');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007b1');
select pg_temp.debe_ser('con reportes abiertos puede borrar su publicación', pg_temp.filas($q$delete from public.tutorias where usuario_id = auth.uid()$q$), 1);
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('B Uno', array['Física I'], 'virtual', '595981123456');
reset role;
select pg_temp.debe_ser('los 2 reportes siguen abiertos y pasan a la nueva', (select count(*) from public.tutorias_reportes r join public.tutorias t on t.id = r.tutoria_id where not r.resuelto and t.usuario_id = '00000000-0000-0000-0000-0000000007b1'), 2);
select pg_temp.como('00000000-0000-0000-0000-0000000007b4');
select public.reportar_tutoria((select id from public.tutorias_publicas where not es_mia and nombre = 'B Uno'), 'spam');
select pg_temp.debe_ser('con el tercer reporte sigue visible aunque se haya vuelto a publicar', (select count(*) from public.tutorias_publicas where nombre = 'B Uno'), 1);
reset role;
select pg_temp.debe_ser('y los 3 reportes quedan en el panel', (select count(*) from public.tutorias_reportes where not resuelto and usuario_id is not null and tutor_id = '00000000-0000-0000-0000-0000000007b1'), 3);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.moderar_tutoria((select id from public.tutorias_para_moderar('revisar') where nombre = 'B Uno'), 'aprobar');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000007b2');
select pg_temp.debe_ser('tras la resolución se puede volver a reportar', (select count(public.reportar_tutoria((select id from public.tutorias_publicas where not es_mia and nombre = 'B Uno'), 'ofensivo'))), 1);
reset role;
select pg_temp.debe_ser('y el nuevo reporte queda abierto', (select count(*) from public.tutorias_reportes where not resuelto and usuario_id = '00000000-0000-0000-0000-0000000007b2'), 1);
delete from auth.users where id in ('00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007b2', '00000000-0000-0000-0000-0000000007b3', '00000000-0000-0000-0000-0000000007b4');
select pg_temp.debe_ser('al eliminar la cuenta de la publicada se borran sus reportes', (select count(*) from public.tutorias_reportes), 0);

-- Reportes falsos, vetos y apelación (20261231080000) -----------------
-- Falla, y por el motivo que tiene que ser.
create function pg_temp.debe_decir(nombre text, q text, dice text) returns void language plpgsql as $f$
declare m text;
begin
  begin
    execute q;
  exception when others then m := sqlerrm;
  end;
  if m is null or m not like '%' || dice || '%' then raise exception 'FALLÓ: % (dijo: %)', nombre, coalesce(m, 'nada, pasó'); end if;
end $f$;
grant execute on function pg_temp.debe_decir(text, text, text) to authenticated;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008a1', 'tutora@ejemplo.com', '{"full_name":"Tutora"}'),
  ('00000000-0000-0000-0000-0000000008a2', 'falso@gmail.com', '{"full_name":"Reporta Falso"}'),
  ('00000000-0000-0000-0000-0000000008a3', 'otra@ejemplo.com', '{"full_name":"Otra"}'),
  ('00000000-0000-0000-0000-0000000008ad', 'admin2@ejemplo.com', '{"full_name":"Admin Dos"}');
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-0000000008ad';
delete from public.notificaciones;
select pg_temp.como('00000000-0000-0000-0000-0000000008a1');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('CEQ Oficial', array['Física I'], 'virtual', '595981123456');
reset role;
-- M4: el número no viene en la lista; se pide de a uno y con tope.
select pg_temp.debe_ser('la vista no trae el número', (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'tutorias_publicas' and column_name = 'whatsapp'), 0);
select pg_temp.como(null);
select pg_temp.debe_fallar('anon no pide números', $$select public.whatsapp_de_tutoria('00000000-0000-0000-0000-0000000008a1')$$);
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_ser('pide el número de una', (select count(*) from public.whatsapp_de_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial')) w where w = '595981123456'), 1);
select count(public.whatsapp_de_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'))) from generate_series(1, 39);
select pg_temp.debe_fallar('el número 41 del día no sale', $$select public.whatsapp_de_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'))$$);
select pg_temp.debe_fallar('nadie lee cuántos números pidió otro', 'select * from public.tutorias_numeros_pedidos');
reset role;
update public.tutorias_numeros_pedidos set dia = dia - 1;
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_ser('al otro día puede pedir de nuevo', (select count(*) from public.whatsapp_de_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial')) w where w is not null), 1);
reset role;
-- M5: el primer reporte abierto avisa a la administración; el segundo no.
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'spam', 'mentira');
reset role;
select pg_temp.debe_ser('avisa a cada admin', (select count(*) from public.notificaciones where ruta = '/admin/tutorias'), (select count(*) from public.perfiles where rol = 'admin'));
select pg_temp.debe_ser('sin lo que escribió la persona', (select count(*) from public.notificaciones where cuerpo ilike '%mentira%' or titulo ilike '%mentira%'), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'ofensivo');
select pg_temp.debe_fallar('quien no es del CEQ no ve quién reportó', $$select * from public.reportes_de_tutoria((select id from public.tutorias_publicas limit 1))$$);
select pg_temp.debe_decir('no veta', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a2', 'porque se me antoja', gen_random_uuid())$$, 'Solo el CEQ');
select pg_temp.debe_fallar('no ve los vetos', $$select * from public.vetos_para_panel()$$);
select pg_temp.debe_fallar('no lee la tabla de vetos', 'select * from public.vetos');
select pg_temp.debe_fallar('no llama a la huella', $$select public.huella_correo('a@b.com')$$);
select pg_temp.debe_fallar('no lee la clave', 'select * from public.clave_huellas');
select pg_temp.debe_fallar('no manda avisos a la administración', $$select public.avisar_administracion('a', 'b', '/admin', null)$$);
select pg_temp.debe_fallar('no se marca a sí mismo', $$update public.perfiles set vetado = true where id = auth.uid()$$);
reset role;
select pg_temp.debe_ser('el segundo reporte no vuelve a avisar', (select count(*) from public.notificaciones where ruta = '/admin/tutorias'), (select count(*) from public.perfiles where rol = 'admin'));
select pg_temp.como('00000000-0000-0000-0000-0000000008a1');
select pg_temp.debe_fallar('la persona reportada no ve quién la reportó', $$select * from public.reportes_de_tutoria((select id from public.tutorias where usuario_id = auth.uid()))$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el panel dice de qué cuenta es', (select count(*) from public.tutorias_para_moderar() where nombre = 'CEQ Oficial' and cuenta_nombre = 'Tutora' and cuenta_correo = 'tutora@ejemplo.com' and not sacada_antes), 1);
select pg_temp.debe_ser('y quién hizo cada reporte', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo in ('falso@gmail.com', 'otra@ejemplo.com') and hechos = 1 and desestimados = 0), 2);
select public.moderar_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial'), 'aprobar');
select pg_temp.debe_ser('al mantenerla, el reporte cuenta como desestimado y se sigue viendo', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where resuelto and resultado = 'mantenida' and desestimados = 1), 2);
-- Vetar
select pg_temp.debe_decir('sin motivo no hay veto', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a2', '   ', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'falso@gmail.com'))$$, 'Escribí el motivo');
select pg_temp.debe_decir('sin un reporte no hay veto', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a2', 'motivo de prueba', null)$$, 'No encontramos ese reporte');
select pg_temp.debe_decir('ni con el reporte de otra persona', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a3', 'motivo de prueba', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'falso@gmail.com'))$$, 'No encontramos ese reporte');
select pg_temp.debe_fallar('ni un admin cambia la marca a mano', $$update public.perfiles set vetado = true where id = '00000000-0000-0000-0000-0000000008a2'$$);
reset role;
insert into public.dispositivos (token, usuario_id) values ('ExponentPushToken[vetado1234567890]', '00000000-0000-0000-0000-0000000008a2');
insert into public.eventos (usuario_id, titulo, fecha) values ('00000000-0000-0000-0000-0000000008a2', 'Parcial', now());
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Falso', array['Física I'], 'virtual', '595981123457');
insert into public.sugerencias (texto) values ('Una sugerencia de antes');
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a2', 'Reportó en falso una tutoría', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'falso@gmail.com'));
select pg_temp.debe_decir('no se veta dos veces', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a2', 'motivo de prueba', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'falso@gmail.com'))$$, 'ya está suspendida');
select pg_temp.debe_fallar('una cuenta vetada no pasa a admin', $$select public.cambiar_rol('00000000-0000-0000-0000-0000000008a2', 'admin')$$);
select pg_temp.debe_ser('queda quién, cuándo y por qué', (select count(*) from public.vetos_para_panel() where correo = 'falso@gmail.com' and vetado_por = 'Admin' and motivo = 'Reportó en falso una tutoría' and created_at is not null), 1);
select pg_temp.debe_fallar('ni un admin lee la tabla directo', 'select * from public.vetos');
reset role;
select pg_temp.debe_ser('deja de recibir notificaciones', (select count(*) from public.dispositivos where usuario_id = '00000000-0000-0000-0000-0000000008a2'), 0);
select pg_temp.debe_ser('el veto queda atado al reporte', (select count(*) from public.vetos where reporte_id is not null), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_ser('la publicación de la cuenta vetada no se ve', (select count(*) from public.tutorias_publicas where nombre = 'Falso'), 0);
reset role;
-- La persona vetada, contra TODAS las tablas: no lee ni cambia nada, salvo su perfil y su celular.
create function pg_temp.probar_vetado() returns void language plpgsql as $f$
declare t text; n bigint;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    if not exists (select 1 from pg_policy p where p.polrelid = ('public.' || quote_ident(t))::regclass and p.polname = 'vetados no entran' and not p.polpermissive) and t <> 'dispositivos' then
      raise exception 'FALLÓ: la tabla % no frena a las cuentas vetadas: correr frenar_vetados_en_tablas() en su migración', t;
    end if;
    if not exists (select 1 from pg_trigger g where g.tgrelid = ('public.' || quote_ident(t))::regclass and g.tgname = 'frenar_vetado') and t not in ('vetos', 'socios') then
      raise exception 'FALLÓ: la tabla % no tiene el disparador frenar_vetado', t;
    end if;
    continue when t in ('perfiles', 'dispositivos') or not has_table_privilege('authenticated', 'public.' || quote_ident(t), 'select');
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FALLÓ: la cuenta vetada lee % filas de %', n, t; end if;
  end loop;
end $f$;
grant execute on function pg_temp.probar_vetado() to authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
select pg_temp.probar_vetado();
select pg_temp.debe_ser('lee solo su perfil, con la marca', (select count(*) from public.perfiles where vetado), 1);
select pg_temp.debe_ser('ve el motivo, no quién la vetó', (select count(*) from public.mi_veto() where motivo = 'Reportó en falso una tutoría' and apelada_en is null), 1);
select pg_temp.debe_ser('no ve tutorías', (select count(*) from public.tutorias_publicas), 0);
select pg_temp.debe_fallar('no se saca la marca', $$update public.perfiles set vetado = false where id = auth.uid()$$);
select pg_temp.debe_ser('su perfil queda igual', (select count(*) from public.perfiles where vetado), 1);
select pg_temp.debe_fallar('no cambia su nombre', $$update public.perfiles set nombre = 'Otro nombre' where id = auth.uid()$$);
select pg_temp.debe_fallar('no manda sugerencias', $$insert into public.sugerencias (texto) values ('Hola de nuevo')$$);
select pg_temp.debe_fallar('no reporta', $$select public.reportar_tutoria((select id from public.tutorias limit 1), 'spam')$$);
select pg_temp.debe_fallar('no vota', $$select public.votar('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.debe_fallar('no registra un celular', $$select public.registrar_dispositivo('ExponentPushToken[vetado1234567890]', 'android')$$);
select pg_temp.debe_fallar('no resuelve su propio veto', $$select public.resolver_veto(gen_random_uuid(), true)$$);
select pg_temp.debe_ser('al cerrar sesión puede borrar su celular (no falla)', pg_temp.filas($q$delete from public.dispositivos where token = 'x'$q$), 0);
reset role;
select pg_temp.debe_ser('Curie no le da turno', (select count(*) from public.asistente_turno('00000000-0000-0000-0000-0000000008a2') r where r = 'desactivado'), 1);
-- Un validador vetado deja de validar. (Como dueño de la base y sin sesión: si no, el freno también corta la preparación.)
select set_config('request.jwt.claim.sub', '', false);
update public.perfiles set rol = 'validador' where id = '00000000-0000-0000-0000-0000000008a2';
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
select pg_temp.debe_ser('un validador vetado no valida', public.es_validador()::int, 0);
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.perfiles set rol = 'estudiante' where id = '00000000-0000-0000-0000-0000000008a2';
-- Apelar
delete from public.notificaciones;
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_fallar('quien no está vetado no apela', $$select public.apelar_veto('Quiero apelar igual')$$);
select pg_temp.debe_ser('y no ve ningún veto', (select count(*) from public.mi_veto()), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
select pg_temp.debe_fallar('apelación vacía', $$select public.apelar_veto('  no  ')$$);
select public.apelar_veto('No fue a propósito, me confundí de publicación.');
select pg_temp.debe_fallar('se apela una sola vez', $$select public.apelar_veto('Otra vez, por favor revisen.')$$);
reset role;
select pg_temp.debe_ser('la apelación avisa a la administración', (select count(*) from public.notificaciones where ruta = '/admin/vetos'), (select count(*) from public.perfiles where rol = 'admin'));
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select pg_temp.debe_ser('hay una apelación por revisar', public.apelaciones_por_revisar(), 1);
select pg_temp.debe_fallar('contestar sin texto', $$select public.resolver_veto((select id from public.vetos_para_panel()), false, ' ')$$);
select public.resolver_veto((select id from public.vetos_para_panel()), false, 'Lo revisamos y se mantiene.');
select pg_temp.debe_ser('ya no queda por revisar', public.apelaciones_por_revisar(), 0);
select pg_temp.debe_fallar('no se contesta dos veces', $$select public.resolver_veto((select id from public.vetos_para_panel()), false, 'Otra respuesta')$$);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000008a2');
select pg_temp.debe_ser('lee la respuesta', (select count(*) from public.mi_veto() where respuesta = 'Lo revisamos y se mantiene.' and respondida_en is not null), 1);
-- Elimina la cuenta y vuelve con el mismo buzón escrito distinto: el veto la sigue y no puede apelar de nuevo.
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('la cuenta vetada se pudo eliminar', (select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000008a2') + (select count(*) from public.eventos where usuario_id = '00000000-0000-0000-0000-0000000008a2'), 0);
select pg_temp.debe_ser('queda el veto sin cuenta y sin lo que escribió', (select count(*) from public.vetos where usuario_id is null and apelacion is null and apelada_en is not null and huella is not null), 1);
select pg_temp.debe_ser('la huella no es el correo', (select count(*) from public.vetos where huella like '%falso%' or char_length(huella) <> 64), 0);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008a4', 'Fal.so+2@googlemail.com'), ('00000000-0000-0000-0000-0000000008a5', 'falso@ejemplo.com');
select pg_temp.debe_ser('vuelve vetada; otro correo, no', (select count(*) from public.perfiles where vetado and id in ('00000000-0000-0000-0000-0000000008a4', '00000000-0000-0000-0000-0000000008a5')), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000008a4');
select pg_temp.debe_ser('y ve su motivo', (select count(*) from public.mi_veto() where motivo = 'Reportó en falso una tutoría'), 1);
select pg_temp.debe_fallar('no apela de nuevo', $$select public.apelar_veto('Soy yo otra vez, por favor.')$$);
reset role;
-- Levantar
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.resolver_veto((select id from public.vetos_para_panel()), true);
select pg_temp.debe_ser('queda en levantados, con quién lo levantó', (select count(*) from public.vetos_para_panel('levantados') where levantado_por = 'Admin Dos' and vetado_por = 'Admin'), 1);
select pg_temp.debe_ser('ya no está activo', (select count(*) from public.vetos_para_panel()), 0);
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000008a4');
insert into public.sugerencias (texto) values ('Gracias por revisar');
select pg_temp.debe_ser('vuelve a usar la app', (select count(*) from public.sugerencias), 1);
select pg_temp.debe_ser('y no ve ningún veto', (select count(*) from public.mi_veto()), 0);
select public.eliminar_mi_cuenta();
reset role;
select pg_temp.debe_ser('eliminada la cuenta, el veto levantado se borra', (select count(*) from public.vetos), 0);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008a6', 'falso@gmail.com');
select pg_temp.debe_ser('y ya no la sigue', (select count(*) from public.perfiles where vetado), 0);
-- Eliminó la cuenta con la apelación sin responder: puede apelar de nuevo. Y levantar un veto sin cuenta lo borra.
select pg_temp.como('00000000-0000-0000-0000-0000000008a6');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'spam');
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a6', 'Motivo de prueba', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'falso@gmail.com'));
select pg_temp.como('00000000-0000-0000-0000-0000000008a6');
select public.apelar_veto('Primera apelación.');
select public.eliminar_mi_cuenta();
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008a7', 'falso@gmail.com');
select pg_temp.como('00000000-0000-0000-0000-0000000008a7');
select public.apelar_veto('Segunda apelación, la otra no se respondió.');
select public.eliminar_mi_cuenta();
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.resolver_veto((select id from public.vetos_para_panel() where correo is null), true);
reset role;
select pg_temp.debe_ser('levantar un veto sin cuenta no deja nada guardado', (select count(*) from public.vetos), 0);
-- M6: publicación sacada, cuenta eliminada y vuelta con el mismo correo: espera la revisión del CEQ.
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.moderar_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial'), 'quitar', 'No es del CEQ');
select pg_temp.como('00000000-0000-0000-0000-0000000008a1');
select public.eliminar_mi_cuenta();
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000008a8', 'Tutora@ejemplo.com', '{"full_name":"Tutora"}');
select pg_temp.como('00000000-0000-0000-0000-0000000008a8');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('CEQ Oficial', array['Física I'], 'virtual', '595981123456');
select pg_temp.debe_ser('queda pendiente', (select count(*) from public.tutorias where moderacion = 'pendiente'), 1);
delete from public.tutorias where usuario_id = auth.uid();
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('CEQ Oficial', array['Física I'], 'virtual', '595981123456');
select pg_temp.debe_ser('borrarla y volver a publicar no la saltea', (select count(*) from public.tutorias where moderacion = 'pendiente'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_ser('nadie más la ve', (select count(*) from public.tutorias_publicas where nombre = 'CEQ Oficial'), 0);
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Otra', array['Física I'], 'virtual', '595981123458');
select pg_temp.debe_ser('las demás siguen saliendo directo', (select count(*) from public.tutorias where moderacion = 'aprobada'), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select pg_temp.debe_ser('el panel avisa que ya le sacaron una', (select count(*) from public.tutorias_para_moderar() where sacada_antes and moderacion = 'pendiente'), 1);
select public.moderar_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial'), 'aprobar');
select pg_temp.debe_ser('al aprobarla vuelve la confianza', (select count(*) from public.tutorias_para_moderar('publicadas') where nombre = 'CEQ Oficial' and not sacada_antes), 1);
reset role;
-- T1: a quien administra también lo pueden reportar. No le avisa, no ve quién fue, no lo resuelve y no lo suspende.
delete from public.notificaciones;
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Del Admin', array['Física I'], 'virtual', '595981123459');
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'Del Admin'), 'datos_falsos', 'contra el admin');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'spam');
reset role;
select set_config('prueba.reporte', (select id::text from public.tutorias_reportes where detalle = 'contra el admin'), false);
select pg_temp.debe_ser('a la persona reportada no le llega el aviso, aunque administre', (select count(*) from public.notificaciones where usuario_id = '00000000-0000-0000-0000-0000000008ad' and ruta = '/admin/tutorias'), 1);
select pg_temp.debe_ser('a los demás sí', (select count(*) from public.notificaciones where usuario_id <> '00000000-0000-0000-0000-0000000008ad' and ruta = '/admin/tutorias'), 2 * (select count(*) from public.perfiles where rol = 'admin') - 2);
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select pg_temp.debe_ser('no ve quién lo reportó', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'Del Admin'))), 0);
select pg_temp.debe_ser('ni leyendo la tabla', (select count(*) from public.tutorias_reportes where detalle = 'contra el admin' or tutor_id = auth.uid()), 0);
select pg_temp.debe_ser('los demás reportes los sigue leyendo', (select count(*) from public.tutorias_reportes where usuario_id = '00000000-0000-0000-0000-0000000008a3'), 1);
select pg_temp.debe_ser('el total de esa persona no lo delata', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'otra@ejemplo.com' and hechos = 1), 1);
select pg_temp.debe_ser('ve la suya marcada, sin decirle que la reportaron', (select count(*) from public.tutorias_para_moderar('publicadas') where nombre = 'Del Admin' and es_mia and not sin_revisor and reportes = 0), 1);
select pg_temp.debe_ser('no le queda por revisar', (select count(*) from public.tutorias_para_moderar() where es_mia), 0);
select pg_temp.debe_ser('y el número coincide con la lista', public.tutorias_por_revisar(), (select count(*) from public.tutorias_para_moderar()));
select pg_temp.debe_decir('no la mantiene', $$select public.moderar_tutoria((select id from public.tutorias where nombre = 'Del Admin'), 'aprobar')$$, 'Es tu publicación');
select pg_temp.debe_decir('no suspende a quien lo reportó, y el mensaje no lo confirma', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a3', 'motivo de prueba', current_setting('prueba.reporte')::uuid)$$, 'No encontramos ese reporte');
select pg_temp.debe_decir('dice lo mismo con uno que no existe', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a3', 'motivo de prueba', gen_random_uuid())$$, 'No encontramos ese reporte');
-- Es la única persona con administración: el panel se lo dice, pero sigue sin ver quién ni poder resolverlo.
reset role;
select set_config('request.jwt.claim.sub', '', false);
create temp table otros_admins as select id from public.perfiles where rol = 'admin' and id <> '00000000-0000-0000-0000-0000000008ad';
update public.perfiles set rol = 'estudiante' where id in (select id from otros_admins);
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select pg_temp.debe_ser('sin nadie más, el panel dice que está reportada', (select count(*) from public.tutorias_para_moderar() where es_mia and sin_revisor and reportes = 1), 1);
select pg_temp.debe_ser('pero no quién fue', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'Del Admin'))), 0);
select pg_temp.debe_decir('ni la resuelve', $$select public.moderar_tutoria((select id from public.tutorias where nombre = 'Del Admin'), 'aprobar')$$, 'Es tu publicación');
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.perfiles set rol = 'admin' where id in (select id from otros_admins);
-- La resuelve otra persona, que sí ve todo.
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('otra persona del CEQ ve quién fue', (select count(*) from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'Del Admin')) where cuenta_correo = 'otra@ejemplo.com' and hechos = 2), 1);
select public.moderar_tutoria((select id from public.tutorias where nombre = 'Del Admin'), 'quitar', 'Datos falsos');
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select pg_temp.debe_ser('sacada, no la borra', pg_temp.filas($q$delete from public.tutorias where nombre = 'Del Admin'$q$), 0);
update public.tutorias set moderacion = 'aprobada' where nombre = 'Del Admin';
select pg_temp.debe_ser('ni la vuelve a publicar a mano', (select count(*) from public.tutorias where nombre = 'Del Admin' and moderacion = 'quitada'), 1);
select pg_temp.debe_ser('las de otras personas sí las borra', pg_temp.filas($q$delete from public.tutorias where nombre = 'Otra'$q$), 1);
reset role;
-- Suspender a quien publicó, y que toda suspensión termine sola al semestre.
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000008b1', 'mala@ejemplo.com', '{"full_name":"Tutor Falso"}');
select pg_temp.como('00000000-0000-0000-0000-0000000008b1');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Mala', array['Física I'], 'virtual', '595981123460');
select pg_temp.debe_decir('una cuenta común no suspende a un tutor', $$select public.vetar_tutor((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'motivo de prueba')$$, 'Solo el CEQ');
select pg_temp.debe_fallar('ni llama a la función interna', $$select public.poner_veto('00000000-0000-0000-0000-0000000008a3', 'motivo de prueba', null)$$);
select pg_temp.debe_fallar('ni termina suspensiones', $$select public.terminar_vetos()$$);
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'Mala'), 'datos_falsos', 'es mi número');
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.reportar_tutoria((select id from public.tutorias_publicas where nombre = 'CEQ Oficial'), 'otro');
select pg_temp.debe_decir('un admin no se suspende por un reporte suyo', $$select public.vetar_cuenta(auth.uid(), 'motivo de prueba', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'admin2@ejemplo.com'))$$, 'tu propia cuenta');
select pg_temp.debe_decir('ni por su publicación', $$select public.vetar_tutor((select id from public.tutorias where nombre = 'Del Admin'), 'motivo de prueba')$$, 'tu propia cuenta');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('el panel dice cuáles son de administración', (select count(*) from public.tutorias_para_moderar('quitadas') where nombre = 'Del Admin' and cuenta_admin and not es_mia), 1);
select pg_temp.debe_decir('no se suspende a otro admin por su reporte', $$select public.vetar_cuenta('00000000-0000-0000-0000-0000000008ad', 'motivo de prueba', (select id from public.reportes_de_tutoria((select id from public.tutorias where nombre = 'CEQ Oficial')) where cuenta_correo = 'admin2@ejemplo.com'))$$, 'cuenta de administración');
select pg_temp.debe_decir('ni por su publicación', $$select public.vetar_tutor((select id from public.tutorias where nombre = 'Del Admin'), 'motivo de prueba')$$, 'cuenta de administración');
select pg_temp.debe_decir('sin motivo no se suspende al tutor', $$select public.vetar_tutor((select id from public.tutorias where nombre = 'Mala'), ' no ')$$, 'Escribí el motivo');
select pg_temp.debe_ser('y su publicación sigue', (select count(*) from public.tutorias where nombre = 'Mala' and moderacion = 'aprobada'), 1);
select public.vetar_tutor((select id from public.tutorias where nombre = 'Mala'), 'Usó un número que no es suyo');
select pg_temp.debe_ser('se saca la publicación', (select count(*) from public.tutorias where nombre = 'Mala' and moderacion = 'quitada'), 1);
select pg_temp.debe_ser('y se cierran sus reportes', (select count(*) from public.tutorias_reportes where detalle = 'es mi número' and resuelto and resultado = 'quitada'), 1);
select pg_temp.debe_ser('el panel dice hasta cuándo: seis meses', (select count(*) from public.vetos_para_panel() where correo = 'mala@ejemplo.com' and hasta = ((now() at time zone 'America/Asuncion')::date + interval '6 months')::date and not terminado), 1);
select pg_temp.debe_decir('no se suspende dos veces', $$select public.vetar_tutor((select id from public.tutorias where nombre = 'Mala'), 'motivo de prueba')$$, 'ya está suspendida');
select pg_temp.como('00000000-0000-0000-0000-0000000008b1');
select pg_temp.debe_ser('el tutor ve el motivo y hasta cuándo', (select count(*) from public.mi_veto() where motivo = 'Usó un número que no es suyo' and hasta = ((now() at time zone 'America/Asuncion')::date + interval '6 months')::date), 1);
select pg_temp.probar_vetado();
select public.apelar_veto('El número es de mi hermana y me lo presta.');
-- Elimina la cuenta y vuelve: la misma fecha, no seis meses de nuevo.
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.vetos set hasta = (now() at time zone 'America/Asuncion')::date + 40;
select pg_temp.como('00000000-0000-0000-0000-0000000008b1');
select public.eliminar_mi_cuenta();
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008b2', 'Mala+otra@ejemplo.com');
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
select pg_temp.debe_ser('vuelve suspendida hasta la misma fecha', (select count(*) from public.mi_veto() where hasta = (now() at time zone 'America/Asuncion')::date + 40), 1);
select public.apelar_veto('Sigo pidiendo que lo revisen.');
-- El último día todavía no entra; al otro, sí, sin que corra nada ni abra la app nueva.
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.vetos set hasta = (now() at time zone 'America/Asuncion')::date + 1;
select public.terminar_vetos();
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
select pg_temp.debe_fallar('el día antes sigue frenada', $$insert into public.sugerencias (texto) values ('Todavía no')$$);
select pg_temp.debe_ser('y con la pantalla de siempre', (select count(*) from public.mi_veto()), 1);
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.vetos set hasta = (now() at time zone 'America/Asuncion')::date;
select pg_temp.debe_ser('la marca vieja sigue puesta', (select count(*) from public.perfiles where vetado), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
select pg_temp.debe_ser('llegado el día, no está suspendida', public.es_vetado()::int, 0);
insert into public.sugerencias (texto) values ('Ya volví');
select pg_temp.debe_ser('y puede usar la app', (select count(*) from public.sugerencias where texto = 'Ya volví'), 1);
select pg_temp.debe_decir('ya no hay nada que apelar', $$select public.apelar_veto('Una apelación tarde')$$, 'no está suspendida');
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('ni por revisar', public.apelaciones_por_revisar(), 0);
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
select pg_temp.debe_ser('al abrir la app ya no ve la suspensión', (select count(*) from public.mi_veto()), 0);
select pg_temp.debe_ser('y se le saca la marca', (select count(*) from public.perfiles where id = auth.uid() and not vetado), 1);
reset role;
select pg_temp.debe_ser('se borró la huella', (select count(*) from public.vetos where huella is null and levantado_en is not null), 1);
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select pg_temp.debe_ser('en el panel figura como terminada', (select count(*) from public.vetos_para_panel('levantados') where terminado and levantado_por is null), 1);
select pg_temp.debe_decir('y no se puede resolver', $$select public.resolver_veto((select id from public.vetos_para_panel('levantados') limit 1), true)$$, 'ya no está activa');
-- Vuelve a publicar: espera la aprobación del CEQ, como toda publicación sacada.
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
insert into public.tutorias (nombre, materias, modalidad, whatsapp) values ('Mala de vuelta', array['Física I'], 'virtual', '595981123461');
select pg_temp.debe_ser('la nueva publicación espera', (select count(*) from public.tutorias where nombre = 'Mala de vuelta' and moderacion = 'pendiente'), 1);
-- Se la puede suspender de nuevo. Con la cuenta eliminada, al llegar la fecha se borra todo y el mismo correo entra normal.
select pg_temp.como('00000000-0000-0000-0000-0000000000ad');
select public.vetar_tutor((select id from public.tutorias where nombre = 'Mala de vuelta'), 'Otra vez el mismo número');
select pg_temp.como('00000000-0000-0000-0000-0000000008b2');
select public.eliminar_mi_cuenta();
reset role;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_ser('queda solo la suspensión activa, sin cuenta', (select count(*) from public.vetos where usuario_id is null and huella is not null), 1);
update public.vetos set hasta = (now() at time zone 'America/Asuncion')::date;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008b3', 'mala@ejemplo.com');
select pg_temp.debe_ser('pasada la fecha, el correo entra sin suspensión aunque no corrió la limpieza', (select count(*) from public.perfiles where id = '00000000-0000-0000-0000-0000000008b3' and not vetado), 1);
-- Alguien que sigue suspendido abre la app mientras hay otra vencida: no falla ni toca lo ajeno.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008b4', 'sigue@ejemplo.com');
insert into public.vetos (usuario_id, motivo) values ('00000000-0000-0000-0000-0000000008b4', 'Motivo de prueba');
update public.perfiles set vetado = true where id = '00000000-0000-0000-0000-0000000008b4';
select pg_temp.como('00000000-0000-0000-0000-0000000008b4');
select pg_temp.debe_ser('ve la suya', (select count(*) from public.mi_veto()), 1);
reset role;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_ser('la vencida de otra persona sigue ahí', (select count(*) from public.vetos), 2);
select public.terminar_vetos();
select pg_temp.debe_ser('la limpieza de la noche borra la vencida, con su huella', (select count(*) from public.vetos where usuario_id is null), 0);
select pg_temp.debe_ser('y deja la que sigue', (select count(*) from public.vetos where usuario_id = '00000000-0000-0000-0000-0000000008b4' and levantado_en is null), 1);
delete from auth.users where id in ('00000000-0000-0000-0000-0000000008b3', '00000000-0000-0000-0000-0000000008b4');
delete from public.vetos;
-- Fotos: con el almacenamiento presente, una cuenta vetada no sube archivos pero puede borrar los suyos.
create schema storage;
create table storage.objects (bucket_id text, name text, created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, delete on storage.objects to authenticated;
create policy "prueba: todo" on storage.objects for all to authenticated using (true) with check (true);
\ir ../migrations/20261231080000_vetos_y_reportes.sql
insert into storage.objects (bucket_id, name) values ('carnets', '00000000-0000-0000-0000-0000000008a3/foto.jpg');
select pg_temp.como('00000000-0000-0000-0000-0000000008ad');
select public.vetar_cuenta('00000000-0000-0000-0000-0000000008a3', 'Motivo de prueba', (select id from public.tutorias_reportes where usuario_id = '00000000-0000-0000-0000-0000000008a3' limit 1));
select pg_temp.como('00000000-0000-0000-0000-0000000008a3');
select pg_temp.debe_fallar('vetada no sube fotos', $$insert into storage.objects (bucket_id, name) values ('carnets', 'x.jpg')$$);
select pg_temp.debe_ser('vetada borra las suyas', pg_temp.filas($q$delete from storage.objects where name = '00000000-0000-0000-0000-0000000008a3/foto.jpg'$q$), 1);
reset role;
drop schema storage cascade;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000008a3', '00000000-0000-0000-0000-0000000008a5', '00000000-0000-0000-0000-0000000008a8', '00000000-0000-0000-0000-0000000008ad');
delete from public.vetos;

-- Notificaciones de la versión web (20261231120000) -------------------
reset role; select set_config('request.jwt.claim.sub', '', false);
delete from public.notificaciones; delete from public.envios_push; delete from net._http_response; delete from net.pedidos; delete from public.dispositivos;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000009a1', 'iris@ejemplo.com'), ('00000000-0000-0000-0000-0000000009a2', 'juan@ejemplo.com'), ('00000000-0000-0000-0000-0000000009ad', 'admin9@ejemplo.com');
update public.perfiles set rol = 'admin' where id = '00000000-0000-0000-0000-0000000009ad';
insert into auth.sessions (id, user_id) select ('00000000-0000-0000-0000-0000000005' || right(id::text, 2))::uuid, id from auth.users where id::text like '%0009a_';
-- Entra con su sesión, como en la página: el token dice cuál es.
create function pg_temp.con_sesion(uid uuid, sesion uuid default null) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'session_id', coalesce(sesion, ('00000000-0000-0000-0000-0000000005' || right(uid::text, 2))::uuid))::text, false);
  perform pg_temp.como(uid);
end $$;
-- Más arriba se volvieron a correr migraciones viejas a propósito: la última palabra es de esta.
\ir ../migrations/20261231120000_notificaciones_web.sql
create function pg_temp.navegador(host text, n text) returns text language sql as $$ select 'https://' || host || '/' || n $$;
create function pg_temp.registrar(host text, n text, plataforma text) returns boolean language sql as
  $$ select public.registrar_navegador(pg_temp.navegador(host, n), repeat('B', 87), repeat('a', 22), plataforma) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- La clave: la crea la función una vez, va a Vault y los estudiantes solo ven la pública.
create schema vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$ insert into vault.secrets (name, secret) values (n, s) returning id $$;
create function vault.update_secret(i uuid, s text) returns void language sql as $$ update vault.secrets set secret = s where id = i $$;
select pg_temp.debe_ser('sin la clave no manda nada', public.mandar_notificaciones_web(), 0);
select pg_temp.debe_ser('sin la clave no hay nada para la función', (select count(*) from public.clave_web()), 0);
select public.guardar_clave_web(repeat('P', 87), repeat('x', 60), 'http://funcion/notificaciones-web');
select public.guardar_clave_web(repeat('Q', 87), repeat('y', 60), 'http://otra/notificaciones-web');
select pg_temp.debe_ser('la segunda no pisa a la primera', (select count(*) from public.clave_web() where publica = repeat('P', 87) and privada = repeat('x', 60)), 1);
select pg_temp.debe_ser('la privada no está en ninguna tabla de la app', (select count(*) from public.ajustes_notificaciones_web a where a::text like '%xxxx%'), 0);

select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a1');
select pg_temp.debe_ser('Iris lee la parte pública', (select count(*) from (select public.clave_web_publica() as c) x where c = repeat('P', 87)), 1);
select pg_temp.debe_fallar('Iris no lee la clave', 'select * from public.clave_web()');
select pg_temp.debe_fallar('Iris no cambia la clave', $$select public.guardar_clave_web(repeat('Z', 87), repeat('z', 60), 'http://x/')$$);
select pg_temp.debe_fallar('Iris no lee los ajustes', 'select * from public.ajustes_notificaciones_web');
select pg_temp.debe_fallar('Iris no lee los navegadores', 'select * from public.navegadores');
select pg_temp.debe_fallar('Iris no lee los envíos', 'select * from public.envios_web');
select pg_temp.debe_fallar('Iris no anota directo en la tabla', $$insert into public.navegadores (endpoint, usuario_id, sesion, p256dh, auth, plataforma) values ('https://web.push.apple.com/x', '00000000-0000-0000-0000-0000000009a2', gen_random_uuid(), repeat('B', 87), repeat('a', 22), 'iphone')$$);
select pg_temp.debe_fallar('Iris no manda el cartero de la web', 'select public.mandar_notificaciones_web()');
select pg_temp.debe_fallar('Iris no toma lotes', 'select * from public.tomar_lote_web(gen_random_uuid())');
select pg_temp.debe_fallar('Iris no cierra lotes', $$select public.cerrar_lote_web(gen_random_uuid(), '[]')$$);
select pg_temp.debe_fallar('Iris no pregunta si otra persona tiene la app', $$select public.recibe_por_la_app('00000000-0000-0000-0000-0000000009a2', 'android')$$);
-- Solo direcciones de los servicios de los navegadores: la función hace un pedido ahí.
select pg_temp.debe_fallar('no una dirección cualquiera', $$select pg_temp.registrar('malo.ejemplo.com', 'a', 'iphone')$$);
select pg_temp.debe_fallar('no una que se le parece', $$select pg_temp.registrar('web.push.apple.com.malo.com', 'a', 'iphone')$$);
select pg_temp.debe_fallar('no con usuario adelante', $$select pg_temp.registrar('fcm.googleapis.com@malo.com', 'a', 'android')$$);
select pg_temp.debe_fallar('no con otro puerto', $$select pg_temp.registrar('fcm.googleapis.com:22', 'a', 'android')$$);
select pg_temp.debe_fallar('no http', $$select public.registrar_navegador('http://fcm.googleapis.com/a', repeat('B', 87), repeat('a', 22), 'android')$$);
select pg_temp.debe_fallar('Iris no pregunta por la sesión de otra persona', 'select public.sesion_viva(gen_random_uuid())');
select pg_temp.debe_fallar('ni lista los navegadores', 'select * from public.navegadores_que_reciben()');
select pg_temp.debe_fallar('no una plataforma inventada', $$select pg_temp.registrar('fcm.googleapis.com', 'a', 'heladera')$$);
select pg_temp.debe_ser('Iris activa en su iPhone', pg_temp.registrar('web.push.apple.com', 'iris', 'iphone')::int, 0);
select pg_temp.registrar('web.push.apple.com', 'iris', 'iphone');
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a2');
select pg_temp.debe_ser('Juan activa en Chrome de Android', pg_temp.registrar('fcm.googleapis.com', 'fcm/send/juan', 'android')::int, 0);
select pg_temp.registrar('updates.push.services.mozilla.com', 'wpush/v2/juan', 'android');
select public.quitar_navegador('https://web.push.apple.com/iris');
select pg_temp.como(null);
select pg_temp.debe_fallar('sin sesión no se anota nadie', $$select pg_temp.registrar('fcm.googleapis.com', 'x', 'android')$$);
select pg_temp.debe_fallar('sin sesión no se lee la clave pública', 'select public.clave_web_publica()');
reset role; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_ser('activar dos veces no repite, y Juan no saca el de Iris', (select count(*) from public.navegadores), 3);

-- Un mensaje para todos y un recordatorio de Iris: salen aunque nadie de ellos tenga la app.
insert into public.notificaciones (tipo, titulo, cuerpo, ruta, creada_por) values ('mensaje', 'Para todos', 'Hola', '/ceq', null);
insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, vence_en, creada_por) values ('recordatorio', 'Clase de Iris', 'Empieza 10:00', '/agenda', '00000000-0000-0000-0000-0000000009a1', now() + interval '10 minutes', null);
select pg_temp.debe_ser('antes de que pase el cartero no hay nada', public.mandar_notificaciones_web(), 0);
select public.procesar_notificaciones();
select pg_temp.debe_ser('sale un lote', public.mandar_notificaciones_web(), 1);
select pg_temp.debe_ser('con los cuatro', (select count(*) from public.envios_web where estado = 'pendiente'), 4);
select pg_temp.debe_ser('el pedido lleva solo el número del lote', (select count(*) from net.pedidos where url = 'http://funcion/notificaciones-web' and body = jsonb_build_object('lote', (select min(lote::text) from public.envios_web))), 1);
select pg_temp.debe_ser('el panel cuenta los navegadores', (select destinatarios from public.notificaciones where titulo = 'Para todos' and estado = 'enviada'), 3);
select pg_temp.debe_ser('la segunda pasada no repite', public.mandar_notificaciones_web(), 0);
select pg_temp.debe_ser('un lote inventado no da nada', (select count(*) from public.tomar_lote_web(gen_random_uuid())), 0);
create temp table lote as select lote from public.envios_web limit 1;
create temp table tomado as select t.* from lote, public.tomar_lote_web(lote.lote) t;
select pg_temp.debe_ser('la función recibe los cuatro', (select count(*) from tomado), 4);
select pg_temp.debe_ser('el recordatorio va solo al iPhone de Iris, y vence con la clase', (select count(*) from tomado where titulo = 'Clase de Iris' and endpoint like '%/iris' and ttl between 500 and 600), 1);
select pg_temp.debe_ser('y se entrega una sola vez', (select count(*) from lote, public.tomar_lote_web(lote.lote)), 0);
-- El de Iris llegó; uno de Juan ya no existe; otro hay que probarlo después.
select public.cerrar_lote_web((select lote from lote), (select jsonb_agg(jsonb_build_object('id', id, 'resultado',
  case when endpoint like '%/iris' then 'enviado' when endpoint like '%fcm%' then 'no_existe' else 'despues' end)) from tomado));
select pg_temp.debe_ser('el que no existe se borra', (select count(*) from public.navegadores where endpoint like '%fcm%'), 0);
select pg_temp.debe_ser('los de Iris quedan enviados', (select count(*) from public.envios_web where estado = 'enviado'), 2);
select pg_temp.debe_ser('el otro espera un minuto', public.mandar_notificaciones_web(), 0);
update public.envios_web set desde = now() where estado = 'pendiente';
select pg_temp.debe_ser('y vuelve a salir', public.mandar_notificaciones_web(), 1);
select public.cerrar_lote_web((select lote from lote), '[{"id": 1, "resultado": "no_existe"}]');
select pg_temp.debe_ser('un lote cerrado no se vuelve a cerrar', (select count(*) from public.navegadores), 2);
-- La función no atendió: se prueba con otro lote y a la quinta se deja.
do $$ begin
  for i in 1 .. 4 loop
    update public.envios_web set desde = now() - interval '3 minutes' where estado = 'pendiente';
    perform public.mandar_notificaciones_web();
  end loop;
end $$;
select pg_temp.debe_ser('a la quinta queda en error', (select count(*) from public.envios_web where estado = 'error'), 1);

-- Las preferencias valen también acá, y lo que ya empezó no sale.
update public.perfiles set notif_avisos = false where id = '00000000-0000-0000-0000-0000000009a1';
update public.perfiles set notif_recordatorios = false where id = '00000000-0000-0000-0000-0000000009a2';
delete from public.notificaciones;
insert into public.notificaciones (tipo, titulo, cuerpo, creada_por) values ('mensaje', 'Aviso', 'x', null);
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, creada_por) values ('recordatorio', 'De Juan', 'x', '00000000-0000-0000-0000-0000000009a2', null), ('recordatorio', 'De Iris', 'x', '00000000-0000-0000-0000-0000000009a1', null);
select public.procesar_notificaciones();
update public.notificaciones set vence_en = now() - interval '1 second' where titulo = 'De Iris';
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('solo el aviso a Juan', (select count(*) from public.envios_web), 1);
update public.perfiles set notif_avisos = true, notif_recordatorios = true where id in ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009a2');

-- Con la app de Android en la misma cuenta, a sus navegadores de Android no se les repite. Al iPhone sí le llega.
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a2');
select public.registrar_dispositivo('ExponentPushToken[celuDeJuan09]', 'android');
select pg_temp.debe_ser('se le dice que ya le llega por la app', pg_temp.registrar('fcm.googleapis.com', 'fcm/send/juan', 'android')::int, 1);
select pg_temp.debe_ser('en un iPhone, no', pg_temp.registrar('web.push.apple.com', 'juan', 'iphone')::int, 0);
select pg_temp.como('00000000-0000-0000-0000-0000000009ad');
select pg_temp.debe_ser('el panel cuenta la app, el iPhone de Juan y el de Iris', public.alcance_notificacion(null), 3);
select pg_temp.debe_ser('también en el resumen', (public.resumen_admin() ->> 'celulares')::int, 3);
reset role; select set_config('request.jwt.claim.sub', '', false);
delete from public.notificaciones;
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, creada_por) values ('recordatorio', 'De Juan', 'x', '00000000-0000-0000-0000-0000000009a2', null);
select public.procesar_notificaciones();
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('va por la app y a su iPhone, no a su Chrome', (select count(*) from public.envios_web where endpoint = 'https://web.push.apple.com/juan'), 1);
select pg_temp.debe_ser('una sola vez en cada lado', (select destinatarios from public.notificaciones where titulo = 'De Juan'), 2);

-- El mismo teléfono con otra cuenta: pasa a la nueva, y lo que estaba por salir de la anterior no sale.
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a1');
select pg_temp.registrar('web.push.apple.com', 'juan', 'iphone');
reset role; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_ser('es de Iris', (select count(*) from public.navegadores where endpoint like '%apple.com/juan' and usuario_id = '00000000-0000-0000-0000-0000000009a1'), 1);
select pg_temp.debe_ser('lo de Juan no le llega', (select count(*) from public.envios_web), 0);
-- Salir en la app cierra todas las sesiones: el celular se da de baja y la página no empieza a recibir en su lugar.
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a2');
select pg_temp.registrar('fcm.googleapis.com', 'fcm/send/juan', 'android');
delete from public.dispositivos where usuario_id = '00000000-0000-0000-0000-0000000009a2';
reset role; select set_config('request.jwt.claim.sub', '', false);
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, creada_por) values ('recordatorio', 'Antes de salir', 'x', '00000000-0000-0000-0000-0000000009a2', null);
select public.procesar_notificaciones();
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('con la sesión abierta le llega a la página', (select count(*) from public.envios_web e join public.notificaciones n on n.id = e.notificacion_id where n.titulo = 'Antes de salir' and e.endpoint like '%fcm%'), 1);
delete from auth.sessions where user_id = '00000000-0000-0000-0000-0000000009a2';
select pg_temp.debe_ser('lo que estaba por salir tampoco sale', (select count(*) from public.envios_web e, public.tomar_lote_web(e.lote) t where t.titulo = 'Antes de salir'), 0);
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, creada_por) values ('recordatorio', 'Después de salir', 'x', '00000000-0000-0000-0000-0000000009a2', null);
select pg_temp.como('00000000-0000-0000-0000-0000000009ad');
select pg_temp.debe_ser('el panel ya no lo cuenta (quedan los dos de Iris)', public.alcance_notificacion(null), 2);
reset role; select set_config('request.jwt.claim.sub', '', false);
select public.procesar_notificaciones();
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('después de salir no le llega nada', (select count(*) from public.envios_web e join public.notificaciones n on n.id = e.notificacion_id where n.titulo = 'Después de salir'), 0);
select pg_temp.debe_ser('y no queda ningún navegador suyo', (select count(*) from public.navegadores where usuario_id = '00000000-0000-0000-0000-0000000009a2'), 0);
-- El token sigue valiendo un rato, pero la sesión ya no está (o venció).
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a2');
select pg_temp.debe_fallar('con la sesión cerrada no se vuelve a anotar', $$select pg_temp.registrar('fcm.googleapis.com', 'fcm/send/juan', 'android')$$);
reset role; select set_config('request.jwt.claim.sub', '', false);
insert into auth.sessions (id, user_id, not_after) values ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000009a2', now() - interval '1 minute');
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a2');
select pg_temp.debe_fallar('ni con una vencida', $$select pg_temp.registrar('fcm.googleapis.com', 'fcm/send/juan', 'android')$$);
reset role; select set_config('request.jwt.claim.sub', '', false);
-- Cambiar la contraseña abre otra sesión de la misma cuenta y cierra la anterior: la página se anota con la nueva y sigue.
insert into auth.sessions (id, user_id) values ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000009a1');
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000005b1');
select pg_temp.registrar('web.push.apple.com', 'juan', 'iphone');
reset role; select set_config('request.jwt.claim.sub', '', false);
delete from auth.sessions where id = '00000000-0000-0000-0000-0000000005a1';
insert into public.notificaciones (tipo, titulo, cuerpo, usuario_id, creada_por) values ('recordatorio', 'Con clave nueva', 'x', '00000000-0000-0000-0000-0000000009a1', null);
select public.procesar_notificaciones();
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('con la contraseña cambiada sigue llegando donde se anotó de nuevo', (select count(*) from public.envios_web e join public.notificaciones n on n.id = e.notificacion_id where n.titulo = 'Con clave nueva' and e.endpoint like '%apple.com/juan'), 1);
insert into auth.sessions (id, user_id) values ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000009a1');
-- Lo del panel no va a la página, que no lo tiene.
insert into public.notificaciones (tipo, titulo, cuerpo, ruta, usuario_id, creada_por) values ('mensaje', 'Miralo en el panel', 'x', '/admin/vetos', '00000000-0000-0000-0000-0000000009a1', null);
select public.procesar_notificaciones();
select public.mandar_notificaciones_web();
select pg_temp.debe_ser('lo del panel no sale a la página', (select count(*) from public.envios_web e join public.notificaciones n on n.id = e.notificacion_id where n.ruta like '/admin%'), 0);
-- Cerrar sesión, tope de 10 y suspensión.
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a1');
select public.quitar_navegador('https://web.push.apple.com/juan');
select count(pg_temp.registrar('web.push.apple.com', 'n' || i, 'iphone')) from generate_series(1, 12) i;
reset role; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_ser('hasta 10 por persona', (select count(*) from public.navegadores where usuario_id = '00000000-0000-0000-0000-0000000009a1'), 10);
select pg_temp.debe_ser('se fueron los más viejos', (select count(*) from public.navegadores where endpoint in ('https://web.push.apple.com/iris', 'https://web.push.apple.com/juan')), 0);
insert into public.vetos (usuario_id, motivo) values ('00000000-0000-0000-0000-0000000009a1', 'Motivo de prueba');
update public.perfiles set vetado = true where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.debe_ser('una cuenta suspendida deja de recibir', (select count(*) from public.navegadores where usuario_id = '00000000-0000-0000-0000-0000000009a1'), 0);
select pg_temp.con_sesion('00000000-0000-0000-0000-0000000009a1');
select pg_temp.debe_fallar('y no se vuelve a anotar', $$select pg_temp.registrar('web.push.apple.com', 'iris', 'iphone')$$);
select public.quitar_navegador('https://web.push.apple.com/iris'); -- cerrar sesión sí puede
reset role; select set_config('request.jwt.claim.sub', '', false);
-- Si se pierde la clave de Vault, se crea otra y cada navegador se anota de nuevo.
delete from vault.secrets;
select public.guardar_clave_web(repeat('N', 87), repeat('n', 60), 'http://funcion/notificaciones-web');
select pg_temp.debe_ser('clave nueva, sin navegadores de la vieja', (select count(*) from public.clave_web() where publica = repeat('N', 87)) + (select count(*) from public.navegadores), 1);
delete from auth.users where id in ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-0000000009ad');
delete from public.notificaciones; delete from public.dispositivos; delete from public.ajustes_notificaciones_web; delete from public.vetos;
drop schema vault cascade; select set_config('request.jwt.claims', '', false);

-- Todas las tablas públicas tienen RLS ------------------------------
select pg_temp.debe_ser('tablas sin RLS',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0);

\o
\echo 'Todas las pruebas de seguridad pasaron.'
