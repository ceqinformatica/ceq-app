/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agregarVisto, pendienteDelExamen, preguntasDeNota, type NotasMateria } from '../como-te-fue.ts';

const ahora = new Date('2026-12-12T15:00:00Z'); // 12:00 en Paraguay
const materias = new Map<string, NotasMateria>([
  ['fq', { nombre: 'Fisicoquímica', pendientes: 1, rendidas: 1 }],
  ['qa', { nombre: 'Química Analítica', pendientes: 0, rendidas: 3 }],
  ['bq', { nombre: 'Bioquímica', pendientes: 0, rendidas: 0 }],
]);

test('pregunta por exámenes pasados de materias en curso con notas por cargar', () => {
  const r = preguntasDeNota([
    { id: 'a', materia_id: 'fq', titulo: 'Segundo parcial', fecha: '2026-12-11T12:00:00Z' },
    { id: 'b', materia_id: 'bq', titulo: '  ', fecha: '2026-12-09T12:00:00Z' },
  ], materias, new Set(), ahora);
  assert.deepEqual(r.map((p) => [p.eventoId, p.materia, p.titulo, p.hace]), [
    ['a', 'Fisicoquímica', 'Segundo parcial', 'ayer'],
    ['b', 'Bioquímica', 'Examen', 'hace 3 días'],
  ]);
});

test('no pregunta por lo futuro, lo viejo, lo ya respondido ni lo ya cargado', () => {
  const r = preguntasDeNota([
    { id: 'futuro', materia_id: 'fq', titulo: 'Final', fecha: '2026-12-13T12:00:00Z' },
    { id: 'viejo', materia_id: 'fq', titulo: 'Primer parcial', fecha: '2026-11-20T12:00:00Z' },
    { id: 'visto', materia_id: 'fq', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'cargado', materia_id: 'qa', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'otra', materia_id: 'zz', titulo: 'Parcial', fecha: '2026-12-10T12:00:00Z' },
    { id: 'rota', materia_id: 'fq', titulo: 'Parcial', fecha: 'no-es-fecha' },
  ], materias, new Set(['visto']), ahora);
  assert.deepEqual(r, []);
});

test('el más reciente primero, a lo sumo dos', () => {
  const r = preguntasDeNota([
    { id: '1', materia_id: 'fq', titulo: 'A', fecha: '2026-12-05T12:00:00Z' },
    { id: '2', materia_id: 'fq', titulo: 'B', fecha: '2026-12-12T10:00:00Z' },
    { id: '3', materia_id: 'bq', titulo: 'C', fecha: '2026-12-08T12:00:00Z' },
  ], materias, new Set(), ahora);
  assert.deepEqual(r.map((p) => p.eventoId), ['2', '3']);
  assert.equal(r[0].hace, 'hoy');
});

test('agregarVisto no repite y tiene tope', () => {
  assert.deepEqual(agregarVisto(['a', 'b'], 'a'), ['b', 'a']);
  assert.deepEqual(agregarVisto(['a', 'b', 'c'], 'd', 3), ['b', 'c', 'd']);
});

test('entre 7 y 10 días dice "el D/M"', () => {
  const [p] = preguntasDeNota([{ id: 'x', materia_id: 'fq', titulo: 'Parcial', fecha: '2026-12-03T12:00:00Z' }], materias, new Set(), ahora);
  assert.equal(p.hace, 'el 3/12');
});

const eva = (id: string, nombre: string, rendida = false, componente = 'teoria', falto = false) => ({ id, nombre, componente, rendida, falto });
const p1 = eva('p1', 'Primer parcial', true);
const p2 = eva('p2', 'Segundo parcial');
const lab = eva('lab', 'Laboratorio', false, 'laboratorio');

const dos = [eva('p1', 'Primer parcial'), p2];
const cual = (t: string, l: ReturnType<typeof eva>[] = dos) => pendienteDelExamen(t, l)?.id ?? null;

test('el examen de la agenda se une con su evaluación sin nota', () => {
  for (const t of ['Segundo parcial', 'SEGUNDO PARCIAL de Orgánica', '2do parcial', '2.º parcial', '2° Parcial', '2 parcial', 'Parcial 2', 'Parcial II', 'Parcial nro 2', 'Segundo examen parcial', 'Parcial segundo', 'Física 1 - Segundo parcial', 'Física 1 - 2do parcial', '2do parcial 1er semestre', 'Parcial 2 - Física 1']) {
    assert.equal(cual(t), 'p2', t);
    assert.equal(cual(t, [p1, p2, lab]), 'p2', `${t}, con el primero cargado`);
  }
  for (const t of ['Primer parcial', '1er parcial', '1ero parcial', 'Parcial 1ro', '1.er parcial 2do semestre', 'Parcial 1', 'Parcial I de Química II', 'Física 2: primer parcial']) assert.equal(cual(t), 'p1', t);
  assert.equal(cual('Laboratorio', [p1, p2, lab]), 'lab');
  assert.equal(cual('Examen de lab', [p1, p2, lab]), 'lab');
  // El nombre que le puso el estudiante.
  const sem = eva('sem', 'Seminario 2');
  assert.equal(cual('Seminario 2 de Bioquímica', [...dos, sem]), 'sem');
  assert.equal(cual('2do parcial', [p1, eva('x', 'Parcial 2')]), 'x');
});

test('un título sin número no elige ningún parcial', () => {
  for (const t of ['Parcial', 'Prueba corta', 'Examen', 'Parcial de Orgánica', '']) {
    assert.equal(cual(t), null, t);
    // Con el primero ya cargado, "Parcial" puede ser justamente ese: no se ofrece el segundo.
    assert.equal(cual(t, [p1, p2, lab]), null, `${t}, con el primero cargado`);
  }
});

test('el número de la materia, una fecha u otro ordinal no son el número del parcial', () => {
  for (const t of ['Física 2 - Parcial', 'Física 2 parcial', 'Química I parcial', 'Parcial de Física 2', 'Parcial Química II', 'Parcial 1er semestre', 'Parcial segundo semestre', 'Parcial 1/12', 'Parcial 2 de diciembre', 'Parcial 1° de diciembre', 'Parcial 1ro de diciembre', 'Parcial primero de diciembre', 'Parcial 1ero de dic', 'Parcial 2 dic', 'Parcial 2 pm', 'Parcial 2026', 'Parcial de segundo año']) assert.equal(cual(t), null, t);
});

test('si nombra más de uno, no se elige', () => {
  for (const t of ['Parcial 1 y 2', 'Parcial 1, 2', 'Parcial 1 y Parcial 2', 'Primer y segundo parcial', '1er y 2do parcial', '1.º y 2.º parcial', '1 y 2do parcial', '1ero y 2do parcial', '1 y segundo parcial', '1 o 2.º parcial', 'Parcial primero y segundo', 'Primer parcial y laboratorio', 'Recu o Regu', 'Segundo parcial y final']) assert.equal(cual(t, [...dos, lab, eva('recu', 'Recuperatorio')]), null, t);
});

test('sin una candidata única, con nota o faltado, no se elige', () => {
  assert.equal(cual('Primer parcial', [p1, p2]), null, 'ya tiene nota');
  assert.equal(cual('Tercer parcial'), null, 'no existe');
  assert.equal(cual('Primer parcial', [eva('p1', 'Primer parcial', false, 'teoria', true), p2]), null, 'faltó');
  // Dos con el mismo número o el mismo nombre, aunque una ya tenga nota.
  assert.equal(cual('Segundo parcial', [p2, eva('otro', 'Segundo parcial', true)]), null);
  assert.equal(cual('2do parcial', [p2, eva('otro', 'Parcial 2')]), null);
  assert.equal(cual('Laboratorio', [lab, eva('lab2', 'Laboratorio', false, 'laboratorio')]), null);
  assert.equal(cual('Examen de lab', [eva('l1', 'Lab A', true, 'laboratorio'), eva('l2', 'Lab B', false, 'laboratorio')]), null);
  assert.equal(cual('Laboratorio 2', [lab]), null);
  assert.equal(cual('Seminario 1 y 2', [eva('s1', 'Seminario 1')]), null);
  assert.equal(cual('Laboratorio'), null);
  for (const t of ['Final', 'Examen final (2.º llamado)', 'Final 2do llamado']) assert.equal(cual(t), null, t);
  assert.equal(cual('Parcial', []), null);
});

test('primero el tipo: Recu y Regu van con los suyos, aunque nombren un parcial', () => {
  const recu = eva('recu', 'Recuperatorio');
  const regu = eva('regu', 'Regularización');
  for (const t of ['Recuperatorio', 'Recu de Orgánica', 'Recuperatorio del segundo parcial', 'Recuperación 2do parcial']) {
    assert.equal(cual(t, [p1, p2, recu]), 'recu', t);
    assert.equal(cual(t, [p1, p2]), null, `${t}, sin Recu cargado`);
  }
  assert.equal(cual('Regularización del primer parcial', [eva('p1', 'Primer parcial'), p2, regu]), 'regu');
  // "Recursantes" no es un Recu.
  assert.equal(cual('Segundo parcial recursantes', [p1, p2, recu]), 'p2');
});
