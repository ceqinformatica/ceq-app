/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularProgreso, elegiblesParaCursar, sinHistorial, materiasContadas, estaDesbloqueada, promedioGeneral, seDesbloquean, efectoDeAprobar, type EstadoEstudiante, type Materia, type Prerrequisito } from '../progreso.ts';

const materias: Materia[] = [
  { id: 'a', nombre: 'Química General', semestre: 1, horas: 90 },
  { id: 'b', nombre: 'Química Orgánica I', semestre: 2, horas: 90 },
  { id: 'c', nombre: 'Química Orgánica II', semestre: 3, horas: 60 },
  { id: 'o1', nombre: 'Optativa 1', semestre: 8, horas: 30, grupoOptativaId: 'g' },
  { id: 'o2', nombre: 'Optativa 2', semestre: 8, horas: 30, grupoOptativaId: 'g' },
  { id: 'o3', nombre: 'Optativa 3', semestre: 8, horas: 30, grupoOptativaId: 'g' },
];
const grupos = [{ id: 'g', nombre: 'Optativas', cantidadExigida: 2 }];
const prer: Prerrequisito[] = [
  { materiaId: 'b', requiereId: 'a', tipo: 'firmada' },
  { materiaId: 'c', requiereId: 'b', tipo: 'aprobada' },
];
const est = (o: Record<string, EstadoEstudiante>) => new Map(Object.entries(o));

test('desbloqueo por prerrequisitos', () => {
  const e = est({ a: { estado: 'firmada' } });
  assert.equal(estaDesbloqueada('b', prer, e), true);
  assert.equal(estaDesbloqueada('c', prer, e), false);
  assert.deepEqual(seDesbloquean('b', 'aprobada', prer, est({ a: { estado: 'aprobada' }, b: { estado: 'firmada' } })), ['c']);
});

test('progreso por materias con optativas', () => {
  // 3 obligatorias + 2 optativas exigidas = 5; aprobadas: a, o1, o2, o3 (solo cuentan 2) -> 3/5
  const p = calcularProgreso(materias, grupos, est({ a: { estado: 'aprobada' }, o1: { estado: 'aprobada' }, o2: { estado: 'aprobada' }, o3: { estado: 'aprobada' } }));
  assert.equal(p.total, 5);
  assert.equal(p.aprobado, 3);
  assert.equal(p.porcentaje, 60);
  assert.equal(p.optativas[0].aprobadas, 3);
});

test('progreso por horas', () => {
  const p = calcularProgreso(materias, grupos, est({ a: { estado: 'aprobada' } }), 'horas');
  assert.equal(p.total, 300);
  assert.equal(p.porcentaje, 30);
});

test('promedio general', () => {
  const e = est({ a: { estado: 'aprobada', notaFinal: 5 }, b: { estado: 'aprobada', notaFinal: 3 }, c: { estado: 'firmada' } });
  assert.equal(promedioGeneral(materias, e), 4);
  assert.equal(promedioGeneral(materias, e, 'horas'), 4);
});

test('materias contadas coincide con el porcentaje (optativas hasta lo exigido)', () => {
  const p = calcularProgreso(materias, grupos, est({ a: { estado: 'aprobada' }, o1: { estado: 'aprobada' }, o2: { estado: 'aprobada' }, o3: { estado: 'aprobada' } }));
  assert.deepEqual(materiasContadas(p), { aprobadas: 3, total: 5 });
});

test('marcar las que curso: sin estado y con correlativas cumplidas', () => {
  const ids = materias.map((m) => m.id);
  // Nada cargado: solo las que no tienen correlativas.
  assert.deepEqual(elegiblesParaCursar(ids, prer, est({})), ['a', 'o1', 'o2', 'o3']);
  // a firmada: b se habilita (pide a firmada), c no (pide b aprobada); a ya tiene estado.
  assert.deepEqual(elegiblesParaCursar(ids, prer, est({ a: { estado: 'firmada' }, o1: { estado: 'cursando' } })), ['b', 'o2', 'o3']);
  // Una fila 'pendiente' cuenta como sin estado.
  assert.deepEqual(elegiblesParaCursar(['a'], prer, est({ a: { estado: 'pendiente' } })), ['a']);
});

test('sinHistorial: solo si no hay nada aprobado, firmado ni en curso', () => {
  assert.equal(sinHistorial([]), true);
  assert.equal(sinHistorial([{ estado: 'pendiente' }, { estado: 'pendiente' }]), true);
  assert.equal(sinHistorial(new Map([['a', { estado: 'cursando' }]]).values()), false);
  assert.equal(sinHistorial([{ estado: 'pendiente' }, { estado: 'aprobada' }]), false);
  assert.equal(sinHistorial([{ estado: 'firmada' }]), false);
});

test('efectoDeAprobar separa lo que se habilita al firmar, al aprobar y lo que también pide otras (auditoría 16/12)', () => {
  // Biología habilita Micro General (solo pide Biología) y Micro de Alimentos (pide Biología y Química).
  const pre: Prerrequisito[] = [
    { materiaId: 'micro-gral', requiereId: 'bio', tipo: 'aprobada' },
    { materiaId: 'micro-alim', requiereId: 'bio', tipo: 'aprobada' },
    { materiaId: 'micro-alim', requiereId: 'quimica', tipo: 'aprobada' },
    { materiaId: 'optativa', requiereId: 'micro-alim', tipo: 'aprobada' },
    { materiaId: 'lab-bio', requiereId: 'bio', tipo: 'firmada' },
  ];
  const r = efectoDeAprobar('bio', pre, new Map());
  assert.deepEqual(r.alAprobar, ['micro-gral']);
  assert.deepEqual(r.alFirmar, ['lab-bio']);
  assert.deepEqual(r.ya, []);
  assert.deepEqual(r.faltanOtras, [{ id: 'micro-alim', faltan: ['quimica'] }]);
  // Con Biología firmada, lo que pide la firma ya se puede cursar; con Química aprobada, Micro de Alimentos se habilita al aprobar.
  const r2 = efectoDeAprobar('bio', pre, new Map([['bio', { estado: 'firmada' as const }], ['quimica', { estado: 'aprobada' as const }]]));
  assert.deepEqual(r2.ya, ['lab-bio']);
  assert.deepEqual(r2.alAprobar.sort(), ['micro-alim', 'micro-gral']);
  assert.deepEqual(r2.faltanOtras, []);
  // Ya aprobada: todo lo que pedía solo Biología está en "ya".
  const r3 = efectoDeAprobar('bio', pre, new Map([['bio', { estado: 'aprobada' as const }]]));
  assert.deepEqual(r3.ya.sort(), ['lab-bio', 'micro-gral']);
  assert.deepEqual(r3.alAprobar, []);
});

test('aviso de correlativas al aprobar en lote (M15)', async () => {
  const { aprobadasConCorrelativasPendientes, textoCorrelativasPendientes } = await import('../progreso.ts');
  // c pide b aprobada; b pide a firmada.
  const despues = (o: Record<string, 'firmada' | 'aprobada'>) => (id: string) => o[id];
  // Se aprueban b y c juntas sin a: b queda con correlativa pendiente, c no (b ya aprobada en el lote).
  assert.deepEqual(aprobadasConCorrelativasPendientes(['b', 'c'], prer, despues({ b: 'aprobada', c: 'aprobada' })), ['b']);
  // Con a firmada, nada que avisar.
  assert.deepEqual(aprobadasConCorrelativasPendientes(['b', 'c'], prer, despues({ a: 'firmada', b: 'aprobada', c: 'aprobada' })), []);
  // Solo c, con b firmada (pide aprobada): aviso.
  assert.deepEqual(aprobadasConCorrelativasPendientes(['c', 'c'], prer, despues({ a: 'aprobada', b: 'firmada', c: 'aprobada' })), ['c']);
  // Sin correlativas, nunca.
  assert.deepEqual(aprobadasConCorrelativasPendientes(['a', 'o1'], prer, despues({})), []);

  assert.equal(textoCorrelativasPendientes([]), null);
  assert.match(textoCorrelativasPendientes(['Física II'])!, /^Física II tiene correlativas que no figuran aprobadas\./);
  assert.match(textoCorrelativasPendientes(['A', 'B'])!, /^A y B tienen /);
  assert.match(textoCorrelativasPendientes(['A', 'B', 'C'])!, /^A, B y C tienen /);
  assert.match(textoCorrelativasPendientes(['A', 'B', 'C', 'D', 'E'])!, /^A, B y 3 más tienen /);
});
