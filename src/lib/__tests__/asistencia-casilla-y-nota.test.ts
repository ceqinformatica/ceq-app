/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASISTENCIA_CUMPLIDA, ASISTENCIA_SUPUESTA, ASISTENCIA_VACIA, asistenciaContada, asistenciaDePorcentaje, asistenciaParaCalculo, asistenciaSinCasilla, calcularFirmaConNotas, esAsistenciaContada, esAsistenciaCumplida, marcarCumplida, pareceNota1a5, porcentajeEscrito } from '../firma-carga.ts';
import { evaluarAsistencia } from '../firma.ts';
import { planDeshacer } from '../deshacer-firma.ts';
import { REGLA_FCQ } from '../reglamento-fcq.ts';

/** Como si se guardara, se saliera de la pantalla y se volviera a leer. */
const releer = <T>(a: T): T => JSON.parse(JSON.stringify(a)) as T;

test('casilla: marcar, salir, volver y desmarcar devuelve las clases contadas', () => {
  const contada = asistenciaContada(20, 17, 32);
  const marcada = releer(marcarCumplida(contada));
  assert.ok(esAsistenciaCumplida(marcada));
  assert.ok(!esAsistenciaContada(marcada));
  assert.deepEqual(asistenciaSinCasilla(marcada), contada);
  // También sin total, y con 1 de 1 o 2 de 2 clases, que se parecen a los valores especiales.
  for (const a of [asistenciaContada(20, 17, null), asistenciaContada(1, 1, null), asistenciaContada(2, 2, null), asistenciaContada(3, 0, 30)]) {
    assert.deepEqual(asistenciaSinCasilla(releer(marcarCumplida(a))), a);
  }
  // Marcarla dos veces no pierde nada.
  assert.deepEqual(marcarCumplida(marcada), marcada);
});

test('casilla: también conserva un porcentaje escrito y la asistencia supuesta', () => {
  const p = asistenciaDePorcentaje(85.5);
  const marcada = releer(marcarCumplida(p));
  assert.equal(porcentajeEscrito(marcada), null);
  assert.deepEqual(asistenciaSinCasilla(marcada), p);
  assert.deepEqual(asistenciaSinCasilla(marcarCumplida(ASISTENCIA_SUPUESTA)), ASISTENCIA_SUPUESTA);
});

test('casilla: sin nada cargado antes se guarda y se desmarca como siempre', () => {
  for (const nada of [null, undefined, ASISTENCIA_VACIA]) assert.deepEqual(marcarCumplida(nada), ASISTENCIA_CUMPLIDA);
  assert.equal(asistenciaSinCasilla(ASISTENCIA_CUMPLIDA), null);
  // Las filas viejas, sin la columna origen, se siguen reconociendo.
  assert.equal(asistenciaSinCasilla({ clases_dictadas: 1, clases_asistidas: 1, clases_totales: 0 }), null);
  assert.deepEqual(asistenciaSinCasilla({ clases_dictadas: 20, clases_asistidas: 17, clases_totales: 32 }), asistenciaContada(20, 17, 32));
});

test('casilla marcada: vale 100 % aunque debajo haya una cuenta que no llega al mínimo', () => {
  const pocas = asistenciaContada(20, 5, 32);
  assert.equal(evaluarAsistencia(asistenciaParaCalculo(pocas), 60).semaforo, 'rojo');
  const marcada = evaluarAsistencia(asistenciaParaCalculo(marcarCumplida(pocas)), 60);
  assert.equal(marcada.porcentaje, 100);
  assert.equal(marcada.semaforo, 'verde');
  assert.equal(marcada.faltasDisponibles, null);
  assert.equal(asistenciaParaCalculo(null), null);

  const firma = (a: Parameters<typeof asistenciaParaCalculo>[0]) => calcularFirmaConNotas({
    regla: REGLA_FCQ, evaluacionesDb: [{ componente: 'teoria', rendida: true }],
    evaluaciones: [{ nombre: 'P1', componente: 'teoria', ponderacion: 1, porcentaje: 80, rendida: true }],
    asistencia: asistenciaParaCalculo(a), asistenciaLab: null, recuperado: false, soloLaboratorio: false, tieneLaboratorio: false,
  }).firma;
  assert.equal(firma(pocas), false);
  assert.equal(firma(marcarCumplida(pocas)), true);
  assert.equal(firma(asistenciaSinCasilla(marcarCumplida(pocas))), false);
});

test('casilla: Deshacer distingue marcada de contada y vuelve con la cuenta', () => {
  const fila = (a: Parameters<typeof marcarCumplida>[0]) => ({ usuario_id: 'u', materia_id: 'm', componente: 'teoria' as const, ...a! });
  const contada = asistenciaContada(20, 17, 32);
  const p = planDeshacer(
    { firma: 75, evaluaciones: [], asistencia: fila(contada), asistenciaLab: null },
    { evaluaciones: [], asistencia: fila(marcarCumplida(contada)), asistenciaLab: null },
  );
  assert.deepEqual(p.asistencias, [{ componente: 'teoria', valor: contada }]);
});

test('un parcial del 1 al 5 % se pregunta; el 0, los demás y lo vacío no', () => {
  for (const n of [1, 2, 3, 4, 5, 4.5]) assert.equal(pareceNota1a5(n), true, String(n));
  for (const n of [0, 0.5, 5.5, 6, 40, 100, NaN]) assert.equal(pareceNota1a5(n), false, String(n));
  assert.equal(pareceNota1a5(null), false);
  assert.equal(pareceNota1a5(undefined), false);
});
