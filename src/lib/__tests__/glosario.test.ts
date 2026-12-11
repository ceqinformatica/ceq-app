/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLOSARIO } from '../glosario.ts';
import { terminosQueFaltan, validarTermino } from '../textos-app.ts';

test('el glosario por defecto es válido y sin términos repetidos', () => {
  for (const t of GLOSARIO) assert.ok('termino' in validarTermino(t), t.termino);
  const nombres = GLOSARIO.map((t) => t.termino.toLowerCase());
  assert.equal(new Set(nombres).size, nombres.length);
});

test('explica la jerga que usa la app', () => {
  const nombres = GLOSARIO.map((t) => t.termino);
  for (const t of ['Firma', 'Promedio general (PG)', 'Malla', 'Correlativa', 'Optativa', 'EALU']) assert.ok(nombres.includes(t), t);
});

test('términos del original que le faltan a un glosario propio', () => {
  const propio = [{ termino: 'firma', texto: 'Texto propio del CEQ' }, { termino: 'Parcial', texto: 'x' }];
  const faltan = terminosQueFaltan(propio).map((t) => t.termino);
  assert.ok(!faltan.includes('Firma'), 'no repite uno que ya está, aunque cambie la mayúscula');
  assert.ok(faltan.includes('EALU'));
  assert.equal(terminosQueFaltan(GLOSARIO).length, 0);
});
