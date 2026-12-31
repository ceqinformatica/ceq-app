/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALENDARIO_FCQ_2026 } from '../../datos/calendario-fcq.ts';
import { avanceSemestre } from '../avance-semestre.ts';
import type { EventoCalendario } from '../calendario.ts';

const calendario: EventoCalendario[] = CALENDARIO_FCQ_2026.map((f) => ({ ...f, id: f.clave, detalle: f.detalle ?? null }));
const clases = (desde: string, hasta = desde, titulo = 'Clases', semestre: number | null = null): EventoCalendario =>
  ({ id: desde, anio: Number(desde.slice(0, 4)), semestre, categoria: 'clases', titulo, desde, hasta, detalle: null });

test('con el calendario 2026 de la facultad: 15 semanas en cada semestre', () => {
  assert.deepEqual(avanceSemestre(calendario, '2026-02-23'), { semana: 1, total: 15, semestre: '1.er semestre', falta: 'Faltan 14 semanas para terminar las clases.' });
  assert.equal(avanceSemestre(calendario, '2026-03-01')?.semana, 1, 'el domingo es de la misma semana');
  assert.equal(avanceSemestre(calendario, '2026-03-02')?.semana, 2);
  assert.deepEqual(avanceSemestre(calendario, '2026-04-02'), { semana: 6, total: 15, semestre: '1.er semestre', falta: 'Faltan 9 semanas para terminar las clases.' });
  assert.equal(avanceSemestre(calendario, '2026-05-30')?.falta, 'Falta 1 semana para terminar las clases.');
  assert.deepEqual(avanceSemestre(calendario, '2026-06-06'), { semana: 15, total: 15, semestre: '1.er semestre', falta: 'Es la última semana de clases.' });
  assert.deepEqual(avanceSemestre(calendario, '2026-08-03'), { semana: 1, total: 15, semestre: '2.º semestre', falta: 'Faltan 14 semanas para terminar las clases.' });
});

test('en vacaciones, sin calendario o con fechas que no son un semestre, no se muestra nada', () => {
  for (const dia of ['2026-02-22', '2026-06-07', '2026-07-15', '2026-08-02', '2026-11-15', '2026-12-30', '2027-03-10']) assert.equal(avanceSemestre(calendario, dia), null, dia);
  assert.equal(avanceSemestre([], '2026-04-02'), null);
  assert.equal(avanceSemestre([clases('2027-03-02')], '2027-04-01'), null, 'solo el inicio de clases');
  assert.equal(avanceSemestre([clases('2027-03-02', '2027-03-20')], '2027-03-10'), null, 'tres semanas no son un semestre');
  assert.equal(avanceSemestre([clases('2027-01-01', '2027-12-31')], '2027-04-01'), null, 'un año entero tampoco');
  assert.equal(avanceSemestre([clases('2027-03-02', '2027-06-12', 'Clases de nivelación')], '2027-04-01'), null, 'cursos de ingresantes');
});

test('si las clases empiezan un martes, la primera semana es esa', () => {
  const c = [clases('2027-03-02', '2027-06-12', 'Clases del primer semestre', 1)];
  assert.deepEqual([avanceSemestre(c, '2027-03-02')?.semana, avanceSemestre(c, '2027-03-08')?.semana, avanceSemestre(c, '2027-06-12')?.total], [1, 2, 15]);
});

test('un semestre cargado en dos tramos sigue siendo uno', () => {
  const c = [clases('2027-03-01', '2027-03-20', 'Clases', 1), clases('2027-03-29', '2027-06-12', 'Clases (continuación)', 1)];
  const a = avanceSemestre(c, '2027-04-08');
  assert.deepEqual([a?.semana, a?.total, a?.semestre], [6, 15, '1.er semestre']);
});

test('el fin de clases propio no cambia la semana: dice cuándo terminan las suyas, y después no se muestra', () => {
  assert.deepEqual(avanceSemestre(calendario, '2026-04-02', '2026-05-30'), { semana: 6, total: 15, semestre: '1.er semestre', falta: 'Tus clases terminan el 30 de mayo.' });
  assert.ok(avanceSemestre(calendario, '2026-05-30', '2026-05-30'), 'el último día todavía cuenta');
  assert.equal(avanceSemestre(calendario, '2026-05-31', '2026-05-30'), null);
  assert.equal(avanceSemestre(calendario, '2026-04-02', '2026-06-06')?.falta, 'Faltan 9 semanas para terminar las clases.', 'la misma fecha del calendario');
  assert.equal(avanceSemestre(calendario, '2026-06-08', '2026-06-20'), null, 'terminadas las del calendario no se cuentan semanas de más');
});

test('el fin que quedó del semestre anterior, o uno muy lejano, no cuenta', () => {
  assert.equal(avanceSemestre(calendario, '2026-08-10', '2026-06-06')?.falta, 'Faltan 13 semanas para terminar las clases.');
  assert.equal(avanceSemestre(calendario, '2026-04-02', '2026-11-14')?.falta, 'Faltan 9 semanas para terminar las clases.');
});

test('si el calendario trae solo el inicio, el final es el que eligió el estudiante', () => {
  const c = [clases('2027-03-02', '2027-03-02', 'Inicio de clases del primer semestre', 1)];
  assert.deepEqual(avanceSemestre(c, '2027-04-08', '2027-06-12'), { semana: 6, total: 15, semestre: '1.er semestre', falta: 'Faltan 9 semanas para terminar las clases.' });
  assert.equal(avanceSemestre(c, '2027-06-13', '2027-06-12'), null);
  assert.equal(avanceSemestre(c, '2027-03-10', '2027-03-20'), null, 'con un final demasiado cercano no se sabe cuántas semanas son');
});
