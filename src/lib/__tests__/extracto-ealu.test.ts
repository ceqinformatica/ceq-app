/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compararPromedios, detectarConflictos, emparejar, filasConfirmadas, leerExtracto, parecido, planDeImportacion } from '../extracto-ealu.ts';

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

// ---------------------------------------------------------------- aplazos del EALU
// Extracto sintético: todavía no hay un extracto real con aplazos (falta probarlo con uno).
const conAplazos = readFileSync(new URL('./fixtures/extracto-ealu-aplazos.txt', import.meta.url), 'utf8');
/** El mismo extracto sin la fila del ausente. */
const sinAus = conAplazos.split('\n').filter((l) => !/AUSENTE/.test(l)).join('\n');
/** El mismo extracto con una fila que de verdad no se puede leer, en lugar del ausente. */
const conIlegible = conAplazos.split('\n').map((l) => (/AUSENTE/.test(l) ? l.replace(/AUS \(AUSENTE\)/, '?? (SIN DATO)') : l)).join('\n');
const MALLA = [
  { id: 's1', nombre: 'Seminario I' },
  { id: 'qg', nombre: 'Química General' },
  { id: 'c1', nombre: 'Cálculo I' },
  { id: 'f1', nombre: 'Física I' },
  { id: 'qa', nombre: 'Química Analítica' },
  { id: 'rn', nombre: 'Recursos Naturales del Paraguay' },
  { id: 'it', nombre: 'Inglés Técnico' },
];
/** Lo que hace la pantalla: leer, emparejar y dejar marcadas las seguras. */
const renglonesDe = (texto: string, materias = MALLA) =>
  emparejar(leerExtracto(texto).filas, materias).map((c) => ({ fila: c.fila, materiaId: c.materia?.id ?? null, incluir: c.materia != null && c.confianza >= 0.75 }));
const fin = (id: string, materia_id: string, nota: number, fecha: string | null = null, origen: 'manual' | 'extracto' = 'manual') =>
  ({ id, materia_id, nota, fecha, origen, tipo: 'final', version: 1 });
const aprobada = (materia_id: string, nota_final: number | null) => ({ materia_id, estado: 'aprobada', nota_final, nota_desde_final: true });

test('lee los aplazos (nota 1) y avisa las filas que no entiende', () => {
  const e = leerExtracto(conAplazos);
  assert.equal(e.promedio, 2.78);
  const notas = e.filas.map((f) => [f.nombre, f.nota]);
  assert.deepEqual(notas, [
    ['Seminario I', null], ['Quimica General', 5], ['Calculo I', 1], ['Calculo I', 4],
    ['Fisica I', 1], ['Fisica I', 1], ['Fisica I', 3],
    ['Recursos Naturales del Paraguay', 1], ['Recursos Naturales del Paraguay', 5], ['Ingles Tecnico', 4],
  ]);
  // Un aplazo en una optativa sigue siendo optativa.
  assert.equal(e.filas[7].optativa, true);
  // Sin número de acta, el número suelto es la nota, no el acta.
  assert.deepEqual([e.filas[9].acta, e.filas[9].nota], [null, 4]);
  // "AUS (AUSENTE)" se lee bien: es un ausente, no una nota ni una fila ilegible.
  assert.deepEqual(e.noLeidas, []);
  assert.equal(e.ausentes?.length, 1);
  assert.match(e.ausentes![0].texto, /^13\) Quimica Analitica .*AUS \(AUSENTE\)$/);
  assert.deepEqual([e.ausentes![0].nombre, e.ausentes![0].fecha], ['Quimica Analitica', '2025-07-18']);
  // "1 (AUSENTE)" tampoco es un aplazo: el ausente se evalúa antes que la nota.
  const conUno = leerExtracto(conAplazos.replace('AUS (AUSENTE)', '1 (AUSENTE)'));
  assert.deepEqual([conUno.ausentes?.length, conUno.filas.length, conUno.noLeidas.length], [1, e.filas.length, 0]);
  // Una fila que de verdad no se entiende sigue en noLeidas.
  const raro = leerExtracto(conIlegible);
  assert.deepEqual([raro.noLeidas.length, raro.ausentes?.length], [1, 0]);
  assert.match(raro.noLeidas[0], /^13\) Quimica Analitica .*\?\? \(SIN DATO\)$/);
  // El extracto viejo (sin aplazos) no tiene filas sin leer, ni falsos saltos: su numeración
  // va por la posición en el plan (1-4, 10, 11, 22…) y los huecos entre niveles son normales.
  assert.deepEqual(leerExtracto(texto).noLeidas, []);
  assert.deepEqual(leerExtracto(texto).saltos, []);
  // Los huecos de un nivel INCOMPLETO tampoco se avisan.
  assert.deepEqual(e.saltos, []);
});

test('las filas con el mismo nombre (aplazos y la aprobada) van a la misma materia', () => {
  const r = renglonesDe(conAplazos);
  const de = (nombre: string) => r.filter((x) => x.fila.nombre === nombre).map((x) => x.materiaId);
  assert.deepEqual(de('Calculo I'), ['c1', 'c1']);
  assert.deepEqual(de('Fisica I'), ['f1', 'f1', 'f1']);
  assert.deepEqual(de('Recursos Naturales del Paraguay'), ['rn', 'rn']);
  // Y todas quedan para importar (antes solo la primera de cada materia).
  const conf = filasConfirmadas(r);
  assert.equal(conf.filter((c) => c.materia.id === 'f1').length, 3);
  assert.equal(conf.length, 10);
});

test('si dos nombres distintos quedan con la misma materia, vale el primero', () => {
  const filas = leerExtracto('1)  Fisica I   01/07/2025   1   4   (CUATRO)\n2)  Fisica Uno   01/12/2025   2   1   (UNO)\n').filas;
  const conf = filasConfirmadas(filas.map((fila) => ({ fila, materiaId: 'f1', incluir: true })));
  assert.deepEqual(conf.map((c) => c.fila.nombre), ['Fisica I']);
});

test('un aplazo del EALU no choca con la nota aprobada cargada a mano', () => {
  const conf = filasConfirmadas(renglonesDe(conAplazos));
  // Cálculo I aprobada a mano con 4, igual que el EALU: sin conflicto aunque el EALU traiga un aplazo antes.
  assert.deepEqual(detectarConflictos(conf, [fin('a', 'c1', 4)], [aprobada('c1', 4)]), []);
  // Física I aprobada a mano con 4 y el EALU dice 3 (con dos aplazos antes): un solo conflicto.
  const choques = detectarConflictos(conf, [fin('b', 'f1', 4), fin('c', 'f1', 1)], [aprobada('f1', 4)]);
  assert.equal(choques.length, 1);
  assert.deepEqual([choques[0].materiaId, choques[0].fila.nota, choques[0].propios.map((p) => p.id), choques[0].aplazos], ['f1', 3, ['b'], 1]);
  // El borrado de lo propio va una sola vez, aunque Física I tenga tres filas.
  const plan = planDeImportacion(conf, [{ materia_id: 'f1', fecha: null, nota: 4 }, { materia_id: 'f1', fecha: null, nota: 1 }], new Set(['f1']), choques);
  assert.deepEqual(plan.borrar, [{ id: 'b', version: 1 }]);
  // Conservar lo mío cuenta una materia, no tres filas.
  assert.equal(planDeImportacion(conf, [], new Set(), choques, { f1: 'mio' }).conservadas, 1);
});

test('los aplazos del EALU se cargan sin duplicar los ya cargados', () => {
  const conf = filasConfirmadas(renglonesDe(conAplazos));
  // Ya tenía cargado a mano un aplazo de Física I sin fecha: cubre uno de los dos del EALU.
  const plan = planDeImportacion(conf, [{ materia_id: 'f1', fecha: null, nota: 1 }], new Set());
  const deF1 = plan.intentos.filter((i) => i.materia_id === 'f1').map((i) => i.nota).sort();
  assert.deepEqual(deF1, [1, 3]);
  assert.equal(plan.repetidas, 1);
  // Los dos aplazos iguales del mismo día se cargan los dos.
  const nuevo = planDeImportacion(conf, [], new Set());
  assert.equal(nuevo.intentos.filter((i) => i.materia_id === 'f1' && i.nota === 1).length, 2);
  assert.deepEqual(nuevo.intentos.filter((i) => i.materia_id === 'c1').map((i) => i.nota), [1, 4]);
});

/** Importa como la pantalla y compara antes de guardar. */
function compararAntes(texto: string, finales: ReturnType<typeof fin>[], estados: ReturnType<typeof aprobada>[], renglones = renglonesDe(texto)) {
  const conf = filasConfirmadas(renglones);
  const existentes = finales.map((f) => ({ materia_id: f.materia_id, fecha: f.fecha, nota: f.nota }));
  const choques = detectarConflictos(conf, finales, estados);
  const plan = planDeImportacion(conf, existentes, new Set(estados.map((e) => e.materia_id)), choques);
  return compararPromedios({ extracto: leerExtracto(texto), renglones, materias: MALLA, finales, estados, plan });
}

test('el EALU cuenta los aplazos: se deduce de sus filas y coincide al importar todo', () => {
  const c = compararAntes(conAplazos, [], []);
  assert.equal(c.formula, 'con');
  assert.equal(c.ealuTraeAplazos, true);
  // 1, 4, 1, 1, 3, 5, 1, 5, 4 → 2,78 (Seminario y Química Analítica no tienen nota).
  assert.equal(c.appConAplazos, 2.78);
  assert.equal(c.appSinAplazos, 4.2);
  assert.equal(c.comparaCon, 'con');
  assert.equal(c.coincide, true);
  assert.deepEqual([c.aplazosDeMas, c.aplazosQueFaltan, c.aprobadasSoloEnApp], [[], [], []]);
  // El ausente de Química Analítica no es una fila sin leer: va aparte.
  assert.deepEqual([c.noLeidas, c.ausentes], [0, 1]);
});

test('aplazos cargados a mano que el EALU no tiene: los dice y se pueden quitar', () => {
  // Además de lo del EALU, cargó a mano dos aplazos de Química General (que el EALU no tiene)
  // y uno de Cálculo I sin fecha (que el EALU sí tiene, así que no sobra).
  const finales = [fin('x1', 'qg', 1, '2024-02-10'), fin('x2', 'qg', 1), fin('x3', 'c1', 1)];
  const c = compararAntes(conAplazos, finales, []);
  assert.equal(c.coincide, false);
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id).sort(), ['x1', 'x2']);
  // El ausente (AUS) se leyó bien y no es un aplazo: no impide ofrecer quitarlos.
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar, c.noLeidas], [true, null, 0]);
  // Sin el ausente da lo mismo.
  const limpio = compararAntes(sinAus, finales, []);
  assert.deepEqual([limpio.puedeQuitarAplazos, limpio.motivoNoQuitar], [true, null]);
  // Con una fila que de verdad no se pudo leer, no se ofrece quitar: podría ser uno de esos aplazos.
  const ilegible = compararAntes(conIlegible, finales, []);
  assert.deepEqual([ilegible.puedeQuitarAplazos, ilegible.motivoNoQuitar, ilegible.noLeidas], [false, 'filasSinLeer', 1]);
  // Sin esos dos, vuelve a coincidir.
  const sinEsos = compararAntes(conAplazos, [fin('x3', 'c1', 1)], []);
  assert.equal(sinEsos.coincide, true);
});

test('aplazos del EALU que quedan afuera se pueden sumar', () => {
  const r = renglonesDe(conAplazos);
  const i = r.findIndex((x) => x.fila.nombre === 'Calculo I' && x.fila.nota === 1);
  const desmarcado = r.map((x, k) => (k === i ? { ...x, incluir: false } : x));
  const c = compararAntes(conAplazos, [], [], desmarcado);
  assert.equal(c.coincide, false);
  assert.deepEqual(c.aplazosQueFaltan, [i]);
  // Una aprobada sin marcar también se cuenta, con su fila.
  const j = r.findIndex((x) => x.fila.nombre === 'Quimica General');
  const sinQg = compararAntes(conAplazos, [], [], r.map((x, k) => (k === j ? { ...x, incluir: false } : x)));
  assert.deepEqual(sinQg.aprobadasQueFaltan, [j]);
});

test('el caso de los 15 aplazos: el EALU sin aplazos coincide con el promedio sin aplazos', () => {
  // Extracto sin aplazos cuyo promedio cuadra con sus filas; cargó a mano 15 aplazos de Física I.
  const ealu = '1)  Fisica I   20/12/2024   1   4   (CUATRO)\n2)  Quimica General   27/06/2024   2   5   (CINCO)\n   PROMEDIO: 4.50\n';
  const quince = Array.from({ length: 15 }, (_, k) => fin(`a${k}`, 'f1', 1));
  const c = compararAntes(ealu, quince, []);
  assert.equal(c.formula, null);
  assert.equal(c.ealuTraeAplazos, false);
  assert.equal(c.appSinAplazos, 4.5);
  assert.equal(c.appConAplazos, 1.41); // (4 + 5 + 15 × 1) / 17
  // No coincide con el principal (con aplazos) pero sí con el sin aplazos: se compara con ese.
  assert.equal(c.comparaCon, 'sin');
  assert.equal(c.coincide, true);
  assert.equal(c.aplazosDeMas.length, 15);
  // El EALU no trae aplazos: no se sabe si los lista, así que no se ofrece quitar ninguno.
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'ealuSinAplazos']);
});

test('el EALU que no cuenta los aplazos se reconoce aunque los liste', () => {
  const ealu = '1)  Fisica I   20/12/2024   1   1   (UNO)\n2)  Fisica I   20/02/2025   2   3   (TRES)\n3)  Quimica General   27/06/2024   3   5   (CINCO)\n   PROMEDIO: 4.00\n';
  const c = compararAntes(ealu, [], []);
  assert.equal(c.formula, 'sin');
  assert.equal(c.comparaCon, 'sin');
  assert.equal(c.app, 4);
  assert.equal(c.appConAplazos, 3);
  assert.equal(c.coincide, true);
});

test('aprobadas cargadas a mano que el EALU no tiene y notas conservadas', () => {
  // Inglés Técnico aprobada a mano con 2 y no se importa su fila; Química General con nota suelta 3 conservada.
  const r = renglonesDe(conAplazos).map((x) => (x.fila.nombre === 'Ingles Tecnico' ? { ...x, incluir: false } : x));
  const conf = filasConfirmadas(r);
  const estados = [{ materia_id: 'it', estado: 'aprobada', nota_final: 2, nota_desde_final: false }, { materia_id: 'qg', estado: 'aprobada', nota_final: 3, nota_desde_final: false }];
  const choques = detectarConflictos(conf, [], estados);
  assert.deepEqual(choques.map((x) => x.materiaId), ['qg']);
  const plan = planDeImportacion(conf, [], new Set(['it', 'qg']), choques, { qg: 'mio' });
  const c = compararPromedios({ extracto: leerExtracto(conAplazos), renglones: r, materias: MALLA, finales: [], estados, plan });
  assert.deepEqual(c.aprobadasSoloEnApp, ['it']);
  assert.equal(c.conservadas, 1);
  assert.equal(c.coincide, false);
});

test('después de importar compara lo guardado tal cual', () => {
  const r = renglonesDe(conAplazos);
  const plan = planDeImportacion(filasConfirmadas(r), [], new Set());
  // Lo que quedó en la base: los intentos importados y las materias aprobadas por el trigger.
  const finales = plan.intentos.map((i, k) => fin(`e${k}`, i.materia_id, i.nota, i.fecha, 'extracto'));
  const mejor = new Map<string, number>();
  for (const i of plan.intentos) if (i.nota >= 2) mejor.set(i.materia_id, Math.max(i.nota, mejor.get(i.materia_id) ?? 0));
  const estados = [...[...mejor].map(([m, n]) => aprobada(m, n)), ...plan.aprobadasSinNota.map((m) => aprobada(m, null))];
  const c = compararPromedios({ extracto: leerExtracto(conAplazos), renglones: r, materias: MALLA, finales, estados, plan: null });
  assert.equal(c.coincide, true);
  assert.equal(c.app, 2.78);
});

test('sin promedio en el PDF no hay nada que comparar', () => {
  const c = compararAntes('1)  Fisica I   20/12/2024   1   4   (CUATRO)\n', [], []);
  assert.equal(c.ealu, null);
  assert.equal(c.coincide, false);
});

test('una fila de aplazo sin materia: no se ofrece quitar el aplazo guardado que le corresponde', () => {
  // Recursos Naturales no está en la malla: sus filas quedan sin materia.
  const malla = MALLA.filter((m) => m.id !== 'rn');
  const r = renglonesDe(conAplazos, malla);
  const conf = filasConfirmadas(r);
  // Ya tenía cargado ese aplazo, pero en otra materia de su malla (la eligió a mano).
  const finales = [fin('y1', 'qg', 1, '2025-02-12')];
  const plan = planDeImportacion(conf, finales.map((f) => ({ materia_id: f.materia_id, fecha: f.fecha, nota: f.nota })), new Set());
  const c = compararPromedios({ extracto: leerExtracto(conAplazos), renglones: r, materias: malla, finales, estados: [], plan });
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['y1']);
  assert.ok(c.aplazosQueFaltan.length > 0);
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'aplazosSinUbicar']);
});

test('los aplazos de una cursada anterior se marcan como tales', () => {
  const finales = [{ ...fin('z1', 'qg', 1, '2023-12-01'), cursada_anterior: true }];
  const c = compararAntes(conAplazos, finales, []);
  assert.deepEqual(c.aplazosDeMas.map((a) => [a.id, a.cursadaAnterior]), [['z1', true]]);
});

test('primero se empareja por fecha en todas las filas, después el resto', () => {
  // Dos aplazos del EALU en Cálculo I: el primero sin ningún guardado de su fecha, el segundo con la fecha de 'k2'.
  const ealu = '1)  Calculo I   01/03/2024   1   1   (UNO)\n2)  Calculo I   01/07/2024   2   1   (UNO)\n   PROMEDIO: 1.00\n';
  // Guardados: k1 sin fecha y k2 con la fecha de la segunda fila, más uno de más (k3, otra fecha).
  const finales = [fin('k2', 'c1', 1, '2024-07-01'), fin('k3', 'c1', 1, '2025-01-01'), fin('k1', 'c1', 1)];
  const c = compararAntes(ealu, finales, []);
  // La segunda fila se queda con k2 por la fecha (aunque k2 venga primero, no se lo gana la
  // primera fila); la primera, con el guardado sin fecha (k1). Sobra k3, que tiene otra fecha.
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['k3']);
});

test('fila partida o perdida en un nivel completo: se avisa por la línea y por el salto', () => {
  const ealu = [
    '                 PRIMER NIVEL (COMPLETO)',
    '1)  Quimica General                    27/06/2024   10002      5   (CINCO)',
    '2)  Computacion y Algoritmia para',
    '    Ingenieria                         24/06/2024   10001      4   (CUATRO)',
    '4)  Calculo I                          02/07/2024   10003      4   (CUATRO)',
    '                 SEGUNDO NIVEL (INCOMPLETO)',
    '10) Fisica I                           20/12/2024   10005      3   (TRES)',
    '14) Quimica Analitica                  18/07/2025   10008      4   (CUATRO)',
    '   PROMEDIO: 4.00',
  ].join('\n');
  const e = leerExtracto(ealu);
  // La fila partida no se inventa: su primera mitad se muestra como no leída…
  assert.deepEqual(e.noLeidas, ['2) Computacion y Algoritmia para']);
  // …y la 3, que no aparece en un nivel completo, se avisa como salto. Los huecos del nivel incompleto no.
  assert.deepEqual(e.saltos, [3]);
  assert.equal(e.filas.length, 4);
  // En la comparación cuentan como filas que no entran en la cuenta.
  const c = compararPromedios({ extracto: e, renglones: [], materias: MALLA, finales: [], estados: [], plan: null });
  assert.equal(c.noLeidas, 2);
});

test('empate de fórmula: si la app da lo mismo con y sin aplazos, se compara con el principal', () => {
  // El EALU no trae aplazos y la app tampoco tiene: con y sin aplazos dan igual.
  const ealu = '1)  Fisica I   20/12/2024   1   4   (CUATRO)\n2)  Quimica General   27/06/2024   2   5   (CINCO)\n   PROMEDIO: 4.50\n';
  const c = compararAntes(ealu, [], []);
  assert.deepEqual([c.formula, c.appConAplazos, c.appSinAplazos, c.comparaCon, c.coincide], [null, 4.5, 4.5, 'con', true]);
  assert.equal(c.puedeQuitarAplazos, false);
  // Si el EALU trae aplazos y su promedio coincide con el de sus filas con aplazos, gana 'con'.
  assert.equal(compararAntes(conAplazos, [], []).formula, 'con');
});

test('una fila ilegible en un nivel completo: su aplazo parece de más, pero no se ofrece quitarlo', () => {
  // Caso del auditor: tres filas de Cálculo I (1, una ilegible y 4) y los tres finales guardados bien.
  const ealu = [
    '                 PRIMER NIVEL (COMPLETO)',
    '1)  Calculo I                          02/03/2024   10001      1   (UNO)',
    '1)  Calculo I                          02/07/2024   10002      ?   (EN BLANCO)',
    '1)  Calculo I                          10/12/2024   10003      4   (CUATRO)',
    '   PROMEDIO: 2.00',
  ].join('\n');
  const finales = [fin('g1', 'c1', 1, '2024-03-02', 'extracto'), fin('g2', 'c1', 1, '2024-07-02'), fin('g3', 'c1', 4, '2024-12-10', 'extracto')];
  const c = compararAntes(ealu, finales, [aprobada('c1', 4)]);
  assert.equal(c.noLeidas, 1);
  // El aplazo de la fila ilegible (g2) parece de más y el promedio coincide por casualidad (1, 1, 4 → 2)…
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['g2']);
  // …pero no se ofrece quitarlo.
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'filasSinLeer']);
});

test('si el promedio ya coincide contando los aplazos, no se ofrece quitarlos', () => {
  // EALU con aplazos (1 y 3 → 2). En la app hay un aplazo de más en Química General (h1), pero el
  // promedio igual coincide porque lo equilibra h2 = 3 en esa misma otra materia: 1, 3, 1, 3 → 2.
  const ealu = '1)  Fisica I   20/12/2024   1   1   (UNO)\n2)  Fisica I   20/02/2025   2   3   (TRES)\n   PROMEDIO: 2.00\n';
  const c = compararAntes(ealu, [fin('h1', 'qg', 1), fin('h2', 'qg', 3)], [aprobada('qg', 3)]);
  assert.equal(c.coincide, true);
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['h1']);
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'yaCoincide']);
});

test('si el promedio del EALU no cuadra con sus filas, no se ofrece quitar', () => {
  const ealu = '1)  Fisica I   20/12/2024   1   1   (UNO)\n2)  Fisica I   20/02/2025   2   3   (TRES)\n   PROMEDIO: 3.70\n';
  const c = compararAntes(ealu, [fin('j1', 'qg', 1)], []);
  assert.equal(c.formula, null);
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'formulaDesconocida']);
});

test('un aplazo cargado en una materia que el EALU da como ausente no se ofrece quitar', () => {
  // Química Analítica: el EALU dice AUS el 18/07/2025. El estudiante la cargó como aplazo.
  for (const fecha of ['2025-07-18', '2025-12-01', null]) {
    const c = compararAntes(conAplazos, [fin('a1', 'qa', 1, fecha), fin('x1', 'qg', 1, '2024-02-10')], []);
    assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['x1'], `fecha ${fecha}`);
    assert.deepEqual(c.aplazosConAusente, ['qa'], `fecha ${fecha}`);
    // El de Química General (sin ausente) sigue pudiéndose quitar.
    assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [true, null], `fecha ${fecha}`);
  }
  // Solo el aplazo de la materia con ausente: no queda nada para quitar.
  const solo = compararAntes(conAplazos, [fin('a1', 'qa', 1, '2025-07-18')], []);
  assert.deepEqual([solo.aplazosDeMas, solo.aplazosConAusente, solo.puedeQuitarAplazos], [[], ['qa'], false]);
});

test('un ausente que no se ubica en la malla bloquea quitar aplazos', () => {
  const raro = conAplazos.replace(/13\) Quimica Analitica(\s+)/, '13) Materia Que No Existe$1');
  const c = compararAntes(raro, [fin('x1', 'qg', 1, '2024-02-10')], []);
  assert.equal(c.ausentes, 1);
  assert.deepEqual([c.puedeQuitarAplazos, c.motivoNoQuitar], [false, 'ausenteSinUbicar']);
});

test('el ausente va a la materia que el estudiante eligió con «Cambiar» para ese nombre', () => {
  // Una fila aprobada de Química Analítica además del ausente, reasignada a mano a Inglés Técnico.
  const conAprobada = conAplazos.replace(/(13\) Quimica Analitica.*\n)/, '$1' + '14) Quimica Analitica                                                   10/12/2025   10009       80   4 (CUATRO)\n');
  const r = renglonesDe(conAprobada).map((x) => (x.fila.nombre === 'Quimica Analitica' ? { ...x, materiaId: 'it', incluir: true } : x));
  const c = compararAntes(conAprobada, [fin('a1', 'it', 1, '2025-07-18'), fin('a2', 'qa', 1, '2025-07-18')], [], r);
  // El aplazo de Inglés Técnico (la materia elegida) no se ofrece quitar; el de Química Analítica sí.
  assert.deepEqual(c.aplazosConAusente, ['it']);
  assert.deepEqual(c.aplazosDeMas.map((a) => a.id), ['a2']);
});
