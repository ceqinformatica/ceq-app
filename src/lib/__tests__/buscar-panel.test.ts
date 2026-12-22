import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coincide } from '../buscar-panel.ts';

test('busca sin tildes ni mayúsculas y exige todas las palabras', () => {
  assert.equal(coincide('', 'Avisos'), true);
  assert.equal(coincide('TRAMITES', 'Guía de trámites'), true);
  assert.equal(coincide('guia costos', 'Guía de trámites', 'Pasos, requisitos, plazos y costos'), true);
  assert.equal(coincide('guia zzz', 'Guía de trámites'), false);
  assert.equal(coincide('nota', 'Reglamento', undefined, 'notas mínimas'), true);
});
