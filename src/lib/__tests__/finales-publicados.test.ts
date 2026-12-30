/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisosDeFinales, clavesDeAviso, cuantosLlamados } from '../finales-publicados.ts';

const AHORA = new Date(Date.UTC(2026, 11, 1, 9 + 3, 0));
const f = (materia: string, materiaId: string | null, estado: string | null, fecha: string, llamado: number) => ({ materia, materiaId, estado, fecha, llamado, hora: null });

test('agrupa por materia firmada, la más próxima primero', () => {
  const r = avisosDeFinales([
    f('Microbiología Industrial', 'mi', 'firmada', '2026-12-20', 2),
    f('Microbiología Industrial', 'mi', 'firmada', '2026-12-14', 1),
    f('Fisicoquímica', 'fq', 'firmada', '2026-12-16', 1),
  ], () => false, 3, AHORA);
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
    f('F', 'f', 'firmada', '2026-12-20', 2),
  ], (x) => x.materia === 'E', 3, AHORA);
  assert.deepEqual(r.map((a) => [a.materia, a.fechas.length]), [['F', 1]]);
});

test('con un llamado elegido no insiste con los otros, hasta que ese pasa', () => {
  const lista = [f('E', 'e', 'firmada', '2026-12-14', 1), f('E', 'e', 'firmada', '2026-12-20', 2)];
  const primero = (x: { llamado: number }) => x.llamado === 1;
  assert.equal(avisosDeFinales(lista, primero, 3, AHORA).length, 0);
  // También si eligió el segundo y el primero sigue libre.
  assert.equal(avisosDeFinales(lista, (x) => x.llamado === 2, 3, AHORA).length, 0);
  // Pasó el que eligió y la materia sigue firmada: queda el segundo llamado.
  const despues = new Date(Date.UTC(2026, 11, 15, 9 + 3, 0));
  assert.deepEqual(avisosDeFinales(lista, primero, 3, despues).map((a) => a.fechas.map((x) => x.llamado)), [[2]]);
});

test('a lo sumo tres materias', () => {
  const r = avisosDeFinales(['a', 'b', 'c', 'd'].map((m, i) => f(m, m, 'firmada', `2026-12-1${i}`, 1)), () => false, 3, AHORA);
  assert.deepEqual(r.map((a) => a.materia), ['a', 'b', 'c']);
});

test('no avisa finales que ya pasaron ni lo que se ocultó', () => {
  const ahora = new Date(Date.UTC(2026, 11, 15, 12 + 3, 0));
  const lista = [f('A', 'a', 'firmada', '2026-12-14', 1), f('A', 'a', 'firmada', '2026-12-20', 2), f('B', 'b', 'firmada', '2026-12-16', 1)];
  const r = avisosDeFinales(lista, () => false, 3, ahora);
  assert.deepEqual(r.map((a) => [a.materia, a.primera]), [['B', '2026-12-16'], ['A', '2026-12-20']]);
  // Un final de hoy a una hora que ya pasó tampoco.
  const hoy = avisosDeFinales([{ ...f('C', 'c', 'firmada', '2026-12-15', 1), hora: '08:00' }], () => false, 3, ahora);
  assert.equal(hoy.length, 0);
  const oculto = new Set(clavesDeAviso(r[0]));
  assert.deepEqual(avisosDeFinales(lista, () => false, 3, ahora, oculto).map((a) => a.materia), ['A']);
  // Aunque pase el primer llamado, lo ocultado sigue oculto.
  const despues = new Date(Date.UTC(2026, 11, 21, 12 + 3, 0));
  const ocultaA = new Set(clavesDeAviso(avisosDeFinales(lista, () => false, 3, new Date(Date.UTC(2026, 11, 10, 9 + 3, 0))).find((a) => a.materia === 'A')!));
  assert.equal(avisosDeFinales(lista, () => false, 3, new Date(Date.UTC(2026, 11, 15, 12 + 3, 0)), ocultaA).some((a) => a.materia === 'A'), false);
  assert.equal(avisosDeFinales(lista, () => false, 3, despues, ocultaA).length, 0);
  // Si el CEQ cambia una fecha, la clave cambia y vuelve a avisar.
  const cambiada = avisosDeFinales([f('B', 'b', 'firmada', '2026-12-17', 1)], () => false, 3, ahora, oculto);
  assert.equal(cambiada.length, 1);
});

test('cuenta llamados y no mesas', () => {
  const r = avisosDeFinales([f('A', 'a', 'firmada', '2026-12-14', 1), f('A', 'a', 'firmada', '2026-12-14', 1)], () => false, 3, AHORA);
  assert.equal(r[0].fechas.length, 2);
  assert.equal(cuantosLlamados(r[0]), 1);
});

test('no avisa de una materia en la que ya no le quedan llamados (tiene que recursar)', () => {
  const r = avisosDeFinales([
    { ...f('Recursa', 'r', 'firmada', '2026-12-14', 1), sinLlamados: true },
    f('Rinde', 'x', 'firmada', '2026-12-15', 1),
  ], () => false, 3, AHORA);
  assert.deepEqual(r.map((a) => a.materia), ['Rinde']);
});
