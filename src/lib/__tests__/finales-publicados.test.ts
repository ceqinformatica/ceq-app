/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisosDeFinales } from '../finales-publicados.ts';

const f = (materia: string, materiaId: string | null, estado: string | null, fecha: string, llamado: number) => ({ materia, materiaId, estado, fecha, llamado, hora: null });

test('agrupa por materia firmada, la más próxima primero', () => {
  const r = avisosDeFinales([
    f('Microbiología Industrial', 'mi', 'firmada', '2026-12-20', 2),
    f('Microbiología Industrial', 'mi', 'firmada', '2026-12-14', 1),
    f('Fisicoquímica', 'fq', 'firmada', '2026-12-16', 1),
  ], () => false);
  assert.deepEqual(r.map((a) => [a.materia, a.primera, a.fechas.map((x) => x.llamado)]), [
    ['Microbiología Industrial', '2026-12-14', [1, 2]],
    ['Fisicoquímica', '2026-12-16', [1]],
  ]);
});

test('deja afuera lo que no es firmada, lo que no es de tu plan y lo que ya está en tu agenda', () => {
  const r = avisosDeFinales([
    f('A', 'a', 'cursando', '2026-12-14', 1),
    f('B', 'b', 'aprobada', '2026-12-14', 1),
    f('C', null, 'firmada', '2026-12-14', 1),
    f('D', 'd', null, '2026-12-14', 1),
    f('E', 'e', 'firmada', '2026-12-14', 1),
    f('E', 'e', 'firmada', '2026-12-20', 2),
  ], (x) => x.materia === 'E' && x.llamado === 1);
  assert.deepEqual(r.map((a) => [a.materia, a.fechas.length]), [['E', 1]]);
});

test('a lo sumo tres materias', () => {
  const r = avisosDeFinales(['a', 'b', 'c', 'd'].map((m, i) => f(m, m, 'firmada', `2026-12-1${i}`, 1)), () => false);
  assert.deepEqual(r.map((a) => a.materia), ['a', 'b', 'c']);
});
