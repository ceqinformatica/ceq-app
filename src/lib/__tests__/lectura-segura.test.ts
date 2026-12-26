import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerConReintento } from '../lectura-segura.ts';

const queFalla = (veces: number, valor: string | null) => {
  let n = 0;
  const leer = async () => {
    n++;
    if (n <= veces) throw new Error('no se pudo descifrar');
    return valor;
  };
  return { leer, veces: () => n };
};

test('si la lectura anda, no se repite (también cuando no hay nada guardado)', async () => {
  for (const valor of ['1', null]) {
    const f = queFalla(0, valor);
    assert.equal(await leerConReintento(f.leer, [1, 1]), valor);
    assert.equal(f.veces(), 1);
  }
});

test('un fallo pasajero no se toma como "no hay nada"', async () => {
  const f = queFalla(2, 'guardado');
  assert.equal(await leerConReintento(f.leer, [1, 1]), 'guardado');
  assert.equal(f.veces(), 3);
});

test('si falla siempre, avisa con el error', async () => {
  const f = queFalla(99, 'guardado');
  await assert.rejects(leerConReintento(f.leer, [1, 1]), /descifrar/);
  assert.equal(f.veces(), 3);
});
