/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trasErrorDeLectura } from '../relectura.ts';

type E = { id: string; lista: string[] | null; error?: string; desactualizada?: string };
const conError: E = { id: 'm1', lista: null, error: 'sin conexión' };
const tieneLista = (p: E) => p.lista != null;

test('relectura que falla: se conservan las notas, marcadas como desactualizadas (B-1 y B-2)', () => {
  const cargada: E = { id: 'm1', lista: ['Parcial 1'] };
  const r = trasErrorDeLectura(cargada, 'm1', tieneLista, conError, 'no al día');
  // El campo de asistencia sigue montado: la lista está.
  assert.deepEqual(r.lista, ['Parcial 1']);
  // Pero queda marcada: no se usa para Deshacer ni para guardar la firma.
  assert.equal(r.desactualizada, 'no al día');
  assert.equal(cargada.desactualizada, undefined);
});

test('relectura que falla en la primera carga u otra materia: error con Reintentar', () => {
  assert.equal(trasErrorDeLectura<E>(null, 'm1', tieneLista, conError, 'x'), conError);
  assert.equal(trasErrorDeLectura({ id: 'm2', lista: ['x'] }, 'm1', tieneLista, conError, 'x'), conError);
});
