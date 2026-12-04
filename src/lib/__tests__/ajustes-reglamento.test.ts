import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { AJUSTES_POR_DEFECTO, ajustes, fijarAjustes, formularioDeAjustes, validarAjustes } from '../ajustes-reglamento.ts';
import { calificacionFinal, finalNecesario, promedioGeneralFcq, puedeRecuperar } from '../reglamento-fcq.ts';
import { evaluarFirma, promedioFirma, type Evaluacion } from '../firma.ts';

afterEach(() => { fijarAjustes(null); });

test('fijarAjustes ignora valores rotos y pesos que no suman 100', () => {
  fijarAjustes({ finalMinimo: 'x', pesoFirma: 30, pesoFinal: 30 });
  assert.deepEqual(ajustes(), AJUSTES_POR_DEFECTO);
  fijarAjustes({ finalMinimo: 50, pesoFirma: 30, pesoFinal: 70 });
  assert.equal(ajustes().finalMinimo, 50);
  assert.equal(ajustes().pesoFinal, 70);
});

test('validarAjustes', () => {
  const f = formularioDeAjustes(AJUSTES_POR_DEFECTO);
  assert.ok('ajustes' in validarAjustes(f));
  assert.ok('error' in validarAjustes({ ...f, pesoFirma: '50' }));
  assert.ok('error' in validarAjustes({ ...f, finalMinimo: '' }));
  assert.ok('error' in validarAjustes({ ...f, finalMinimo: '120' }));
});

test('la calificación y el final necesario siguen los ajustes', () => {
  assert.equal(calificacionFinal(80, 59).aprobado, false);
  fijarAjustes({ finalMinimo: 50, pesoFirma: 50, pesoFinal: 50 });
  assert.equal(calificacionFinal(80, 59).aprobado, true);
  assert.equal(calificacionFinal(80, 60).rendimiento, 70);
  assert.equal(finalNecesario(80, 2), 50);
  fijarAjustes(null);
  assert.equal(calificacionFinal(80, 60).rendimiento, 68);
});

test('la recuperación sigue los ajustes', () => {
  assert.equal(puedeRecuperar({ actual: 25, minimo: 50 }), false);
  fijarAjustes({ recuperacionDesde: 20 });
  assert.equal(puedeRecuperar({ actual: 25, minimo: 50 }), true);
});

const ev = (c: 'teoria' | 'laboratorio', p: number): Evaluacion => ({ nombre: 'x', componente: c, ponderacion: 1, porcentaje: p, rendida: true });

test('tras el recuperatorio se muestra el mínimo del reglamento, no 0 %', () => {
  const regla = { minimoTeoria: 50, minimoLaboratorio: 60, minimoAsistencia: 60, minimoAsistenciaLab: 100, modoLaboratorio: 'separado' as const };
  const r = evaluarFirma({ regla, tieneLaboratorio: false, evaluaciones: [ev('teoria', 40)], recuperado: true });
  assert.equal(r.teoria.minimo, 0);
  assert.equal(r.teoria.minimoReglamento, 50);
  const sin = evaluarFirma({ regla, tieneLaboratorio: false, evaluaciones: [ev('teoria', 40)] });
  assert.equal(sin.teoria.minimoReglamento, undefined);
});

test('el peso del laboratorio en el promedio de firma', () => {
  const regla = { minimoTeoria: 50, minimoLaboratorio: 60, minimoAsistencia: 60, modoLaboratorio: 'separado' as const };
  const r = evaluarFirma({ regla, tieneLaboratorio: true, evaluaciones: [ev('teoria', 60), ev('laboratorio', 80)] });
  assert.equal(promedioFirma(r), 70);
  assert.equal(promedioFirma(r, { pesoLabPromedio: 25 }), 65);
  assert.equal(promedioGeneralFcq(60, 80, 25), 65);
  assert.equal(promedioGeneralFcq(60, 80), 70);
});
