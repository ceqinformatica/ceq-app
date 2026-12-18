/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASISTENCIA_CUMPLIDA, calcularFirmaConNotas, conParcialesMinimos, esAsistenciaContada, esAsistenciaCumplida, esPredefinida, esSinClases, esSoloLaboratorio, idPredefinido, loQueSePierde } from '../firma-carga.ts';
import { periodosParaFinales, promedios, recuReguDespuesDeFinal } from '../finales.ts';
import { evaluarAsistencia } from '../firma.ts';
import type { EstadoEstudiante } from '../progreso.ts';

type E = { id: string; nombre: string; componente: string; rendida: boolean };
const crear = (nombre: string, orden: number): E => ({ id: idPredefinido(orden), nombre, componente: 'teoria', rendida: false });

test('sin parciales aparecen el primero y el segundo, pendientes', () => {
  const r = conParcialesMinimos<E>([], crear);
  assert.deepEqual(r.map((e) => e.nombre), ['Primer parcial', 'Segundo parcial']);
  assert.ok(r.every((e) => esPredefinida(e) && !e.rendida));
});

test('con un parcial se agrega solo el segundo, antes del laboratorio', () => {
  const r = conParcialesMinimos<E>([
    { id: 'a', nombre: 'Parcial 1', componente: 'teoria', rendida: true },
    { id: 'l', nombre: 'Laboratorio', componente: 'laboratorio', rendida: true },
  ], crear);
  assert.deepEqual(r.map((e) => e.nombre), ['Parcial 1', 'Segundo parcial', 'Laboratorio']);
});

test('con dos parciales (o más) no se agrega nada; el recuperatorio no cuenta como parcial', () => {
  const dos: E[] = [
    { id: 'a', nombre: 'P1', componente: 'teoria', rendida: true },
    { id: 'b', nombre: 'P2', componente: 'teoria', rendida: false },
  ];
  assert.equal(conParcialesMinimos(dos, crear), dos);
  const r = conParcialesMinimos<E>([{ id: 'r', nombre: 'Recuperatorio', componente: 'teoria', rendida: true }], crear);
  assert.deepEqual(r.map((e) => e.nombre), ['Primer parcial', 'Segundo parcial', 'Recuperatorio']);
});

test('la casilla de asistencia cumple el mínimo y no se confunde con la contada', () => {
  assert.ok(esAsistenciaCumplida(ASISTENCIA_CUMPLIDA));
  assert.ok(!esAsistenciaContada(ASISTENCIA_CUMPLIDA));
  assert.ok(!esAsistenciaCumplida({ clases_dictadas: 1, clases_asistidas: 1, clases_totales: null }));
  assert.ok(esAsistenciaContada({ clases_dictadas: 1, clases_asistidas: 1, clases_totales: null }));
  const r = evaluarAsistencia({ clasesDictadas: 1, clasesAsistidas: 1, clasesTotales: 0 }, 75);
  assert.equal(r.porcentaje, 100);
  assert.equal(r.faltasDisponibles, null);
  assert.equal(r.semaforo, 'verde');
});

test('Regu después de rendir un final no vale (ejemplo de Josie)', () => {
  const final1 = { periodo: '2026-2', llamado: 1, tipo: 'final', nota: 4 };
  const regu2 = { periodo: '2026-2', llamado: 2, tipo: 'regularizacion', nota: null };
  assert.equal(recuReguDespuesDeFinal([regu2, final1]), regu2);
  // Al revés sí: regularizó en el 1.º y rindió el final en el 2.º.
  assert.equal(recuReguDespuesDeFinal([{ ...regu2, llamado: 1 }, { ...final1, llamado: 2 }]), null);
  // También entre semestres: final en el anterior, Regu en este.
  assert.ok(recuReguDespuesDeFinal([{ ...final1, periodo: '2026-1', nota: 1 }, { ...regu2, llamado: 1 }]));
});

test('semestres para cargar finales: desde la firma hasta hoy', () => {
  assert.deepEqual(periodosParaFinales('2026-2', '2026-2'), ['2026-2']);
  // Firmó en el 1.º: el 2.º es el semestre opuesto.
  assert.deepEqual(periodosParaFinales('2026-1', '2026-2'), ['2026-2', '2026-1']);
  // Sin saber cuándo firmó: este y el anterior.
  assert.deepEqual(periodosParaFinales(null, '2026-2'), ['2026-2', '2026-1']);
  // Como mucho cuatro desde la firma, más los que tienen finales.
  assert.deepEqual(periodosParaFinales('2023-1', '2026-2', ['2022-2']), ['2026-2', '2024-2', '2024-1', '2023-2', '2023-1', '2022-2']);
});

test('un final aprobado no cuenta si la materia volvió a firmada', () => {
  const estados = new Map<string, EstadoEstudiante>([['a', { estado: 'firmada' }], ['b', { estado: 'aprobada', notaFinal: 4 }]]);
  const p = promedios([{ id: 'a' }, { id: 'b' }], estados, [
    { materiaId: 'a', nota: 5 },
    { materiaId: 'a', nota: 1 },
    { materiaId: 'b', nota: 4 },
  ]);
  assert.equal(p.sinAplazos, 4);
  assert.equal(p.conAplazos, 2.5); // (1 + 4) / 2
});

test('si cargó primero el segundo parcial, falta el primero (sin duplicar)', () => {
  const r = conParcialesMinimos<E>([{ id: 'b', nombre: 'Segundo parcial', componente: 'teoria', rendida: true }], crear);
  assert.deepEqual(r.map((e) => e.nombre), ['Segundo parcial', 'Primer parcial']);
});

test('semestre opuesto: solo si quedan llamados y no llegó al Art. 62', async () => {
  const { semestreOpuesto } = await import('../finales.ts');
  const f = (llamado: number, nota: number | null, tipo = 'final', periodo = '2026-1') => ({ llamado, nota, tipo, periodo, cursada_anterior: false });
  // Sin firma y sin llamados usados: puede, con los 3.
  assert.deepEqual(semestreOpuesto({ finales: [], periodoActual: '2026-2' }), { puede: true, motivo: null, llamadosRestantes: 3 });
  // Un aplazo: le quedan 2.
  assert.equal(semestreOpuesto({ finales: [f(1, 1)], periodoActual: '2026-2' }).llamadosRestantes, 2);
  // Regu + 2 aplazos: la Regu es un parcial, le queda 1 final (pedido de Josie).
  assert.deepEqual(semestreOpuesto({ finales: [f(1, null, 'regularizacion'), f(2, 1), f(3, 1)], periodoActual: '2026-1' }), { puede: true, motivo: null, llamadosRestantes: 1 });
  // Recu en el 1.º y aplazos en 2.º y 3.º del mismo semestre, más uno en el siguiente: 3 finales usados.
  assert.equal(semestreOpuesto({ finales: [f(1, null, 'recuperatorio'), f(2, 1), f(3, 1), f(1, 1, 'final', '2026-2')], periodoActual: '2026-2' }).motivo, 'aplazos');
  // Tres aplazos: Art. 62.
  assert.equal(semestreOpuesto({ finales: [f(1, 1), f(2, 1), f(3, 1)], periodoActual: '2026-1' }).motivo, 'aplazos');
  // Los de una cursada anterior no cuentan.
  assert.ok(semestreOpuesto({ finales: [{ ...f(1, 1), cursada_anterior: true }, { ...f(2, 1), cursada_anterior: true }, { ...f(3, 1), cursada_anterior: true }], periodoActual: '2026-2' }).puede);
  // Plan sin opuesto.
  assert.equal(semestreOpuesto({ finales: [], sinOpuestoEnPlan: true }).motivo, 'plan');
});

test('la asistencia sin marcar se da por cumplida, la contada se respeta', async () => {
  const { asistenciaSinMarcar, conAsistenciaSupuesta } = await import('../firma-carga.ts');
  assert.equal(asistenciaSinMarcar(null), true);
  assert.equal(asistenciaSinMarcar({ clasesDictadas: 0, clasesAsistidas: 0, clasesTotales: null }), true);
  assert.equal(evaluarAsistencia(conAsistenciaSupuesta(null), 75).porcentaje, 100);
  const contada = { clasesDictadas: 10, clasesAsistidas: 5, clasesTotales: null };
  assert.equal(asistenciaSinMarcar(contada), false);
  assert.deepEqual(conAsistenciaSupuesta(contada), contada);
});

test('materia solo de laboratorio (Art. 35): no se agregan parciales teóricos', () => {
  const lab = [{ id: 'l', nombre: 'Laboratorio', componente: 'laboratorio', rendida: true }];
  assert.deepEqual(conParcialesMinimos<E>(lab, crear, true), lab);
  assert.equal(conParcialesMinimos<E>(lab, crear).length, 3);
});

test('esSoloLaboratorio: laboratorio y 0 horas de teoría; sin horas cargadas no se supone', () => {
  assert.equal(esSoloLaboratorio({ tiene_laboratorio: true, horas_teoria: 0 }), true);
  assert.equal(esSoloLaboratorio({ tiene_laboratorio: true, horas_teoria: null }), false);
  assert.equal(esSoloLaboratorio({ tiene_laboratorio: false, horas_teoria: 0 }), false);
  assert.equal(esSoloLaboratorio({ tiene_laboratorio: true, horas_teoria: 2 }), false);
  assert.equal(esSoloLaboratorio(undefined), false);
});

test('NL-2: Pasantía y Trabajo de Grado (sin teoría ni laboratorio) no arman parciales', () => {
  assert.equal(esSinClases({ tiene_laboratorio: false, horas_teoria: 0 }), true);
  assert.equal(esSinClases({ tiene_laboratorio: true, horas_teoria: 0 }), false);
  assert.equal(esSinClases({ tiene_laboratorio: false, horas_teoria: null }), false);
  assert.equal(esSinClases({ tiene_laboratorio: false, horas_teoria: 4 }), false);
  const crear = (nombre: string, orden: number) => ({ id: `predefinido:${orden}`, nombre, componente: 'teoria', rendida: false });
  assert.deepEqual(conParcialesMinimos([], crear, true), []);
  assert.equal(conParcialesMinimos([], crear, false).length, 2);
});

test('NL-1 y firmada a cursando: qué se pierde al cambiar el estado a mano', () => {
  // Firmada o aprobada a Pendiente: la firma.
  assert.equal(loQueSePierde({ estado: 'firmada' }, 'pendiente'), 'firma');
  assert.equal(loQueSePierde({ estado: 'aprobada' }, 'pendiente'), 'firma');
  // Firma guardada que se ve como cursando (faltan notas): también.
  assert.equal(loQueSePierde({ estado: 'cursando', estadoGuardado: 'firmada' }, 'pendiente'), 'firma');
  // Recursando con la firma de antes de respaldo: a Pendiente se pierde el respaldo.
  assert.equal(loQueSePierde({ estado: 'cursando', puedeDeshacerRecursada: true }, 'pendiente'), 'respaldo');
  // Semestre opuesto con la firma conservada: a Cursando también.
  assert.equal(loQueSePierde({ estado: 'firmada', puedeDeshacerRecursada: true }, 'cursando'), 'respaldo');
  // Firmada o aprobada a Cursando: el semestre de la firma.
  assert.equal(loQueSePierde({ estado: 'firmada' }, 'cursando'), 'semestre');
  assert.equal(loQueSePierde({ estado: 'aprobada' }, 'cursando'), 'semestre');
  // Sin firma, nada.
  assert.equal(loQueSePierde({ estado: 'cursando' }, 'pendiente'), null);
  assert.equal(loQueSePierde({ estado: 'pendiente' }, 'cursando'), null);
  assert.equal(loQueSePierde(undefined, 'pendiente'), null);
  // Subir de estado no borra nada.
  assert.equal(loQueSePierde({ estado: 'firmada' }, 'aprobada'), null);
});

test('recursada con respaldo: cualquier cambio de estado avisa que se borra la firma anterior', () => {
  assert.equal(loQueSePierde({ estado: 'cursando', puedeDeshacerRecursada: true }, 'firmada'), 'respaldo');
  assert.equal(loQueSePierde({ estado: 'cursando', puedeDeshacerRecursada: true }, 'aprobada'), 'respaldo');
  assert.equal(loQueSePierde({ estado: 'cursando', puedeDeshacerRecursada: true }, 'cursando'), null);
});

test('A4: la asistencia dada por cumplida al guardar se distingue de la marcada', async () => {
  const m = await import('../firma-carga.ts');
  const sup = { ...m.ASISTENCIA_SUPUESTA };
  const cum = { ...m.ASISTENCIA_CUMPLIDA };
  assert.equal(m.esAsistenciaSupuesta(sup), true);
  assert.equal(m.esAsistenciaCumplida(sup), false);
  assert.equal(m.esAsistenciaContada(sup), false);
  assert.equal(m.esAsistenciaSupuesta(cum), false);
  assert.equal(m.esAsistenciaCumplida(cum), true);
  // Vale como asistencia cargada (no se vuelve a suponer) y da 100 %.
  assert.equal(m.asistenciaSinMarcar({ clasesDictadas: sup.clases_dictadas, clasesAsistidas: sup.clases_asistidas, clasesTotales: sup.clases_totales }), false);
  // Contar 2 de 2 a mano nunca guarda total 0: sigue siendo contada.
  assert.equal(m.esAsistenciaContada({ clases_dictadas: 2, clases_asistidas: 2, clases_totales: null }), true);
});

// Un solo cálculo para "Guardar firma" en la ficha y en Parciales (auditoría del CEQ, quinta revisión).
const reglaSep = { minimoTeoria: 60, minimoLaboratorio: 70, minimoAsistencia: 60, minimoAsistenciaLab: 100, modoLaboratorio: 'separado' as const };
const evNota = (componente: 'teoria' | 'laboratorio', porcentaje: number | null, rendida = porcentaje != null) => ({
  nombre: componente, componente, ponderacion: 100, porcentaje, puntajeObtenido: null, puntajeTotal: null, rendida,
});
const base = (evals: ReturnType<typeof evNota>[], extra: Partial<Parameters<typeof calcularFirmaConNotas>[0]> = {}) =>
  calcularFirmaConNotas({
    regla: reglaSep, evaluaciones: evals, evaluacionesDb: evals.map((e) => ({ componente: e.componente, rendida: e.rendida })),
    asistencia: null, asistenciaLab: null, recuperado: false, soloLaboratorio: false, tieneLaboratorio: false, ...extra,
  });

test('firma con notas: la asistencia sin marcar se da por cumplida', () => {
  assert.equal(base([evNota('teoria', 70)]).firma, true);
  // La asistencia contada que no llega sí cuenta.
  assert.equal(base([evNota('teoria', 70)], { asistencia: { clasesDictadas: 10, clasesAsistidas: 5 } }).firma, false);
});

test('firma con notas: con laboratorio hace falta su nota, aunque la materia no lo marque', () => {
  assert.equal(base([evNota('teoria', 70)], { tieneLaboratorio: true }).firma, false);
  // Se cargó un laboratorio sin rendir: no se firma todavía.
  const pendiente = base([evNota('teoria', 70), evNota('laboratorio', null)]);
  assert.equal(pendiente.firma, false);
  assert.equal(base([evNota('teoria', 70), evNota('laboratorio', 80)]).firma, true);
});

test('firma con notas: notas bajo el mínimo no firman', () => {
  assert.equal(base([evNota('teoria', 50)]).firma, false);
  assert.equal(base([evNota('teoria', 70), evNota('laboratorio', 60)]).firma, false);
});

test('A8: el origen de la asistencia sale de la columna o, en filas viejas, de los valores', async () => {
  const { origenDe, origenPorValores, esAsistenciaSupuesta, esAsistenciaCumplida, esAsistenciaContada, sinGuardarConOrigen, asistenciaContada, asistenciaDePorcentaje, ASISTENCIA_SUPUESTA } = await import('../firma-carga.ts');
  assert.equal(origenPorValores({ ...ASISTENCIA_CUMPLIDA }), 'cumplida');
  assert.equal(origenPorValores({ ...ASISTENCIA_SUPUESTA }), 'supuesta');
  assert.equal(origenPorValores({ clases_dictadas: 1000, clases_asistidas: 855, clases_totales: 0 }), 'porcentaje');
  assert.equal(origenPorValores({ clases_dictadas: 20, clases_asistidas: 15, clases_totales: null }), 'contada');
  assert.equal(origenPorValores({ clases_dictadas: 0, clases_asistidas: 0, clases_totales: null }), null);
  // La columna manda; un valor desconocido se ignora.
  assert.equal(origenDe({ clases_dictadas: 2, clases_asistidas: 2, clases_totales: 0, origen: 'contada' }), 'contada');
  assert.equal(origenDe({ clases_dictadas: 2, clases_asistidas: 2, clases_totales: 0, origen: 'otra' }), 'supuesta');
  assert.equal(origenDe({ clases_dictadas: 0, clases_asistidas: 0, clases_totales: null, origen: 'cumplida' }), null);
  assert.equal(esAsistenciaSupuesta({ ...ASISTENCIA_SUPUESTA, origen: 'supuesta' }), true);
  assert.equal(esAsistenciaCumplida({ ...ASISTENCIA_SUPUESTA, origen: null }), false);
  assert.equal(esAsistenciaContada({ clases_dictadas: 1, clases_asistidas: 1, clases_totales: 0, origen: 'contada' }), true);
  assert.equal(sinGuardarConOrigen({ code: 'PGRST202', message: 'Could not find the function public.guardar_asistencia(p_asistidas, ...) in the schema cache' }), true);
  assert.equal(sinGuardarConOrigen({ code: '42501', message: 'permission denied for function guardar_asistencia' }), false);
  // Cada forma de cargar dice su origen; no se deduce de los números.
  assert.equal(ASISTENCIA_CUMPLIDA.origen, 'cumplida');
  assert.equal(ASISTENCIA_SUPUESTA.origen, 'supuesta');
  assert.equal(asistenciaDePorcentaje(85.5).origen, 'porcentaje');
  assert.deepEqual(asistenciaContada(2, 2, null), { clases_dictadas: 2, clases_asistidas: 2, clases_totales: null, origen: 'contada' });
  assert.equal(asistenciaContada(10, 12, 30).clases_asistidas, 10);
  assert.equal(asistenciaContada(0, 0, null).origen, null);
});
