import test from 'node:test';
import assert from 'node:assert/strict';
import { aRevisar, MATERIAS_A_REVISAR } from '../revision-materias.ts';

test('la lista tiene las 24 materias de la auditoría, sin repetidas', () => {
  assert.equal(MATERIAS_A_REVISAR.length, 24);
  const claves = MATERIAS_A_REVISAR.map((m) => `${m.sigla}|${m.nombre}`);
  assert.equal(new Set(claves).size, 24);
});

test('reconoce la materia sin importar tildes, mayúsculas ni la sigla en minúscula', () => {
  assert.ok(aRevisar('iq', 'bioquimica'));
  assert.ok(aRevisar('IQ', 'Bioquímica'));
  assert.equal(aRevisar('F', 'Bioquímica'), undefined);
  assert.equal(aRevisar(null, 'Bioquímica'), undefined);
});

test('la misma materia en dos carreras se distingue por la sigla', () => {
  assert.equal(aRevisar('QI', 'Gestión de Calidad')?.sigla, 'QI');
  assert.equal(aRevisar('CTA', 'Gestión de Calidad')?.sigla, 'CTA');
});
