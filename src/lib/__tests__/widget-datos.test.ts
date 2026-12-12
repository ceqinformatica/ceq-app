import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarVista, cuentaDias, leerInstantanea, type InstantaneaWidget } from '../widget-datos.ts';

// Miércoles 16 de diciembre de 2026 (hora local del que corre la prueba).
const en = (h: number, m = 0, dia = 16) => new Date(2026, 11, dia, h, m);
const clase = (dia: number, inicio: string, fin: string, titulo: string, extra: Partial<InstantaneaWidget['clases'][0]> = {}) => ({ dia, inicio, fin, titulo, tipo: '', aula: '', ...extra });

const snap: InstantaneaWidget = {
  guardada: 0,
  clases: [
    clase(3, '14:00', '16:00', 'Fisicoquímica', { tipo: 'Laboratorio', aula: 'Lab. 3' }),
    clase(3, '10:00', '12:00', 'Química Orgánica I', { tipo: 'Teoría', aula: 'Aula 12' }),
    clase(4, '07:30', '09:30', 'Cálculo II'),
  ],
  fechas: [
    { titulo: 'Parcial de Química Analítica', fecha: new Date(2026, 11, 18, 8, 0).toISOString(), sinHora: false },
    { titulo: 'Final de Física I', fecha: new Date(2026, 11, 22, 12, 0, 1).toISOString(), sinHora: true },
  ],
};

test('de mañana: la clase en curso va primero y marcada', () => {
  const v = armarVista(snap, en(10, 30));
  assert.deepEqual(v.hoy.map((c) => [c.titulo, c.enCurso]), [['Química Orgánica I', true], ['Fisicoquímica', false]]);
  assert.equal(v.siguiente, null);
  assert.equal(v.fecha, 'Mié 16 dic');
});

test('una clase que ya terminó no se muestra; la que termina justo ahora tampoco', () => {
  assert.deepEqual(armarVista(snap, en(12, 0)).hoy.map((c) => c.titulo), ['Fisicoquímica']);
  assert.deepEqual(armarVista(snap, en(9, 0)).hoy.map((c) => c.titulo), ['Química Orgánica I', 'Fisicoquímica']);
});

test('sin más clases hoy: se muestra la primera del próximo día con clases', () => {
  const v = armarVista(snap, en(17, 0));
  assert.equal(v.hoy.length, 0);
  assert.equal(v.siguiente?.etiqueta, 'Mañana');
  assert.equal(v.siguiente?.clase.titulo, 'Cálculo II');
});

test('el próximo día con clases puede ser la semana que viene', () => {
  const soloMiercoles: InstantaneaWidget = { ...snap, clases: snap.clases.filter((c) => c.dia === 3) };
  const v = armarVista(soloMiercoles, en(17, 0));
  assert.equal(v.siguiente?.etiqueta, 'Mié');
});

test('próximo examen: cuenta regresiva, día y hora', () => {
  const v = armarVista(snap, en(10, 30));
  assert.deepEqual(v.examen, { titulo: 'Parcial de Química Analítica', dia: 'Vie 18', cuenta: 'En 2 días', hora: '08:00' });
});

test('un examen con hora que ya pasó hoy se saltea; uno sin hora vale todo el día', () => {
  const hoy: InstantaneaWidget = {
    ...snap,
    fechas: [
      { titulo: 'Ya pasó', fecha: en(8, 0).toISOString(), sinHora: false },
      { titulo: 'Sin hora hoy', fecha: en(12, 0).toISOString(), sinHora: true },
    ],
  };
  const v = armarVista(hoy, en(18, 0));
  assert.equal(v.examen?.titulo, 'Sin hora hoy');
  assert.equal(v.examen?.cuenta, 'Hoy');
  assert.equal(v.examen?.hora, '');
  assert.equal(armarVista({ ...hoy, fechas: [hoy.fechas[0]] }, en(18, 0)).examen, null);
});

test('sin instantánea o vacía: se invita a abrir la app', () => {
  assert.equal(armarVista(null, en(10)).vacio, true);
  assert.equal(armarVista({ guardada: 1, clases: [], fechas: [] }, en(10)).vacio, true);
  assert.equal(armarVista(snap, en(10)).vacio, false);
  // Sin clases y con fechas que ya pasaron: tampoco hay nada que mostrar.
  assert.equal(armarVista({ guardada: 1, clases: [], fechas: [snap.fechas[0]] }, en(10, 0, 30)).vacio, true);
});

test('leerInstantanea descarta lo roto', () => {
  assert.equal(leerInstantanea(null), null);
  assert.equal(leerInstantanea('no es json'), null);
  assert.equal(leerInstantanea('{"clases":1}'), null);
  const raro = leerInstantanea(JSON.stringify({ guardada: 5, clases: [{ dia: 1, inicio: 'x', fin: '10:00' }, snap.clases[0]], fechas: [{ fecha: 'nada' }, snap.fechas[0]] }));
  assert.equal(raro?.clases.length, 1);
  assert.equal(raro?.fechas.length, 1);
});

test('cuentaDias', () => {
  assert.deepEqual([0, 1, 5].map(cuentaDias), ['Hoy', 'Mañana', 'En 5 días']);
});
