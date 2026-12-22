import test from 'node:test';
import assert from 'node:assert/strict';
import { aRevisar, marcasLocalesParaSubir, MATERIAS_A_REVISAR, ordenarParaRevisar, textoRevisada, textoValidada } from '../revision-materias.ts';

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

test('textoValidada dice quién lo anotó y cuándo', () => {
  const en = new Date(2026, 11, 18, 10).toISOString();
  assert.equal(textoValidada({ porId: 'yo', porNombre: 'Josie', en }, 'yo'), 'Confirmada con la Secretaría (lo anotaste vos el 18/12)');
  assert.equal(textoValidada({ porId: 'otra', porNombre: 'Ana', en }, 'yo'), 'Confirmada con la Secretaría (lo anotó Ana el 18/12)');
  // Sin nombre (por ejemplo, borró su cuenta): queda la fecha.
  assert.equal(textoValidada({ porId: null, porNombre: null, en }, 'yo'), 'Confirmada con la Secretaría (anotada el 18/12)');
  assert.equal(textoValidada({ porId: null, porNombre: null, en: 'x' }, 'yo'), 'Confirmada con la Secretaría');
});

test('Trabajo de Grado de Nutrición es la única prioridad y su carrera va primero', () => {
  assert.deepEqual(MATERIAS_A_REVISAR.filter((m) => m.prioridad).map((m) => `${m.sigla} ${m.nombre}`), ['N Trabajo de Grado']);
  const r = (sigla: string, nombre: string) => aRevisar(sigla, nombre)!;
  const items = [
    { carrera: 'Farmacia', revisar: r('F', 'Radiofarmacia') },
    { carrera: 'Nutrición', revisar: r('N', 'Alimentación y Cultura') },
    { carrera: 'Nutrición', revisar: r('N', 'Trabajo de Grado') },
    { carrera: 'Bioquímica', revisar: r('B', 'Bioinformática') },
  ];
  const g = ordenarParaRevisar(items);
  assert.deepEqual(g.map((x) => x.carrera), ['Nutrición', 'Farmacia', 'Bioquímica']);
  assert.deepEqual(g[0].items.map((i) => i.revisar.nombre), ['Trabajo de Grado', 'Alimentación y Cultura']);
});
