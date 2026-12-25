/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { textoVersion } from '../version.ts';

const requerir = createRequire(import.meta.url);
const configurar: (x: { config: { version: string } }) => { version: string } = requerir('../../../app.config.js');

test('B8: la versión dice de qué compilación es', () => {
  assert.equal(textoVersion('0.1.0', '57-f11b22e14c9092693b1f036bc08fbb1a39ae3b8f'), '0.1.0 - compilación 57 (f11b22e)');
  assert.equal(textoVersion('0.1.0', null), '0.1.0');
  assert.equal(textoVersion('0.1.0', ''), '0.1.0');
  // Algo que no es "<número>-<commit>" no se muestra.
  assert.equal(textoVersion('0.1.0', 'algo raro'), '0.1.0');
  assert.equal(textoVersion('', '12-abcdef1'), 'compilación 12 (abcdef1)');
});

test('la versión visible lleva el número de corrida y Perfil no lo repite', () => {
  const antes = process.env.EXPO_PUBLIC_COMPILACION;
  const con = (compilacion: string | undefined, version = '0.1.0') => {
    if (compilacion === undefined) delete process.env.EXPO_PUBLIC_COMPILACION;
    else process.env.EXPO_PUBLIC_COMPILACION = compilacion;
    return configurar({ config: { version } }).version;
  };
  try {
    const c = '286-d683dd62b579d1ed899cf70472161e691f2e9a87';
    assert.equal(con(c), '0.1.286');
    assert.equal(con(c, '1.4.0'), '1.4.286');
    assert.equal(textoVersion(con(c), c), '0.1.286 (d683dd6)');
    // Sin el flujo de GitHub, o con algo raro, queda la de app.json.
    for (const x of [undefined, '', 'algo raro', '286', '286-$(x)']) assert.equal(con(x), '0.1.0', String(x));
    // Un número que coincide solo en parte no cuenta como repetido.
    assert.equal(textoVersion('0.1.1286', c), '0.1.1286 - compilación 286 (d683dd6)');
  } finally {
    if (antes === undefined) delete process.env.EXPO_PUBLIC_COMPILACION;
    else process.env.EXPO_PUBLIC_COMPILACION = antes;
  }
});
