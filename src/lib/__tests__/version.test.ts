/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoVersion } from '../version.ts';

test('B8: la versión dice de qué compilación es', () => {
  assert.equal(textoVersion('0.1.0', '57-f11b22e14c9092693b1f036bc08fbb1a39ae3b8f'), '0.1.0 - compilación 57 (f11b22e)');
  assert.equal(textoVersion('0.1.0', null), '0.1.0');
  assert.equal(textoVersion('0.1.0', ''), '0.1.0');
  // Algo que no es "<número>-<commit>" no se muestra.
  assert.equal(textoVersion('0.1.0', 'algo raro'), '0.1.0');
  assert.equal(textoVersion('', '12-abcdef1'), 'compilación 12 (abcdef1)');
});
