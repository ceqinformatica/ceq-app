/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conLimite, esperaReintento, TOPE_REINTENTO_MS } from '../reintento.ts';
import { esErrorDeRed } from '../errores.ts';

test('Reintento sin conexión: 10, 20, 40 s… hasta 5 min, con ±20 % de azar', () => {
  const medio = () => 0.5;
  assert.equal(esperaReintento(0, 10000, TOPE_REINTENTO_MS, medio), 10000);
  assert.equal(esperaReintento(1, 10000, TOPE_REINTENTO_MS, medio), 20000);
  assert.equal(esperaReintento(2, 10000, TOPE_REINTENTO_MS, medio), 40000);
  assert.equal(esperaReintento(10, 10000, TOPE_REINTENTO_MS, medio), TOPE_REINTENTO_MS);
  assert.equal(esperaReintento(500, 10000, TOPE_REINTENTO_MS, medio), TOPE_REINTENTO_MS);
  // Azar en los extremos: 80 % y 120 %, nunca por encima del tope.
  assert.equal(esperaReintento(0, 10000, TOPE_REINTENTO_MS, () => 0), 8000);
  assert.equal(esperaReintento(0, 10000, TOPE_REINTENTO_MS, () => 1), 12000);
  assert.equal(esperaReintento(10, 10000, TOPE_REINTENTO_MS, () => 1), TOPE_REINTENTO_MS);
});

test('conLimite corta lo que no responde como un error de red', async () => {
  assert.equal(await conLimite(Promise.resolve(1), 50), 1);
  await assert.rejects(conLimite(Promise.reject(new Error('otro')), 50), /otro/);
  await assert.rejects(conLimite(new Promise(() => {}), 20), (e) => esErrorDeRed(e));
});
