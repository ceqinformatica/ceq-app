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

import { crearGuardadoDeCampo } from '../cola-guardado.ts';

test('campo: tocar y volver al valor guardado no escribe (caso B6)', async () => {
  const escritos: string[] = [];
  const salteados: string[] = [];
  const campo = crearGuardadoDeCampo('85', async (t) => { escritos.push(t); }, { alSaltear: (t) => salteados.push(t) });
  await campo.pedir('85');
  // Vacío sobre una asistencia cumplida (se muestra vacía): tampoco escribe.
  const cumplida = crearGuardadoDeCampo('', async (t) => { escritos.push(t); });
  await cumplida.pedir('');
  assert.deepEqual(escritos, []);
  assert.deepEqual(salteados, ['85']);
});

test('campo: B5 sigue bien con la base (70 guardado, 80 en vuelo, vuelve a 70)', async () => {
  const b = baseLenta();
  const campo = crearGuardadoDeCampo('70', b.guardar);
  const primero = campo.pedir('80');
  void campo.pedir('70');
  // Una vista atrasada que llega mientras viaja no pisa la base.
  campo.fijarBase('70');
  await b.soltar();
  await b.soltar();
  await primero;
  assert.deepEqual(b.guardados, ['80', '70']);
  assert.equal(campo.base(), '70');
});

test('campo: un cambio de afuera con la cola libre mueve la base', async () => {
  const escritos: string[] = [];
  const campo = crearGuardadoDeCampo('70', async (t) => { escritos.push(t); });
  await campo.pedir('80');
  campo.fijarBase('70'); // Deshacer volvió a 70
  await campo.pedir('80');
  assert.deepEqual(escritos, ['80', '80']);
  await campo.pedir('80');
  assert.deepEqual(escritos, ['80', '80']);
});

test('campo: lo inválido no se escribe ni mueve la base', async () => {
  const escritos: string[] = [];
  const campo = crearGuardadoDeCampo('70', async (t) => { escritos.push(t); }, { esValido: (t) => t !== 'x' });
  await campo.pedir('x');
  assert.deepEqual(escritos, []);
  assert.equal(campo.base(), '70');
});

test('campo: si falla el guardado, la base queda desconocida y se puede reintentar', async () => {
  let falla = true;
  const escritos: string[] = [];
  const campo = crearGuardadoDeCampo('70', async (t) => {
    if (falla) { falla = false; throw new Error('sin conexión'); }
    escritos.push(t);
  });
  await assert.rejects(campo.pedir('80'));
  assert.equal(campo.base(), null);
  await campo.pedir('80');
  assert.deepEqual(escritos, ['80']);
  assert.equal(campo.base(), '80');
});

test('campo: tras un error la base queda desconocida y volver al valor viejo sí escribe', async () => {
  // El servidor guardó 80 pero se cortó la respuesta: no se sabe qué quedó.
  let falla = true;
  const escritos: string[] = [];
  const campo = crearGuardadoDeCampo('70', async (t) => {
    escritos.push(t);
    if (falla) { falla = false; throw new Error('se cortó'); }
  });
  await assert.rejects(campo.pedir('80'));
  assert.equal(campo.base(), null);
  await campo.pedir('70');
  assert.deepEqual(escritos, ['80', '70']);
  assert.equal(campo.base(), '70');
});

test('campo: con igual por número, "85,0" o "85 %" sobre "85" no escribe', async () => {
  const escritos: string[] = [];
  const num = (t: string) => Number(t.replace('%', '').trim().replace(',', '.'));
  const campo = crearGuardadoDeCampo('85', async (t) => { escritos.push(t); }, { igual: (a, b) => num(a) === num(b) });
  await campo.pedir('85,0');
  await campo.pedir(' 85 %');
  assert.deepEqual(escritos, []);
  await campo.pedir('86');
  assert.deepEqual(escritos, ['86']);
});

import { trasErrorDeLectura } from '../relectura.ts';

test('relectura que falla sin conexión: se conservan las notas cargadas (B-1)', () => {
  type E = { id: string; lista: string[] | null; error?: string };
  const conError: E = { id: 'm1', lista: null, error: 'sin conexión' };
  const cargada: E = { id: 'm1', lista: ['Parcial 1'] };
  // Ya había notas de esta materia: se quedan (el campo de asistencia sigue montado).
  assert.equal(trasErrorDeLectura(cargada, 'm1', (p) => p.lista != null, conError), cargada);
  // Primera carga, o de otra materia: se muestra el error con Reintentar.
  assert.equal(trasErrorDeLectura<E>(null, 'm1', (p) => p.lista != null, conError), conError);
  assert.equal(trasErrorDeLectura({ id: 'm2', lista: ['x'] }, 'm1', (p) => p.lista != null, conError), conError);
});
