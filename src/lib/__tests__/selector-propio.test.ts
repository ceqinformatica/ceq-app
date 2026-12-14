/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conSelectorPropio, haySelectorAbierto } from '../selector-propio.ts';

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
