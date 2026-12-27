/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALENDARIO_FCQ_2026 } from '../../datos/calendario-fcq.ts';
import type { EventoCalendario } from '../calendario.ts';
import { clasesTerminadas, desdeElDiaSiguiente, detalleFinSemestre, horarioDelSemestreTerminado, fechaLarga, isoDesdeTexto, semestreTerminado, textoDesdeIso } from '../fin-semestre.ts';

test('el último día de clases todavía cuenta; termina al día siguiente', () => {
  assert.equal(semestreTerminado('2026-12-05', '2026-12-05'), false);
  assert.equal(semestreTerminado('2026-12-05', '2026-12-06'), true);
  assert.equal(semestreTerminado(null, '2030-01-01'), false);
  assert.equal(semestreTerminado(undefined, '2030-01-01'), false);
});

test('fechas del selector a la base y de vuelta', () => {
  assert.equal(isoDesdeTexto('12/07/2027'), '2027-07-12');
  assert.equal(isoDesdeTexto('1/3/2027'), '2027-03-01');
  assert.equal(isoDesdeTexto('31/02/2027'), null);
  assert.equal(isoDesdeTexto('12/07'), null);
  assert.equal(textoDesdeIso('2027-07-12'), '12/07/2027');
  assert.equal(fechaLarga('2027-07-12'), '12 de julio');
});

test('texto de la opción según la fecha', () => {
  assert.match(detalleFinSemestre(null, '2026-11-24'), /Elegí tu último día de clases/);
  assert.equal(detalleFinSemestre('2026-12-05', '2026-11-24'), 'Último día de clases: 5 de diciembre. Al día siguiente se vacía tu horario.');
  assert.match(detalleFinSemestre('2026-12-05', '2026-12-06'), /^Terminó el 5 de diciembre/);
});

const calendario: EventoCalendario[] = CALENDARIO_FCQ_2026.map((f) => ({ ...f, id: f.clave, detalle: f.detalle ?? null }));
const clases = (desde: string, hasta = desde, titulo = 'Clases'): EventoCalendario =>
  ({ id: desde, anio: Number(desde.slice(0, 4)), semestre: null, categoria: 'clases', titulo, desde, hasta, detalle: null });

test('con el calendario 2026 y el inicio de 2027, pregunta en las vacaciones y nunca en clases', () => {
  const con2027 = [...calendario, clases('2027-03-02', '2027-03-02', 'Inicio de clases del primer semestre')];
  const en = (dia: string) => clasesTerminadas(con2027, dia);
  assert.equal(en('2026-06-06'), null, 'el último día de clases todavía hay clases');
  assert.equal(en('2026-06-07'), '2026-06-06');
  assert.equal(en('2026-08-02'), '2026-06-06');
  assert.equal(en('2026-08-03'), null, 'empezó el segundo semestre');
  assert.equal(en('2026-11-14'), null);
  assert.equal(en('2026-11-15'), '2026-11-14');
  assert.equal(en('2026-12-26'), '2026-11-14');
  assert.equal(en('2027-03-01'), '2026-11-14');
  assert.equal(en('2027-03-02'), null, 'el horario ya puede ser el nuevo');
  assert.equal(en('2027-06-20'), null);
});

test('si falta cargar el inicio que sigue, deja de preguntar el 15 de febrero o el 15 de julio', () => {
  // En 2026 las clases empezaron el 23 de febrero: el 1 de marzo era tarde.
  assert.equal(clasesTerminadas(calendario, '2027-02-14'), '2026-11-14');
  assert.equal(clasesTerminadas(calendario, '2027-02-15'), null);
  const soloPrimero = calendario.filter((e) => e.id !== '2026-2-clases');
  assert.equal(clasesTerminadas(soloPrimero, '2026-07-14'), '2026-06-06');
  assert.equal(clasesTerminadas(soloPrimero, '2026-07-15'), null);
  // Un inicio de otro año no estira las vacaciones.
  assert.equal(clasesTerminadas([...soloPrimero, clases('2027-03-02')], '2026-09-10'), null);
});

test('un semestre cargado en tramos es uno solo', () => {
  const tramos = [clases('2027-03-02', '2027-05-08'), clases('2027-05-24', '2027-06-26')];
  assert.equal(clasesTerminadas(tramos, '2027-05-15'), null, 'en el receso no pregunta');
  assert.equal(clasesTerminadas(tramos, '2027-06-20'), null);
  assert.equal(clasesTerminadas(tramos, '2027-06-27'), '2027-06-26');
  // Dos tramos cortos suman un semestre.
  assert.equal(clasesTerminadas([clases('2027-03-02', '2027-04-10'), clases('2027-04-12', '2027-06-12')], '2027-06-20'), '2027-06-12');
  // Con más de 21 días entre medio son dos cosas distintas.
  assert.equal(clasesTerminadas([clases('2027-03-02', '2027-05-08'), clases('2027-06-07', '2027-06-26')], '2027-05-20'), '2027-05-08');
});

test('solo cuenta como horario viejo el que se sabe que es viejo', () => {
  const fin = '2026-11-14';
  const es = (...h: (string | null | undefined)[]) => horarioDelSemestreTerminado(h.map((cambiada_el) => ({ cambiada_el })), fin);
  assert.equal(es(null, null), true, 'de antes de la migración');
  assert.equal(es('2026-08-03T12:00:00Z', null), true);
  assert.equal(es('2026-11-15T02:59:00Z'), true, '23:59 del último día en Paraguay');
  assert.equal(es('2026-11-15T03:00:00+00:00'), false);
  assert.equal(es(null, '2027-02-10T12:00:00Z'), false, 'una sola clase nueva alcanza para no preguntar');
  assert.equal(es(undefined, null), false, 'sin el dato no se pregunta');
  assert.equal(es(), false);
  assert.equal(desdeElDiaSiguiente(fin), '2026-11-15T03:00:00.000Z');
});

test('sin un período de clases creíble no pregunta nada', () => {
  assert.equal(clasesTerminadas([], '2026-12-26'), null);
  assert.equal(clasesTerminadas([clases('2026-11-02', '2026-11-14')], '2026-12-26'), null, 'dos semanas no son un semestre');
  assert.equal(clasesTerminadas([clases('2026-01-05', '2026-11-14')], '2026-12-26'), null, 'una fecha mal cargada');
  assert.equal(clasesTerminadas([clases('2026-08-03', '2026-11-14', 'Curso probatorio de ingresantes')], '2026-12-26'), null);
  assert.equal(clasesTerminadas([{ ...clases('2026-08-03', '2026-11-14'), categoria: 'examenes' }], '2026-12-26'), null);
  // El título que trae el PDF de la FCQ, sin la palabra "clases", también vale.
  assert.equal(clasesTerminadas([clases('2026-08-03', '2026-11-14', 'Segundo Semestre (15 Semanas)')], '2026-12-26'), '2026-11-14');
  // El curso de ingresantes de verano no tapa el fin del semestre.
  assert.equal(clasesTerminadas([...calendario, clases('2027-01-11', '2027-02-19', 'Curso de nivelación')], '2027-01-20'), '2026-11-14');
});
