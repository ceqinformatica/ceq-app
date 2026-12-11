/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLOSARIO } from '../glosario.ts';
import { validarTermino } from '../textos-app.ts';

test('el glosario por defecto es válido y sin términos repetidos', () => {
  for (const t of GLOSARIO) assert.ok('termino' in validarTermino(t), t.termino);
  const nombres = GLOSARIO.map((t) => t.termino.toLowerCase());
  assert.equal(new Set(nombres).size, nombres.length);
});

test('explica la jerga que usa la app', () => {
  const nombres = GLOSARIO.map((t) => t.termino);
  for (const t of ['Firma', 'Promedio general (PG)', 'Malla', 'Correlativa', 'Optativa', 'EALU']) assert.ok(nombres.includes(t), t);
});
