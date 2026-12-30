-- Deshace 1-finales-iq-borrador.sql y 2-calendario.sql. Si el horario nuevo ya se publicó, antes hay que ocultarlo en el panel: si no, frena sin cambiar nada.
do $deshacer$
begin
  if exists (select 1 from public.horarios_finales where titulo = 'Segundo y tercer llamado, fechas nuevas' and publicado
     and carrera_id = (select id from public.carreras where sigla = 'IQ')) then
    raise exception 'Primero ocultá el horario nuevo en el panel: no se cambió nada.';
  end if;
  delete from public.horarios_finales where titulo = 'Segundo y tercer llamado, fechas nuevas' and not publicado
     and carrera_id = (select id from public.carreras where sigla = 'IQ');
  update public.calendario_academico set desde = '2026-12-07', hasta = '2026-12-19', detalle = null
   where clave = '2026-2-final-2' and desde = '2027-01-27';
  update public.calendario_academico set desde = '2027-02-01', hasta = '2027-02-13',
         detalle = 'Fecha a confirmar: la web de la FCQ la publica como 01/02 al 13/02 de 2026.'
   where clave = '2026-2-final-3' and desde = '2027-02-10';
  update public.calendario_academico set detalle = 'Fecha a confirmar: la web de la FCQ la publica como 28/01 al 11/02 de 2026.'
   where clave = '2026-2-final-3-insc' and detalle like 'Fecha a confirmar: los exámenes pasaron%';
  update public.tramites set plazo = replace(plazo, '2.º periodo, exámenes del 27/01 al 09/02 de 2027; 3.er periodo, exámenes del 10/02 al 23/02 de 2027. La inscripción de estos dos se movió y la facultad todavía no publicó las fechas nuevas.', '2.º periodo del 03/12 al 17/12 (exámenes del 07/12 al 19/12); 3.er periodo a fines de enero (ver calendario).') where clave = 'inscripcion-finales';
end $deshacer$;
