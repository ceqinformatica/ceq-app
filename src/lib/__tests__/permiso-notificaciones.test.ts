/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clasificarPermiso } from '../permiso-notificaciones.ts';

test('B5: permiso concedido, por pedir o bloqueado', () => {
  assert.equal(clasificarPermiso({ status: 'granted', canAskAgain: true }), 'concedido');
  assert.equal(clasificarPermiso({ status: 'undetermined', canAskAgain: true }), 'sin_pedir');
  // Android 13+: después de un "No" todavía se puede volver a preguntar.
  assert.equal(clasificarPermiso({ status: 'denied', canAskAgain: true }), 'sin_pedir');
  assert.equal(clasificarPermiso({ status: 'denied', canAskAgain: false }), 'bloqueado');
  assert.equal(clasificarPermiso({ status: 'undetermined', canAskAgain: false }), 'sin_pedir');
});
