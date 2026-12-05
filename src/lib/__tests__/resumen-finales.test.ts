/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumenFinales, type FinalBruto } from '../resumen-finales.ts';

const materias = [
  { id: 'a', nombre: 'Química General', semestre: 1 },
  { id: 'b', nombre: 'Matemática I', semestre: 1 },
  { id: 'c', nombre: 'Física I', semestre: 2 },
  { id: 'd', nombre: 'Química Orgánica', semestre: 2 },
  { id: 's', nombre: 'Seminario de Ética', semestre: 2 },
];
const est = (o: Record<string, string>) => new Map(Object.entries(o).map(([k, v]) => [k, { estado: v as 'firmada' }]));
const f = (materia_id: string, nota: number | null, llamado: number | null, tipo: string | null = 'final', cursada_anterior = false): FinalBruto =>
  ({ materia_id, nota, llamado, tipo, cursada_anterior });

test('firmada sin finales: le quedan 3', () => {
  const r = resumenFinales(materias, est({ a: 'firmada' }), []);
  assert.equal(r.materias.length, 1);
  assert.equal(r.materias[0].restantes, 3);
  assert.equal(r.totalRestantes, 3);
});

test('descuenta aplazos y finales que esperan la nota; ausente, Recu y Regu no gastan', () => {
  const r = resumenFinales(materias, est({ a: 'firmada', b: 'firmada' }), [
    f('a', 1, 1), f('a', null, 2, 'pendiente'), f('a', null, 3, 'ausente'),
    f('b', null, 1, 'recuperatorio'), f('b', null, 2, 'regularizacion'),
  ]);
  const a = r.materias.find((x) => x.materiaId === 'a')!;
  const b = r.materias.find((x) => x.materiaId === 'b')!;
  assert.equal(a.usados, 2);
  assert.equal(a.restantes, 1);
  assert.equal(a.esperaNota, true);
  assert.equal(b.restantes, 3);
});

test('las aprobadas, los seminarios y lo que no empezó no aparecen', () => {
  const r = resumenFinales(materias, est({ a: 'aprobada', s: 'firmada', c: 'pendiente', d: 'cursando' }), [f('a', 4, 1)]);
  assert.deepEqual(r.materias, []);
});

test('tres aplazos: hay que recursar y no quedan finales', () => {
  const r = resumenFinales(materias, est({ a: 'firmada' }), [f('a', 1, 1), f('a', 1, 2), f('a', 1, 3)]);
  assert.equal(r.materias[0].debeRecursar, true);
  assert.equal(r.materias[0].restantes, 0);
  assert.equal(r.porRecursar, 1);
  assert.equal(r.totalRestantes, 0);
});

test('final sin ubicar: no se calcula y no suma al total', () => {
  const r = resumenFinales(materias, est({ a: 'firmada', b: 'firmada' }), [f('a', 1, null)]);
  assert.equal(r.materias[0].materiaId, 'a');
  assert.equal(r.materias[0].restantes, null);
  assert.equal(r.sinCalcular, 1);
  assert.equal(r.totalRestantes, 3);
});

test('los finales de la cursada anterior no gastan los de ahora', () => {
  const r = resumenFinales(materias, est({ a: 'firmada' }), [f('a', 1, 1, 'final', true), f('a', 1, 2, 'final', true), f('a', 1, 3, 'final', true)]);
  assert.equal(r.materias[0].restantes, 3);
  assert.equal(r.materias[0].debeRecursar, false);
});

test('cursando solo con Recu, Regu o ausente: todavía no hay finales por contar', () => {
  const r = resumenFinales(materias, est({ a: 'cursando', b: 'cursando', c: 'cursando' }), [f('a', null, 1, 'recuperatorio'), f('b', null, 2, 'regularizacion'), f('c', null, 1, 'ausente')]);
  assert.deepEqual(r.materias, []);
});
