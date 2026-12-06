/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarFlujo, disenar, tambienPide } from '../flujograma.ts';
import type { Materia, Prerrequisito } from '../progreso.ts';

const m = (id: string, semestre: number): Materia => ({ id, nombre: id.toUpperCase(), semestre });
const materias = ['f1', 'f2', 'f3', 'term', 'bal', 'ed', 'x'].map((id, i) => m(id, i < 1 ? 2 : i < 3 ? 3 : 4));
const p = (materiaId: string, requiereId: string, tipo: 'firmada' | 'aprobada' = 'aprobada'): Prerrequisito => ({ materiaId, requiereId, tipo });
const pre = [p('f2', 'f1'), p('f3', 'f2'), p('term', 'f2'), p('term', 'ed'), p('bal', 'term'), p('x', 'bal')];

test('arma lo que necesita y lo que habilita, hasta 2 generaciones', () => {
  const f = armarFlujo('f2', materias, pre);
  const gen = Object.fromEntries(f.nodos.map((n) => [n.id, n.generacion]));
  assert.deepEqual(gen, { f1: -1, f2: 0, f3: 1, term: 1, bal: 2 });
  assert.equal(f.aristas.length, 4);
  assert.ok(!f.nodos.some((n) => n.id === 'x'), 'a 3 generaciones no entra');
});

test('"también pide" lista lo que no se ve en el flujo', () => {
  const f = armarFlujo('f2', materias, pre);
  assert.deepEqual(tambienPide('term', f, materias, pre), ['ED']);
  assert.deepEqual(tambienPide('f3', f, materias, pre), []);
});

test('sin correlativas queda una sola caja y no falla', () => {
  const f = armarFlujo('ed', materias, []);
  assert.deepEqual(f.nodos, [{ id: 'ed', generacion: 0 }]);
  assert.equal(disenar(f, 300).cajas.length, 1);
});

test('un ciclo en los datos no cuelga el armado', () => {
  const f = armarFlujo('f1', materias, [p('f2', 'f1'), p('f1', 'f2')]);
  assert.ok(f.nodos.length <= 2);
});

test('el diseño no se sale del ancho y centra las filas', () => {
  const f = armarFlujo('f2', materias, pre);
  const d = disenar(f, 358);
  for (const c of d.cajas) {
    assert.ok(c.x >= 0 && c.x + c.ancho <= 358.001);
  }
  const f1 = d.cajas.find((c) => c.id === 'f1')!;
  assert.ok(Math.abs(f1.x + f1.ancho / 2 - 179) < 0.5);
  assert.ok(d.alto > 0);
});

test('si hay muchas materias en una generación, bajan a otra fila', () => {
  const muchas = ['a', 'b', 'c', 'd', 'e'].map((id) => m(id, 2));
  const ms = [m('raiz', 1), ...muchas];
  const f = armarFlujo('raiz', ms, muchas.map((x) => p(x.id, 'raiz')));
  const d = disenar(f, 358);
  const ys = new Set(d.cajas.filter((c) => c.id !== 'raiz').map((c) => c.y));
  assert.ok(ys.size >= 2);
});
