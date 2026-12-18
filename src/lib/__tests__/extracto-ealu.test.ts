/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectarConflictos, emparejar, leerExtracto, parecido, planDeImportacion } from '../extracto-ealu.ts';

const texto = readFileSync(new URL('./fixtures/extracto-ealu.txt', import.meta.url), 'utf8');

test('lee carrera, plan, filas y promedio', () => {
  const e = leerExtracto(texto);
  assert.equal(e.carrera, 'INGENIERIA QUIMICA');
  assert.equal(e.plan, 2018);
  assert.equal(e.promedio, 4.28);
  assert.equal(e.filas.length, 10);
  const fq = e.filas.find((f) => f.nombre === 'Fisicoquimica')!;
  assert.deepEqual(
    { fecha: fq.fecha, acta: fq.acta, puntaje: fq.puntaje, nota: fq.nota, bloque: fq.bloque },
    { fecha: '2026-06-16', acta: '62042', puntaje: 65, nota: 3, bloque: 'QUINTO NIVEL' },
  );
  const sem = e.filas.find((f) => f.nombre === 'Seminario I')!;
  assert.equal(sem.nota, null);
  const opt = e.filas.find((f) => f.numero === 27)!;
  assert.equal(opt.nombre, 'Recursos Naturales del Paraguay');
  assert.equal(opt.optativa, true);
  const ext = e.filas.find((f) => f.numero === 28)!;
  assert.equal(ext.fecha, '2026-11-09');
  assert.equal(ext.acta, null);
});

test('parecido ignora tildes y respeta los números', () => {
  assert.equal(parecido('Quimica Inorganica', 'Química Inorgánica'), 1);
  assert.equal(parecido('Fisica I', 'Física II'), 0);
  assert.equal(parecido('Calculo I', 'Cálculo 1'), 1);
});

test('empareja con las materias del plan', () => {
  const materias = [
    { id: 'qg', nombre: 'Química General' },
    { id: 'f1', nombre: 'Física I' },
    { id: 'f2', nombre: 'Física II' },
    { id: 'mic', nombre: 'Metodología de la Investigación Científica' },
  ];
  const r = emparejar(leerExtracto(texto).filas, materias);
  const de = (n: string) => r.find((c) => c.fila.nombre === n)!;
  assert.equal(de('Quimica General').materia?.id, 'qg');
  assert.equal(de('Fisica I').materia?.id, 'f1');
  assert.equal(de('Metodologia de la Investigacion Cientifica').confianza, 1);
  assert.equal(de('Fisicoquimica').materia, null);
});

test('prefiere la coincidencia exacta aunque venga después', () => {
  const filas = leerExtracto('1)  Bioquimica   01/07/2025   1   4   (CUATRO)\n').filas;
  const r = emparejar(filas, [
    { id: 'ib', nombre: 'Ingeniería Bioquímica' },
    { id: 'bq', nombre: 'Bioquímica' },
  ]);
  assert.equal(r[0].materia?.id, 'bq');
  assert.equal(r[0].confianza, 1);
});

test('plan de importación: intentos, aprobadas sin nota y repetidas', () => {
  const r = emparejar(leerExtracto(texto).filas, [
    { id: 'qg', nombre: 'Química General' },
    { id: 'f1', nombre: 'Física I' },
    { id: 's1', nombre: 'Seminario I' },
  ]);
  const qg = r.find((c) => c.materia?.id === 'qg')!;
  const plan = planDeImportacion(r, [{ materia_id: qg.materia!.id, fecha: qg.fila.fecha, nota: qg.fila.nota! }], new Set());
  assert.deepEqual(plan.intentos.map((i) => i.materia_id), ['f1']);
  assert.deepEqual(plan.aprobadasSinNota, ['s1']);
  assert.equal(plan.repetidas, 1);
  // Ya aprobada a mano: no se vuelve a marcar.
  assert.deepEqual(planDeImportacion(r, [], new Set(['s1'])).aprobadasSinNota, []);
});

const fila = (nota: number | null, fecha: string | null = '2024-06-24') => ({ numero: 1, nombre: 'X', fecha, acta: null, puntaje: null, nota, bloque: null, optativa: false });

test('el EALU choca con una nota aprobada cargada a mano y conserva los aplazos', () => {
  const confirmadas = [{ fila: fila(5), materia: { id: 'm1' } }];
  const finales = [
    { id: 'a', materia_id: 'm1', fecha: null, nota: 1, origen: 'manual' as const, tipo: 'final' },
    { id: 'b', materia_id: 'm1', fecha: null, nota: 4, origen: 'manual' as const, tipo: 'final' },
  ];
  const cs = detectarConflictos(confirmadas, finales, []);
  assert.equal(cs.length, 1);
  assert.deepEqual(cs[0].propios.map((p) => p.id), ['b']);
  assert.equal(cs[0].aplazos, 1);
  // Gana el EALU: se borra solo el aprobado distinto y se carga el del EALU.
  const ealu = planDeImportacion(confirmadas, finales.map((f) => ({ materia_id: f.materia_id, fecha: f.fecha, nota: f.nota })), new Set(['m1']), cs, { m1: 'ealu' });
  assert.deepEqual(ealu.borrar.map((b) => b.id), ['b']);
  assert.equal(ealu.intentos.length, 1);
  // Por defecto (sin elección) también manda el EALU.
  assert.deepEqual(planDeImportacion(confirmadas, [], new Set(), cs).borrar.map((b) => b.id), ['b']);
  // Gana lo mío: no se toca nada.
  const mio = planDeImportacion(confirmadas, [], new Set(), cs, { m1: 'mio' });
  assert.deepEqual([mio.borrar, mio.intentos, mio.conservadas], [[], [], 1]);
});

test('lo cargado a mano que coincide con el EALU no es conflicto ni se duplica', () => {
  const confirmadas = [{ fila: fila(4, '2024-06-24'), materia: { id: 'm1' } }];
  // Misma nota, sin fecha: es lo mismo.
  const finales = [{ id: 'a', materia_id: 'm1', fecha: null, nota: 4, origen: 'manual' as const, tipo: 'final' }];
  assert.deepEqual(detectarConflictos(confirmadas, finales, []), []);
  const plan = planDeImportacion(confirmadas, [{ materia_id: 'm1', fecha: null, nota: 4 }], new Set(['m1']));
  assert.deepEqual([plan.intentos.length, plan.repetidas], [0, 1]);
  // Los importados antes, o los aplazos solos, tampoco chocan.
  assert.deepEqual(detectarConflictos(confirmadas, [{ id: 'x', materia_id: 'm1', fecha: '2024-06-24', nota: 3, origen: 'extracto' as const, tipo: 'final' }], []), []);
  assert.deepEqual(detectarConflictos(confirmadas, [{ id: 'y', materia_id: 'm1', fecha: null, nota: 1, origen: 'manual' as const, tipo: 'final' }], []), []);
  // Una fila APR (sin nota) no discrepa con nada.
  assert.deepEqual(detectarConflictos([{ fila: fila(null), materia: { id: 'm1' } }], [{ id: 'z', materia_id: 'm1', fecha: null, nota: 3, origen: 'manual' as const, tipo: 'final' }], []), []);
});

test('una materia aprobada a mano con otra nota (sin finales) choca con el EALU', () => {
  const confirmadas = [{ fila: fila(5), materia: { id: 'm1' } }];
  const cs = detectarConflictos(confirmadas, [], [{ materia_id: 'm1', estado: 'aprobada', nota_final: 3 }]);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].notaSuelta, 3);
  assert.deepEqual(detectarConflictos(confirmadas, [], [{ materia_id: 'm1', estado: 'cursando', nota_final: null }]), []);
});

test('un importado corregido y una diferencia solo de fecha no generan preguntas ni duplicados', () => {
  const confirmadas = [{ fila: fila(4, '2024-06-24'), materia: { id: 'm1' } }];
  // Importado con 4, corregido a 3: la nota viene de un final (nota_desde_final).
  const corregido = [{ id: 'x', materia_id: 'm1', fecha: '2024-06-24', nota: 3, nota_extracto: 4, origen: 'extracto' as const, tipo: 'final' }];
  assert.deepEqual(detectarConflictos(confirmadas, corregido, [{ materia_id: 'm1', estado: 'aprobada', nota_final: 3, nota_desde_final: true }]), []);
  // Misma nota con otra fecha cargada a mano: es lo mismo, no se borra ni se repite.
  const manual = [{ id: 'y', materia_id: 'm1', fecha: '2024-07-01', nota: 4, origen: 'manual' as const, tipo: 'final' }];
  assert.deepEqual(detectarConflictos(confirmadas, manual, []), []);
  const plan = planDeImportacion(confirmadas, [{ materia_id: 'm1', fecha: '2024-07-01', nota: 4 }], new Set(['m1']));
  assert.deepEqual([plan.intentos.length, plan.repetidas], [0, 1]);
});

test('una fecha imposible (31/02) no se guarda: la fila queda sin fecha', () => {
  const linea = texto.split(/\r?\n/).find((l) => l.includes('Fisicoquimica'))!;
  const e = leerExtracto(linea.replace(/\d{2}\/\d{2}\/\d{4}/, '31/02/2026'));
  assert.equal(e.filas.length, 1);
  assert.equal(e.filas[0].fecha, null);
  assert.equal(e.filas[0].nota, 3);
});

test('dos aplazos iguales de la misma materia se cargan los dos, y al reimportar no se duplican', () => {
  const fila = (fecha: string, nota: number) => ({ fila: { nombre: 'Física I', nota, fecha, acta: null, semestre: null } as never, materia: { id: 'fis' } });
  const filas = [fila('2026-02-10', 1), fila('2026-07-15', 1), fila('2026-12-05', 4)];
  const primera = planDeImportacion(filas, [], new Set());
  assert.equal(primera.intentos.length, 3);
  assert.equal(primera.repetidas, 0);
  // Ya guardados los tres: reimportar no agrega nada.
  const guardados = primera.intentos.map((i) => ({ materia_id: i.materia_id, fecha: i.fecha, nota: i.nota }));
  const segunda = planDeImportacion(filas, guardados, new Set());
  assert.equal(segunda.intentos.length, 0);
  assert.equal(segunda.repetidas, 3);
  // Con un aplazo cargado a mano sin fecha, cubre uno y el otro se carga.
  const mano = planDeImportacion(filas, [{ materia_id: 'fis', fecha: null, nota: 1 }], new Set());
  assert.deepEqual(mano.intentos.map((i) => `${i.fecha}:${i.nota}`), ['2026-07-15:1', '2026-12-05:4']);
});
