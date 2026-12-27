/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clasesDeHoy, cuentaRegresiva, diasHasta, fechasVigentes, msHastaManiana } from '../dia-actual.ts';

// Lunes 5 y martes 6 de abril de 2027, en la hora del celular.
const lunesNoche = new Date(2027, 3, 5, 21, 0);
const martes = new Date(2027, 3, 6, 6, 50);
const horario = [
  { id: 'quimica', dia_semana: 1 },
  { id: 'matematica', dia_semana: 2 },
  { id: 'fisica', dia_semana: 2 },
  { id: 'domingo', dia_semana: 7 },
];
const ids = (l: { id: string }[]) => l.map((x) => x.id);

test('el mismo horario guardado da las clases del día en que se mira, no del día en que se guardó', () => {
  assert.deepEqual(ids(clasesDeHoy(horario, null, lunesNoche)), ['quimica']);
  assert.deepEqual(ids(clasesDeHoy(horario, null, martes)), ['matematica', 'fisica']);
  assert.deepEqual(ids(clasesDeHoy(horario, undefined, new Date(2027, 3, 11, 9, 0))), ['domingo']);
  assert.deepEqual(clasesDeHoy(horario, null, new Date(2027, 3, 7, 9, 0)), []);
});

test('sin internet, pasado el fin del semestre que eligió no hay clases aunque sigan guardadas', () => {
  assert.deepEqual(ids(clasesDeHoy(horario, '2027-04-06', martes)), ['matematica', 'fisica']);
  assert.deepEqual(clasesDeHoy(horario, '2027-04-05', martes), []);
});

test('un examen de ayer no dice "Hoy"', () => {
  const ayer = new Date(2027, 3, 5, 10, 0).toISOString();
  assert.equal(cuentaRegresiva(ayer, lunesNoche), 'Hoy');
  assert.equal(cuentaRegresiva(ayer, martes), 'Ya pasó');
  assert.equal(diasHasta(ayer, martes), -1);
  assert.equal(cuentaRegresiva(new Date(2027, 3, 7, 0, 5).toISOString(), martes), 'Mañana');
  assert.equal(cuentaRegresiva(new Date(2027, 3, 11, 23, 0).toISOString(), martes), 'En 5 días');
});

test('las fechas vigentes sacan lo de ayer y dejan todo lo de hoy, también lo que ya empezó', () => {
  const f = (id: string, ...x: [number, number, number, number]) => ({ id, fecha: new Date(...x).toISOString() });
  const eventos = [f('ayer', 2027, 3, 5, 10), f('hoy-temprano', 2027, 3, 6, 6), f('hoy-tarde', 2027, 3, 6, 18), f('otro-mes', 2027, 4, 2, 8)];
  assert.deepEqual(ids(fechasVigentes(eventos, martes)), ['hoy-temprano', 'hoy-tarde', 'otro-mes']);
  assert.equal(fechasVigentes(eventos, lunesNoche).length, 4);
});

test('cuánto falta para que cambie el día, también en fin de año', () => {
  assert.equal(msHastaManiana(new Date(2027, 3, 5, 23, 59, 0)), 60_000);
  assert.equal(msHastaManiana(new Date(2026, 11, 31, 22, 0, 0)), 2 * 3_600_000);
  assert.equal(msHastaManiana(new Date(2027, 3, 6, 0, 0, 0)), 24 * 3_600_000);
});
