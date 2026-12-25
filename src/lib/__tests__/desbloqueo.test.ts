import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metodoAlAbrir, modoGuardado, modoParaActivar, valorModo } from '../desbloqueo.ts';

const CON_HUELLA = { disponible: true, bloqueoPantalla: true };
const SOLO_PANTALLA = { disponible: false, bloqueoPantalla: true };
const SIN_NADA = { disponible: false, bloqueoPantalla: false };

test('lo guardado antes ("1") sigue siendo la huella o el rostro', () => {
  assert.equal(modoGuardado('1'), 'biometria');
  assert.equal(valorModo('biometria'), '1');
  assert.equal(modoGuardado(valorModo('pantalla')), 'pantalla');
  for (const v of [null, undefined, '', '0', 'otra']) assert.equal(modoGuardado(v), null);
});

test('el bloqueo de pantalla se ofrece solo si no hay huella ni rostro', () => {
  assert.equal(modoParaActivar(CON_HUELLA), 'biometria');
  assert.equal(modoParaActivar(SOLO_PANTALLA), 'pantalla');
  assert.equal(modoParaActivar(SIN_NADA), null);
});

test('con la huella activada, la pantalla de bloqueo hace lo mismo que antes', () => {
  assert.deepEqual(metodoAlAbrir('biometria', CON_HUELLA, false), { usar: true, perdido: false });
  assert.deepEqual(metodoAlAbrir('biometria', CON_HUELLA, true), { usar: true, perdido: false });
  // Se borró la huella del celular: con PIN queda solo el PIN; sin PIN, se confirma la cuenta.
  for (const d of [SOLO_PANTALLA, SIN_NADA]) {
    assert.deepEqual(metodoAlAbrir('biometria', d, true), { usar: false, perdido: false });
    assert.deepEqual(metodoAlAbrir('biometria', d, false), { usar: true, perdido: true });
  }
});

test('con el bloqueo de pantalla activado', () => {
  assert.deepEqual(metodoAlAbrir('pantalla', SOLO_PANTALLA, false), { usar: true, perdido: false });
  assert.deepEqual(metodoAlAbrir('pantalla', SOLO_PANTALLA, true), { usar: true, perdido: false });
  // Después registró una huella: también sirve, el sistema acepta las dos.
  assert.deepEqual(metodoAlAbrir('pantalla', CON_HUELLA, false), { usar: true, perdido: false });
  // Le sacó el bloqueo a la tablet: nunca se abre sola.
  assert.deepEqual(metodoAlAbrir('pantalla', SIN_NADA, true), { usar: false, perdido: false });
  assert.deepEqual(metodoAlAbrir('pantalla', SIN_NADA, false), { usar: true, perdido: true });
});

test('sin nada activado no se ofrece ni se pierde nada', () => {
  assert.deepEqual(metodoAlAbrir(null, CON_HUELLA, false), { usar: false, perdido: false });
});
