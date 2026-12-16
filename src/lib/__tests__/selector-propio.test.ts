/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conSelectorPropio, haySelectorAbierto, MAX_MS_SELECTOR } from '../selector-propio.ts';

test('N-C5: mientras el selector está abierto se sabe, y al cerrarse (aunque falle) ya no', async () => {
  assert.equal(haySelectorAbierto(), false);
  let visto = false;
  const r = await conSelectorPropio(async () => {
    visto = haySelectorAbierto();
    return 'archivo.pdf';
  });
  assert.equal(r, 'archivo.pdf');
  assert.equal(visto, true);
  assert.equal(haySelectorAbierto(), false);
  await assert.rejects(conSelectorPropio(async () => {
    throw new Error('cancelado');
  }));
  assert.equal(haySelectorAbierto(), false);
});

test('un selector que lleva demasiado abierto ya no cuenta (no deja la app sin bloqueo)', async () => {
  let pasado = true;
  let reciente = false;
  await conSelectorPropio(async () => {
    reciente = haySelectorAbierto();
    pasado = haySelectorAbierto(Date.now() + MAX_MS_SELECTOR + 1000);
  });
  assert.equal(reciente, true);
  assert.equal(pasado, false);
});
