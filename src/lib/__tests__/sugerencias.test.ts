/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detalleSugerencias, ordenarSugerencias, respondidas, respuestaVisible } from '../sugerencias.ts';

const sg = (estado: 'recibida' | 'en_revision' | 'respondida', created_at: string, respuesta: string | null = null) => ({ estado, created_at, respuesta });

test('las más nuevas primero', () => {
  const l = ordenarSugerencias([sg('recibida', '2026-12-01T10:00:00Z'), sg('respondida', '2026-12-05T10:00:00Z', 'Sí')]);
  assert.equal(l[0].created_at, '2026-12-05T10:00:00Z');
});

test('cuenta como respondida solo con respuesta escrita', () => {
  assert.equal(respondidas([sg('respondida', 'a', 'Listo'), sg('respondida', 'b', '  '), sg('en_revision', 'c')]), 1);
});

test('texto de la tarjeta', () => {
  assert.equal(detalleSugerencias([]), 'Mandale tu sugerencia o reclamo al CEQ.');
  assert.equal(detalleSugerencias([sg('recibida', 'a')]), 'Tu sugerencia está en manos del CEQ.');
  assert.equal(detalleSugerencias([sg('recibida', 'a'), sg('en_revision', 'b')]), 'Tus 2 sugerencias están en manos del CEQ.');
  assert.equal(detalleSugerencias([sg('respondida', 'a', 'Sí'), sg('recibida', 'b')]), 'El CEQ respondió 1 de tus sugerencias.');
});

test('la respuesta se ve solo cuando está respondida', () => {
  assert.equal(respuestaVisible(sg('en_revision', 'a', 'Borrador del CEQ')), null);
  assert.equal(respuestaVisible(sg('recibida', 'a', 'Borrador')), null);
  assert.equal(respuestaVisible(sg('respondida', 'a', ' Sí, lo vemos ')), 'Sí, lo vemos');
});
