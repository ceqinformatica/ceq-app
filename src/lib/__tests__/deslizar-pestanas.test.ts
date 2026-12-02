import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esDeslizamientoHorizontal, pestanaAlSoltar, pestanaVecina } from '../deslizar-pestanas.ts';

test('un roce chico o en diagonal no cuenta como deslizamiento', () => {
  assert.equal(esDeslizamientoHorizontal(10, 0), false);
  assert.equal(esDeslizamientoHorizontal(40, 30), false);
  assert.equal(esDeslizamientoHorizontal(40, 5), true);
  assert.equal(esDeslizamientoHorizontal(-60, 10), true);
});

test('al soltar: hace falta recorrido, o rapidez con media distancia', () => {
  assert.equal(pestanaAlSoltar(-50, 0, 0.2), 0);
  assert.equal(pestanaAlSoltar(-100, 5, 0.2), 1);
  assert.equal(pestanaAlSoltar(100, 5, 0.2), -1);
  assert.equal(pestanaAlSoltar(-60, 0, 1.2), 1);
  assert.equal(pestanaAlSoltar(-30, 0, 2), 0);
  assert.equal(pestanaAlSoltar(-120, 90, 0.5), 0);
});

test('en los extremos no se pasa de largo', () => {
  assert.equal(pestanaVecina(0, -1, 5), 0);
  assert.equal(pestanaVecina(4, 1, 5), 4);
  assert.equal(pestanaVecina(2, 1, 5), 3);
});
