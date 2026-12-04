import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esDeslizamientoHorizontal, pestanaAlSoltar, pestanaVecina } from '../deslizar-pestanas.ts';

test('un roce chico o muy vertical no cuenta como deslizamiento', () => {
  assert.equal(esDeslizamientoHorizontal(8, 0), false);
  assert.equal(esDeslizamientoHorizontal(30, 30), false);
  assert.equal(esDeslizamientoHorizontal(20, 5), true);
  assert.equal(esDeslizamientoHorizontal(-30, 18), true); // diagonal suave
  assert.equal(esDeslizamientoHorizontal(-60, 10), true);
});

test('al soltar: poco recorrido, o rapidez con muy poco recorrido', () => {
  assert.equal(pestanaAlSoltar(-40, 0, 0.1), 0);
  assert.equal(pestanaAlSoltar(-60, 5, 0.1), 1);
  assert.equal(pestanaAlSoltar(60, 5, 0.1), -1);
  assert.equal(pestanaAlSoltar(-30, 0, 0.5), 1); // flick rápido
  assert.equal(pestanaAlSoltar(-15, 0, 2), 0);
  assert.equal(pestanaAlSoltar(-70, 45, 0.1), 1); // algo diagonal
  assert.equal(pestanaAlSoltar(-60, 90, 0.5), 0); // más vertical: no cambia
});

test('en los extremos no se pasa de largo', () => {
  assert.equal(pestanaVecina(0, -1, 5), 0);
  assert.equal(pestanaVecina(4, 1, 5), 4);
  assert.equal(pestanaVecina(2, 1, 5), 3);
});
