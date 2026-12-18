/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASISTENCIA_CUMPLIDA, asistenciaDePorcentaje, estadoSinRespaldo, esAsistenciaContada, esAsistenciaCumplida, esAsistenciaPorcentaje, idPredefinido, leerPorcentajeAsistencia, porcentajeEscrito } from '../firma-carga.ts';
import { evaluarAsistencia, evaluarFirma, requisitosFirma } from '../firma.ts';
import { REGLA_FCQ } from '../reglamento-fcq.ts';
import { pasoAntesDeCambiar, planDeshacer, type CopiaFirma } from '../deshacer-firma.ts';
import type { EvaluacionDb } from '../tipos-db.ts';

test('requisitos de la firma: teoría, laboratorio, asistencia a teoría y a laboratorio por separado', () => {
  const r = requisitosFirma(REGLA_FCQ);
  assert.deepEqual(r.map((x) => [x.clave, x.titulo, x.minimo]), [
    ['teoria', 'Teoría', 50],
    ['laboratorio', 'Laboratorio', 60],
    ['asistencia', 'Asistencia a teoría', 60],
    ['asistenciaLab', 'Asistencia a laboratorio', 100],
  ]);
  // Una regla sin laboratorio no muestra los cuadros de laboratorio.
  const sinLab = requisitosFirma({ ...REGLA_FCQ, minimoLaboratorio: null, minimoAsistenciaLab: null });
  assert.deepEqual(sinLab.map((x) => x.clave), ['teoria', 'asistencia']);
});

test('con laboratorio se evalúan las dos asistencias (teoría 60 %, laboratorio 100 %)', () => {
  const r = evaluarFirma({
    regla: REGLA_FCQ, tieneLaboratorio: true,
    evaluaciones: [
      { nombre: 'P1', componente: 'teoria', ponderacion: 1, porcentaje: 80, rendida: true },
      { nombre: 'Lab', componente: 'laboratorio', ponderacion: 1, porcentaje: 80, rendida: true },
    ],
    asistencia: { clasesDictadas: 1000, clasesAsistidas: 700, clasesTotales: 0 },
    asistenciaLab: { clasesDictadas: 1000, clasesAsistidas: 950, clasesTotales: 0 },
  });
  assert.equal(r.asistencia.minimo, 60);
  assert.equal(r.asistenciaLab?.minimo, 100);
  assert.equal(r.asistenciaLab?.porcentaje, 95);
  assert.equal(r.firma, false);
});

test('asistencia escrita como porcentaje', () => {
  const a = asistenciaDePorcentaje(85.5);
  assert.deepEqual(a, { clases_dictadas: 1000, clases_asistidas: 855, clases_totales: 0, origen: 'porcentaje' });
  assert.ok(esAsistenciaPorcentaje(a));
  assert.equal(porcentajeEscrito(a), 85.5);
  // No se confunde con la casilla ni con las clases contadas.
  assert.ok(!esAsistenciaContada(a));
  assert.ok(!esAsistenciaCumplida(a));
  assert.ok(!esAsistenciaPorcentaje(ASISTENCIA_CUMPLIDA));
  assert.ok(!esAsistenciaPorcentaje({ clases_dictadas: 1000, clases_asistidas: 900, clases_totales: null }));
  assert.equal(porcentajeEscrito(ASISTENCIA_CUMPLIDA), null);
  // El cálculo de firma lee el porcentaje directo, sin faltas disponibles inventadas.
  const r = evaluarAsistencia({ clasesDictadas: a.clases_dictadas, clasesAsistidas: a.clases_asistidas, clasesTotales: a.clases_totales }, 60);
  assert.equal(r.porcentaje, 85.5);
  assert.equal(r.faltasDisponibles, null);
  assert.deepEqual(asistenciaDePorcentaje(100), { clases_dictadas: 1000, clases_asistidas: 1000, clases_totales: 0, origen: 'porcentaje' });
  assert.equal(asistenciaDePorcentaje(120).clases_asistidas, 1000);
});

test('leer el porcentaje de asistencia escrito', () => {
  assert.equal(leerPorcentajeAsistencia(''), null);
  assert.equal(leerPorcentajeAsistencia('  '), null);
  assert.equal(leerPorcentajeAsistencia('85'), 85);
  assert.equal(leerPorcentajeAsistencia('85,5'), 85.5);
  assert.equal(leerPorcentajeAsistencia('85.5 %'), 85.5);
  assert.equal(leerPorcentajeAsistencia('101'), 'invalido');
  assert.equal(leerPorcentajeAsistencia('-1'), 'invalido');
  assert.equal(leerPorcentajeAsistencia('8,5,'), 'invalido');
});

const ev = (id: string, nombre: string, porcentaje: number | null, extra: Partial<EvaluacionDb> = {}): EvaluacionDb => ({
  id, usuario_id: 'u', materia_id: 'm', nombre, componente: 'teoria', ponderacion: 1, porcentaje,
  puntaje_obtenido: null, puntaje_total: null, rendida: porcentaje != null, falto: false, fecha: null, orden: 0, created_at: '', ...extra,
});

const copia = (evaluaciones: EvaluacionDb[]): CopiaFirma => ({ firma: 75, evaluaciones, asistencia: null, asistenciaLab: null });

test('deshacer: sin cambios no hay nada que hacer', () => {
  const lista = [ev('a', 'Parcial 1', 70), ev('b', 'Parcial 2', 80)];
  const p = planDeshacer(copia(lista), { evaluaciones: lista.map((e) => ({ ...e })), asistencia: null, asistenciaLab: null });
  assert.equal(p.hayCambios, false);
});

test('deshacer: nota editada, evaluación nueva y borrada', () => {
  const antes = [ev('a', 'Parcial 1', 70), ev('b', 'Parcial 2', 80), ev('c', 'Lab', 90, { componente: 'laboratorio' })];
  const ahora = [ev('a', 'Parcial 1', 40), ev('b', 'Parcial 2', 80), ev('d', 'Parcial 3', 60)];
  const p = planDeshacer(copia(antes), { evaluaciones: ahora, asistencia: null, asistenciaLab: null });
  assert.equal(p.hayCambios, true);
  assert.equal(p.deshacible, true);
  assert.deepEqual(p.restaurar.map((e) => [e.id, e.porcentaje]), [['a', 70], ['c', 90]]);
  assert.deepEqual(p.borrar, ['d']);
  assert.deepEqual(p.asistencias, []);
});

test('deshacer: los parciales que aparecen solos no cuentan como borrados', () => {
  const antes = [ev(idPredefinido(1), 'Parcial 1', null), ev('b', 'Parcial 2', 80)];
  const ahora = [ev('nuevo', 'Parcial 1', 65), ev('b', 'Parcial 2', 80)];
  const p = planDeshacer(copia(antes), { evaluaciones: ahora, asistencia: null, asistenciaLab: null });
  assert.deepEqual(p.restaurar, []);
  assert.deepEqual(p.borrar, ['nuevo']);
});

test('deshacer: la asistencia vuelve a como estaba (sin marcar = vacía)', () => {
  const lista = [ev('a', 'Parcial 1', 70)];
  const fila = (c: 'teoria' | 'laboratorio', a: { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null }) => ({ usuario_id: 'u', materia_id: 'm', componente: c, ...a });
  const p = planDeshacer(
    { ...copia(lista), asistencia: fila('teoria', ASISTENCIA_CUMPLIDA) },
    { evaluaciones: lista, asistencia: fila('teoria', asistenciaDePorcentaje(50)), asistenciaLab: fila('laboratorio', asistenciaDePorcentaje(90)) },
  );
  assert.equal(p.hayCambios, true);
  assert.deepEqual(p.asistencias, [
    { componente: 'teoria', valor: { ...ASISTENCIA_CUMPLIDA } },
    { componente: 'laboratorio', valor: { clases_dictadas: 0, clases_asistidas: 0, clases_totales: null, origen: null } },
  ]);
  // Sin fila y una fila vacía son lo mismo: no es un cambio.
  const igual = planDeshacer(copia(lista), { evaluaciones: lista, asistencia: fila('teoria', { clases_dictadas: 0, clases_asistidas: 0, clases_totales: null }), asistenciaLab: null });
  assert.equal(igual.hayCambios, false);
});

test('deshacer: un cambio en el Recu o la Regu no se deshace desde acá', () => {
  const antes = [ev('a', 'Parcial 1', 30), ev('r', 'Recuperatorio', 50)];
  const ahora = [ev('a', 'Parcial 1', 30), ev('r', 'Recuperatorio', 70)];
  const p = planDeshacer(copia(antes), { evaluaciones: ahora, asistencia: null, asistenciaLab: null });
  assert.equal(p.hayCambios, true);
  assert.equal(p.deshacible, false);
  // Una Regu nueva tampoco.
  const conRegu = planDeshacer(copia(antes), { evaluaciones: [...antes, ev('g', 'Regularización', 60)], asistencia: null, asistenciaLab: null });
  assert.equal(conRegu.deshacible, false);
});

test('firma sin respaldo: se muestra cursando pero se conserva el promedio guardado', () => {
  const e = estadoSinRespaldo({ estado: 'firmada' as const, promedioFirma: 72, notaFinal: null }, 'aviso');
  assert.equal(e.estado, 'cursando');
  assert.equal(e.promedioFirma, null);
  assert.equal(e.promedioFirmaGuardado, 72);
  assert.equal(e.estadoGuardado, 'firmada');
  assert.equal(e.avisoFirmaSinRespaldo, 'aviso');
  // Firmada sin promedio (marcada a mano): no inventa uno.
  assert.equal(estadoSinRespaldo({ estado: 'firmada' as const, promedioFirma: null }, 'x').promedioFirmaGuardado, null);
});

test('antes del primer cambio: con la lista desactualizada se relee la base (B-3)', () => {
  const c = { firma: 75, evaluaciones: [], asistencia: null, asistenciaLab: null };
  assert.equal(pasoAntesDeCambiar({ firma: null, copia: null, listaAlDia: true }), 'nada');
  assert.equal(pasoAntesDeCambiar({ firma: 75, copia: c, listaAlDia: false }), 'usar-copia');
  assert.equal(pasoAntesDeCambiar({ firma: 75, copia: null, listaAlDia: true }), 'armar-con-lista');
  // Falló una relectura: la copia no sale de la pantalla, sale de la base.
  assert.equal(pasoAntesDeCambiar({ firma: 75, copia: null, listaAlDia: false }), 'releer-y-armar');
  // Una copia de otra firma no sirve.
  assert.equal(pasoAntesDeCambiar({ firma: 80, copia: c, listaAlDia: false }), 'releer-y-armar');
});
