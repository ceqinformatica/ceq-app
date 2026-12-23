import assert from 'node:assert/strict';
import { test } from 'node:test';
import { soltarHoja } from '../gesto-hoja.ts';
test('una bajada corta vuelve al sitio y una larga cierra la hoja', () => {
  assert.equal(soltarHoja(.8, 420, 0).cerrar, false);
  assert.equal(soltarHoja(.3, 420, 0).cerrar, true);
});
test('el impulso puede completar o revertir el cierre', () => {
  assert.equal(soltarHoja(.87, 500, 1.2).cerrar, true);
  assert.equal(soltarHoja(.32, 500, -1).cerrar, false);
  assert.equal(soltarHoja(.7, 500, 1).velocidad, -2);
});
