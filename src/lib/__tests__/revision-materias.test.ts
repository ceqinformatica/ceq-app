import test from 'node:test';
import assert from 'node:assert/strict';
import { aRevisar, marcasLocalesParaSubir, MATERIAS_A_REVISAR, textoRevisada } from '../revision-materias.ts';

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

test('M21: sube solo las marcas locales que siguen en la lista y nadie marcó', () => {
  const visibles = new Set(['a', 'b', 'c']);
  assert.deepEqual(marcasLocalesParaSubir(['a', 'b', 'x', 'a', 3], new Set(['b']), visibles), ['a']);
  assert.deepEqual(marcasLocalesParaSubir(null, new Set(), visibles), []);
  assert.deepEqual(marcasLocalesParaSubir('a', new Set(), visibles), []);
});

test('M21: texto de quién la revisó', () => {
  const en = new Date(2026, 11, 18, 10).toISOString();
  assert.equal(textoRevisada({ porId: 'yo', porNombre: 'Josie', en }, 'yo'), 'Revisada por vos el 18/12');
  assert.equal(textoRevisada({ porId: 'otra', porNombre: ' Ana ', en }, 'yo'), 'Revisada por Ana el 18/12');
  assert.equal(textoRevisada({ porId: null, porNombre: null, en }, 'yo'), 'Revisada el 18/12');
  assert.equal(textoRevisada({ porId: 'otra', porNombre: '', en: 'x' }, null), 'Revisada');
});
