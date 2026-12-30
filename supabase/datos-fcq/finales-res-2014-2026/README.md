# Finales recalendarizados (Res. 2014/2026, 29/12/2026)

La facultad movió el 2.º y el 3.er llamado del 2.º semestre 2026: del 27/01 al 09/02 y del 10/02 al 23/02 de 2027.
Fuente: https://www.qui.una.py/academico/horarios-de-examenes-finales/ (leído el 30/12/2026).

Son cargas de datos, no migraciones: si se registraran con número de migración, las que todavía no se corrieron
quedarían como viejas y la base las rechazaría.

1. `1-finales-iq-borrador.sql`: carga las 102 fechas de Ingeniería Química como borrador. Nadie lo ve.
2. En el panel, Horarios de finales: ocultar el viejo ("noviembre 2026") y publicar "Segundo y tercer llamado,
   fechas nuevas". El interruptor "Avisar a los estudiantes" decide si llega la notificación.
3. `2-calendario.sql`: corrige el calendario académico y el trámite de inscripción a finales. Se ve al momento.

`deshacer.sql` vuelve todo atrás (si el horario nuevo está publicado, frena con un aviso y no cambia nada: primero hay que ocultarlo).
