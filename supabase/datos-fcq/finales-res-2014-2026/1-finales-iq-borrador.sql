-- Finales de Ingeniería Química, 2.º y 3.er llamado del 2.º semestre 2026.
-- Fuente: planilla publicada el 29/12/2026 en www.qui.una.py (Resolución 2014/2026), planes 2018 y 2026.
-- Queda como BORRADOR: ningún estudiante lo ve ni recibe aviso hasta que alguien toque "Publicar" en el panel.
-- No es una migración: es una carga de datos y no toca el horario viejo. Si ya está cargado, frena sin cambiar nada.
do $carga$
declare
  v_carrera uuid;
  v_horario uuid;
  n integer;
begin
  select id into strict v_carrera from public.carreras where sigla = 'IQ';
  if exists (select 1 from public.horarios_finales where carrera_id = v_carrera and titulo = 'Segundo y tercer llamado, fechas nuevas') then
    raise exception 'Este horario ya está cargado: no se cambió nada.';
  end if;
  insert into public.horarios_finales (carrera_id, titulo, publicado) values (v_carrera, 'Segundo y tercer llamado, fechas nuevas', false) returning id into v_horario;
  insert into public.fechas_finales (horario_id, materia, llamado, fecha, hora, planes, semestre_opuesto)
  select v_horario, x.materia, x.llamado::smallint, x.fecha::date, x.hora::time, x.planes::smallint[], x.opuesto
  from (values
    ('Análisis Industrial', 2, '2027-01-27', '08:00', '{2018}', false),
    ('Laboratorio de Ingeniería Química II', 2, '2027-01-27', '10:00', '{2018}', false),
    ('Laboratorio de Ingeniería Química IV', 2, '2027-01-27', '10:00', '{2018}', false),
    ('Cálculo Numérico', 2, '2027-01-28', '08:00', '{2018}', false),
    ('Diseño Técnico', 2, '2027-01-28', '14:00', '{2018}', false),
    ('Química Orgánica', 2, '2027-01-28', '14:00', '{2018}', true),
    ('Operaciones Unitarias III', 2, '2027-01-29', '08:00', '{2018}', true),
    ('Simulación y Optimización de Procesos', 2, '2027-01-29', '08:00', '{2018}', false),
    ('Cálculo I', 2, '2027-01-29', '14:00', '{2018,2026}', true),
    ('Cálculo II', 2, '2027-01-29', '14:00', '{2018,2026}', false),
    ('Ecuaciones Diferenciales', 2, '2027-01-29', '14:00', '{2018}', true),
    ('Portugués', 2, '2027-01-29', '14:00', '{2018}', false),
    ('Química Inorgánica Avanzada', 2, '2027-01-29', '14:00', '{2018}', true),
    ('Biomasa, Bioproductos y Biocombustibles', 2, '2027-01-29', '16:00', '{2018}', false),
    ('Estadística', 2, '2027-02-01', '08:00', '{2018}', true),
    ('Álgebra Lineal', 2, '2027-02-01', '08:00', '{2018,2026}', false),
    ('Operaciones Unitarias II', 2, '2027-02-01', '09:00', '{2018}', false),
    ('Bioquímica', 2, '2027-02-01', '13:00', '{2018}', true),
    ('Ciencia y Resistencia de los Materiales', 2, '2027-02-01', '14:00', '{2018}', false),
    ('Computación y Algoritmia para Ingeniería', 2, '2027-02-01', '14:00', '{2018,2026}', true),
    ('Ingeniería Bioquímica', 2, '2027-02-01', '14:00', '{2018}', true),
    ('Microbiología Industrial', 2, '2027-02-01', '14:00', '{2018}', false),
    ('Tecnología de los Materiales', 2, '2027-02-01', '14:00', '{2018}', true),
    ('Química General', 2, '2027-02-02', '13:00', '{2018,2026}', true),
    ('Recursos Naturales del Paraguay', 2, '2027-02-02', '13:00', '{2018}', false),
    ('Ingeniería Ambiental', 2, '2027-02-02', '14:00', '{2018}', false),
    ('Inglés Técnico I', 2, '2027-02-02', '14:00', '{2018}', false),
    ('Pasantía', 2, '2027-02-02', '14:00', '{2018}', false),
    ('Legislación Industrial y del Trabajo', 2, '2027-02-03', '08:00', '{2018}', false),
    ('Metodología de la Investigación Científica', 2, '2027-02-03', '08:00', '{2018}', true),
    ('Seminario II', 2, '2027-02-03', '08:00', '{2018}', false),
    ('Técnicas Nucleares', 2, '2027-02-03', '10:00', '{2018}', false),
    ('Termodinámica I', 2, '2027-02-03', '14:00', '{2018}', false),
    ('Balances de Masa y Energía', 2, '2027-02-04', '08:00', '{2018}', true),
    ('Geometría Analítica', 2, '2027-02-04', '08:00', '{2018,2026}', true),
    ('Seminario III', 2, '2027-02-04', '08:00', '{2018}', false),
    ('Física I', 2, '2027-02-04', '09:00', '{2018,2026}', false),
    ('Fenómenos de Transporte I', 2, '2027-02-04', '13:00', '{2018}', false),
    ('Administración', 2, '2027-02-04', '14:00', '{2018}', true),
    ('Química Analítica I', 2, '2027-02-04', '14:00', '{2018}', true),
    ('Química Analítica II', 2, '2027-02-04', '14:00', '{2018}', false),
    ('Ingeniería Económica', 2, '2027-02-05', '09:00', '{2018}', false),
    ('Diseño de Reactores', 2, '2027-02-05', '14:00', '{2018}', false),
    ('Electrotecnia', 2, '2027-02-06', '08:00', '{2018}', true),
    ('Fisicoquímica', 2, '2027-02-08', '08:00', '{2018}', true),
    ('Física II', 2, '2027-02-08', '08:00', '{2018}', true),
    ('Física III', 2, '2027-02-08', '08:00', '{2018}', false),
    ('Química Inorgánica', 2, '2027-02-08', '08:00', '{2018,2026}', false),
    ('Termodinámica II', 2, '2027-02-08', '08:00', '{2018}', false),
    ('Procesos Industriales', 2, '2027-02-08', '09:00', '{2018}', false),
    ('Fenómenos de Transporte III', 2, '2027-02-08', '14:00', '{2018}', false),
    ('Análisis Industrial', 3, '2027-02-10', '08:00', '{2018}', false),
    ('Laboratorio de Ingeniería Química II', 3, '2027-02-10', '10:00', '{2018}', false),
    ('Laboratorio de Ingeniería Química IV', 3, '2027-02-10', '10:00', '{2018}', false),
    ('Cálculo Numérico', 3, '2027-02-11', '08:00', '{2018}', false),
    ('Diseño Técnico', 3, '2027-02-11', '14:00', '{2018}', false),
    ('Química Orgánica', 3, '2027-02-11', '14:00', '{2018}', true),
    ('Operaciones Unitarias III', 3, '2027-02-12', '08:00', '{2018}', true),
    ('Simulación y Optimización de Procesos', 3, '2027-02-12', '08:00', '{2018}', false),
    ('Cálculo I', 3, '2027-02-12', '14:00', '{2018,2026}', true),
    ('Cálculo II', 3, '2027-02-12', '14:00', '{2018,2026}', false),
    ('Ecuaciones Diferenciales', 3, '2027-02-12', '14:00', '{2018}', true),
    ('Portugués', 3, '2027-02-12', '14:00', '{2018}', false),
    ('Química Inorgánica Avanzada', 3, '2027-02-12', '14:00', '{2018}', true),
    ('Biomasa, Bioproductos y Biocombustibles', 3, '2027-02-12', '16:00', '{2018}', false),
    ('Estadística', 3, '2027-02-15', '08:00', '{2018}', true),
    ('Álgebra Lineal', 3, '2027-02-15', '08:00', '{2018,2026}', false),
    ('Operaciones Unitarias II', 3, '2027-02-15', '09:00', '{2018}', false),
    ('Bioquímica', 3, '2027-02-15', '13:00', '{2018}', true),
    ('Ciencia y Resistencia de los Materiales', 3, '2027-02-15', '14:00', '{2018}', false),
    ('Computación y Algoritmia para Ingeniería', 3, '2027-02-15', '14:00', '{2018,2026}', true),
    ('Ingeniería Bioquímica', 3, '2027-02-15', '14:00', '{2018}', true),
    ('Microbiología Industrial', 3, '2027-02-15', '14:00', '{2018}', false),
    ('Tecnología de los Materiales', 3, '2027-02-15', '14:00', '{2018}', true),
    ('Química General', 3, '2027-02-16', '09:00', '{2018,2026}', true),
    ('Recursos Naturales del Paraguay', 3, '2027-02-16', '09:00', '{2018}', false),
    ('Ingeniería Ambiental', 3, '2027-02-16', '14:00', '{2018}', false),
    ('Inglés Técnico I', 3, '2027-02-16', '14:00', '{2018}', false),
    ('Pasantía', 3, '2027-02-16', '14:00', '{2018}', false),
    ('Legislación Industrial y del Trabajo', 3, '2027-02-17', '08:00', '{2018}', false),
    ('Metodología de la Investigación Científica', 3, '2027-02-17', '08:00', '{2018}', true),
    ('Seminario II', 3, '2027-02-17', '08:00', '{2018}', false),
    ('Técnicas Nucleares', 3, '2027-02-17', '10:00', '{2018}', false),
    ('Termodinámica I', 3, '2027-02-17', '14:00', '{2018}', false),
    ('Balances de Masa y Energía', 3, '2027-02-18', '08:00', '{2018}', true),
    ('Geometría Analítica', 3, '2027-02-18', '08:00', '{2018,2026}', true),
    ('Seminario III', 3, '2027-02-18', '08:00', '{2018}', false),
    ('Física I', 3, '2027-02-18', '09:00', '{2018,2026}', false),
    ('Fenómenos de Transporte I', 3, '2027-02-18', '13:00', '{2018}', false),
    ('Administración', 3, '2027-02-18', '14:00', '{2018}', true),
    ('Química Analítica I', 3, '2027-02-18', '14:00', '{2018}', true),
    ('Química Analítica II', 3, '2027-02-18', '14:00', '{2018}', false),
    ('Ingeniería Económica', 3, '2027-02-19', '09:00', '{2018}', false),
    ('Diseño de Reactores', 3, '2027-02-19', '14:00', '{2018}', false),
    ('Electrotecnia', 3, '2027-02-20', '08:00', '{2018}', true),
    ('Fisicoquímica', 3, '2027-02-22', '08:00', '{2018}', true),
    ('Física II', 3, '2027-02-22', '08:00', '{2018}', true),
    ('Física III', 3, '2027-02-22', '08:00', '{2018}', false),
    ('Química Inorgánica', 3, '2027-02-22', '08:00', '{2018,2026}', false),
    ('Termodinámica II', 3, '2027-02-22', '08:00', '{2018}', false),
    ('Procesos Industriales', 3, '2027-02-22', '09:00', '{2018}', false),
    ('Fenómenos de Transporte III', 3, '2027-02-22', '14:00', '{2018}', false)
  ) as x (materia, llamado, fecha, hora, planes, opuesto);
  get diagnostics n = row_count;
  if n <> 102 then raise exception 'Se esperaban 102 fechas y entraron %', n; end if;
  -- Cada materia tiene que existir en la malla de cada uno de sus planes.
  select count(*) into n from public.fechas_finales f cross join unnest(f.planes) a
  where f.horario_id = v_horario and not exists (
    select 1 from public.materias m join public.planes p on p.id = m.plan_id
    where p.carrera_id = v_carrera and p.anio = a and m.nombre = f.materia);
  if n > 0 then raise exception '% fechas tienen una materia que no está en la malla', n; end if;
end $carga$;

-- Comprobación: 102 fechas, 51 del 2.º llamado (27/01 al 08/02) y 51 del 3.º (10/02 al 22/02).
select h.titulo, h.publicado, f.llamado, count(*) as fechas, min(f.fecha) as desde, max(f.fecha) as hasta
from public.horarios_finales h join public.fechas_finales f on f.horario_id = h.id
where h.titulo = 'Segundo y tercer llamado, fechas nuevas' group by 1, 2, 3 order by 3;
