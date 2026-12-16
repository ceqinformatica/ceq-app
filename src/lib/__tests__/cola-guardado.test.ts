/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearColaDeGuardado } from '../cola-guardado.ts';

/** Base de prueba: cada guardado tarda hasta que se lo suelta a mano. */
function baseLenta() {
  const guardados: string[] = [];
  const esperando: (() => void)[] = [];
  const guardar = (v: string) => new Promise<void>((ok) => esperando.push(() => { guardados.push(v); ok(); }));
  const soltar = async () => {
    esperando.shift()?.();
    await new Promise((r) => setTimeout(r, 0));
  };
  return { guardados, guardar, soltar, pendientes: () => esperando.length };
}

test('volver al valor guardado mientras viaja otro guardado: se guarda igual (caso B5)', async () => {
  const b = baseLenta();
  const cola = crearColaDeGuardado(b.guardar);
  // Lo guardado era 70: escribe 80 y, mientras viaja, vuelve a escribir 70.
  const primero = cola.pedir('80');
  void cola.pedir('70');
  assert.equal(cola.ocupado(), true);
  await b.soltar();
  await b.soltar();
  await primero;
  assert.deepEqual(b.guardados, ['80', '70']);
  assert.equal(cola.ocupado(), false);
});

test('varios pedidos mientras viaja uno: solo se guarda el último', async () => {
  const b = baseLenta();
  const cola = crearColaDeGuardado(b.guardar);
  const primero = cola.pedir('80');
  void cola.pedir('90');
  void cola.pedir('85');
  await b.soltar();
  await b.soltar();
  await primero;
  assert.deepEqual(b.guardados, ['80', '85']);
  assert.equal(b.pendientes(), 0);
});

test('si un guardado falla, el siguiente igual se guarda', async () => {
  const guardados: string[] = [];
  let falla = true;
  const cola = crearColaDeGuardado(async (v: string) => {
    if (falla) {
      falla = false;
      throw new Error('sin conexión');
    }
    guardados.push(v);
  });
  await assert.rejects(cola.pedir('50'));
  await cola.pedir('60');
  assert.deepEqual(guardados, ['60']);
});
