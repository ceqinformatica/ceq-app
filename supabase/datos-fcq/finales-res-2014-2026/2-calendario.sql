-- Calendario y guía de trámites: finales del 2.º semestre 2026 con las fechas de la Res. 2014/2026 (29/12/2026).
-- Se ve apenas se corre, sin versión nueva y sin aviso a nadie. No es una migración: es una corrección de datos.
-- Solo cambia las filas que siguen como se cargaron: si alguien las editó en el panel, frena sin cambiar nada.
do $cal$
declare n integer;
begin
  update public.calendario_academico set desde = '2027-01-27', hasta = '2027-02-09', detalle = 'Fecha nueva por la Res. 2014/2026 (antes, del 07/12 al 19/12). La facultad todavía no publicó las fechas nuevas de inscripción.'
   where clave = '2026-2-final-2' and desde = '2026-12-07' and hasta = '2026-12-19';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'El 2.º periodo ya no está como se cargó: no se cambió nada.'; end if;

  update public.calendario_academico set desde = '2027-02-10', hasta = '2027-02-23', detalle = 'Fecha nueva por la Res. 2014/2026 (antes, del 01/02 al 13/02). La facultad todavía no publicó las fechas nuevas de inscripción.'
   where clave = '2026-2-final-3' and desde = '2027-02-01' and hasta = '2027-02-13';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'El 3.er periodo ya no está como se cargó: no se cambió nada.'; end if;

  update public.calendario_academico set detalle = 'Fecha a confirmar: los exámenes pasaron al 10/02 y la facultad todavía no publicó la inscripción nueva.'
   where clave = '2026-2-final-3-insc' and desde = '2027-01-28' and hasta = '2027-02-11';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'La inscripción del 3.er periodo ya no está como se cargó: no se cambió nada.'; end if;

  update public.tramites set plazo = replace(plazo, '2.º periodo del 03/12 al 17/12 (exámenes del 07/12 al 19/12); 3.er periodo a fines de enero (ver calendario).', '2.º periodo, exámenes del 27/01 al 09/02 de 2027; 3.er periodo, exámenes del 10/02 al 23/02 de 2027. La inscripción de estos dos se movió y la facultad todavía no publicó las fechas nuevas.')
   where clave = 'inscripcion-finales' and position('2.º periodo del 03/12 al 17/12 (exámenes del 07/12 al 19/12); 3.er periodo a fines de enero (ver calendario).' in plazo) > 0;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'El trámite de inscripción a finales ya no dice lo mismo: no se cambió nada.'; end if;
end $cal$;

select clave, desde, hasta, detalle from public.calendario_academico where clave like '2026-2-final-%' order by desde;
