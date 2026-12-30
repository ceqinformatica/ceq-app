/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearCambioDeTema } from '../cambio-tema.ts';

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function armar(sacar: () => Promise<string>) {
  const hechos: string[] = [];
  const c = crearCambioDeTema<string>({
    sacar,
    borrar: (u) => hechos.push(`borrar ${u}`),
    mostrar: (u) => hechos.push(`mostrar ${u}`),
    aplicar: (p) => hechos.push(`aplicar ${p}`),
    limite: 30,
  });
  return { c, hechos };
}

test('el tema cambia recién con la foto a la vista, y la foto se saca al terminar', async () => {
  const { c, hechos } = armar(async () => 'f1');
  c.pedir('oscuro', false);
  await esperar(0);
  assert.deepEqual(hechos, ['mostrar f1']);
  assert.equal(c.lista('f1'), true);
  assert.deepEqual(hechos, ['mostrar f1', 'aplicar oscuro']);
  c.quitar('f1');
  await esperar(50);
  assert.deepEqual(hechos, ['mostrar f1', 'aplicar oscuro', 'mostrar null', 'borrar f1']);
});

test('sin foto (falla, tarda o nunca avisa que se ve) el tema cambia igual y se puede volver a tocar', async () => {
  const falla = armar(async () => { throw new Error('no'); });
  falla.c.pedir('oscuro', false);
  await esperar(0);
  assert.deepEqual(falla.hechos, ['aplicar oscuro']);

  let entregar = (_u: string) => {};
  const tarda = armar(() => new Promise((r) => { entregar = r; }));
  tarda.c.pedir('oscuro', false);
  await esperar(50);
  entregar('tarde');
  await esperar(0);
  assert.deepEqual(tarda.hechos, ['aplicar oscuro', 'borrar tarde']);

  const muda = armar(async () => 'f1');
  muda.c.pedir('oscuro', false);
  await esperar(60);
  assert.deepEqual(muda.hechos, ['mostrar f1', 'aplicar oscuro', 'mostrar null', 'borrar f1']);
  // Un aviso que llega después ya no cuenta, y el interruptor sigue respondiendo.
  assert.equal(muda.c.lista('f1'), false);
  muda.c.pedir('claro', true);
  assert.equal(muda.hechos.at(-1), 'aplicar claro');
});

test('tocar varias veces seguidas: vale el último y se cambia una sola vez', async () => {
  const { c, hechos } = armar(async () => 'f1');
  c.pedir('oscuro', false);
  c.pedir('claro', false);
  c.pedir('oscuro', false);
  await esperar(0);
  c.lista('f1');
  assert.deepEqual(hechos.filter((h) => h.startsWith('aplicar')), ['aplicar oscuro']);
});

test('si la imagen no se puede abrir, se cambia sin ella', async () => {
  const { c, hechos } = armar(async () => 'f1');
  c.pedir('oscuro', false);
  await esperar(0);
  c.fallo('f1');
  assert.deepEqual(hechos, ['mostrar f1', 'aplicar oscuro', 'mostrar null', 'borrar f1']);
});
