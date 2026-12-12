/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agregarVisto, preguntasDeNota, type NotasMateria } from '../como-te-fue.ts';

const ahora = new Date('2026-12-12T15:00:00Z'); // 12:00 en Paraguay
const materias = new Map<string, NotasMateria>([
  ['fq', { nombre: 'Fisicoquímica', pendientes: 1, rendidas: 1 }],
  ['qa', { nombre: 'Química Analítica', pendientes: 0, rendidas: 3 }],
  ['bq', { nombre: 'Bioquímica', pendientes: 0, rendidas: 0 }],
]);

test('pregunta por exámenes pasados de materias en curso con notas por cargar', () => {
  const r = preguntasDeNota([
    { id: 'a', materia_id: 'fq', titulo: 'Segundo parcial', fecha: '2026-12-11T12:00:00Z' },
    { id: 'b', materia_id: 'bq', titulo: '  ', fecha: '2026-12-09T12:00:00Z' },
  ], materias, new Set(), ahora);
  assert.deepEqual(r.map((p) => [p.eventoId, p.materia, p.titulo, p.hace]), [
    ['a', 'Fisicoquímica', 'Segundo parcial', 'ayer'],
    ['b', 'Bioquímica', 'Examen', 'hace 3 días'],
  ]);
});

test('no pregunta por lo futuro, lo viejo, lo ya respondido ni lo ya cargado', () => {
  const r = preguntasDeNota([
    { id: 'futuro', materia_id: 'fq', titulo: 'Final', fecha: '2026-12-13T12:00:00Z' },
    { id: 'viejo', materia_id: 'fq', titulo: 'Primer parcial', fecha: '2026-11-20T12:00:00Z' },
    { id: 'visto', materia_id: 'fq', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'cargado', materia_id: 'qa', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'otra', materia_id: 'zz', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'rota', materia_id: 'fq', titulo: 'Parcial', fecha: 'no-es-fecha' },
  ], materias, new Set(['visto']), ahora);
  assert.deepEqual(r, []);
});

test('el más reciente primero, a lo sumo dos', () => {
  const r = preguntasDeNota([
    { id: '1', materia_id: 'fq', titulo: 'A', fecha: '2026-12-05T12:00:00Z' },
    { id: '2', materia_id: 'fq', titulo: 'B', fecha: '2026-12-12T10:00:00Z' },
    { id: '3', materia_id: 'bq', titulo: 'C', fecha: '2026-12-08T12:00:00Z' },
  ], materias, new Set(), ahora);
  assert.deepEqual(r.map((p) => p.eventoId), ['2', '3']);
  assert.equal(r[0].hace, 'hoy');
});

test('agregarVisto no repite y tiene tope', () => {
  assert.deepEqual(agregarVisto(['a', 'b'], 'a'), ['b', 'a']);
  assert.deepEqual(agregarVisto(['a', 'b', 'c'], 'd', 3), ['b', 'c', 'd']);
});

test('entre 7 y 10 días dice "el D/M"', () => {
  const [p] = preguntasDeNota([{ id: 'x', materia_id: 'fq', titulo: 'Parcial', fecha: '2026-12-03T12:00:00Z' }], materias, new Set(), ahora);
  assert.equal(p.hace, 'el 3/12');
});
