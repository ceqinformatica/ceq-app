/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarFirma, type Evaluacion } from '../firma.ts';
import { ASISTENCIA_SUPUESTA, ASISTENCIA_VACIA, asistenciaDePorcentaje, asistenciaEnUnaLinea, marcarCumplida } from '../firma-carga.ts';
import { cuandoRinde } from '../elegir-finales.ts';
import { resumenDeFirma } from '../resumen-firma.ts';

const REGLA = { minimoTeoria: 50, minimoLaboratorio: 60, minimoAsistencia: 60, minimoAsistenciaLab: 100, modoLaboratorio: 'separado' as const };
const ASIS = { clasesDictadas: 1, clasesAsistidas: 1, clasesTotales: 0 };
const ev = (componente: 'teoria' | 'laboratorio', p: number | null): Evaluacion => ({ nombre: 'x', componente, ponderacion: 50, porcentaje: p, rendida: p != null });
const ver = (evaluaciones: Evaluacion[], o: { lab?: boolean; asistencia?: typeof ASIS; recuperado?: boolean; soloLaboratorio?: boolean } = {}) => {
  const r = evaluarFirma({ regla: REGLA, tieneLaboratorio: !!o.lab, evaluaciones, asistencia: o.asistencia ?? ASIS, asistenciaLab: ASIS, recuperado: o.recuperado, soloLaboratorio: o.soloLaboratorio });
  const x = resumenDeFirma(r, { alcanza: r.firma, recuperado: o.recuperado, completa: evaluaciones.every((e) => e.rendida) });
  return { ...x, titulo: x.titulo.replace(/\u00a0/g, ' '), detalle: x.detalle?.replace(/\u00a0/g, ' ') ?? null };
};

test('dice cuánto falta y cuánto hay que sacar en lo que queda', () => {
  const x = ver([ev('teoria', 38), ev('teoria', null)]);
  assert.equal(x.titulo, 'Te falta 12 % para la firma');
  assert.equal(x.detalle, 'Llegás si sacás 62 % o más en lo que te queda.');
  assert.deepEqual(x.barras, [{ nombre: null, vas: 38, necesitas: 50 }]);
});

test('nunca redondea a favor: con 49,96 no dice que vas 50', () => {
  const x = ver([ev('teoria', 49.96), ev('teoria', null)]);
  assert.equal(x.barras[0].vas, 49.9);
  assert.equal(x.titulo, 'Te falta 0,1 % para la firma');
});

test('con laboratorio, cada parte con su mínimo', () => {
  const falta = ver([ev('teoria', 40), ev('teoria', null), ev('laboratorio', 70)], { lab: true });
  assert.equal(falta.titulo, 'Te falta 10 % en teoría para la firma');
  assert.deepEqual(falta.barras.map((b) => [b.nombre, b.vas, b.necesitas]), [['Teoría', 40, 50], ['Laboratorio', 70, 60]]);
  assert.equal(ver([ev('teoria', 80), ev('teoria', 70)], { lab: true }).titulo, 'Te falta la nota del laboratorio');
  assert.equal(ver([], { lab: true }).detalle, 'Para la firma necesitás 50 % en teoría y 60 % en laboratorio.');
  assert.equal(ver([ev('laboratorio', null)], { lab: true, soloLaboratorio: true }).detalle, 'Para la firma necesitás 60 %.');
});

test('sin notas, con todo aprobado, sin salida y sin asistencia', () => {
  assert.equal(ver([ev('teoria', null), ev('teoria', null)]).titulo, 'Todavía no cargaste notas');
  assert.equal(ver([ev('teoria', 60), ev('teoria', 60)]).titulo, 'Ya llegás a la firma');
  assert.equal(ver([ev('teoria', 60), ev('teoria', null)]).titulo, 'Tus notas van bien para la firma');
  assert.equal(ver([ev('teoria', 30), ev('teoria', 40)]).titulo, 'Con estas notas todavía no llegás a la firma');
  assert.equal(ver([ev('teoria', 60), ev('teoria', 60)], { asistencia: { clasesDictadas: 10, clasesAsistidas: 2, clasesTotales: 10 } }).titulo, 'Te falta asistencia para la firma');
});

test('con el Recu usado no se le pide a la teoría sola un mínimo que ya no tiene', () => {
  const x = ver([ev('teoria', 40), ev('teoria', 42)], { recuperado: true });
  assert.equal(x.titulo, 'Con estas notas todavía no llegás a la firma');
  assert.deepEqual(x.barras, []);
});

test('la asistencia en una línea: marcada, contada, en porcentaje o sin cargar', () => {
  const a = (clases_dictadas: number, clases_asistidas: number, origen: string | null, clases_totales: number | null = 0) => ({ clases_dictadas, clases_asistidas, clases_totales, origen });
  assert.equal(asistenciaEnUnaLinea(null), null);
  assert.equal(asistenciaEnUnaLinea({ ...ASISTENCIA_SUPUESTA }), null);
  assert.equal(asistenciaEnUnaLinea(marcarCumplida({ ...ASISTENCIA_VACIA })), 'cumplida');
  assert.equal(asistenciaEnUnaLinea(a(12, 10, 'contada')), 'fuiste a 10 de 12');
  assert.equal(asistenciaEnUnaLinea(asistenciaDePorcentaje(85.5)), '85,5\u00a0%');
});

test('la fecha de un final en la ficha', () => {
  assert.equal(cuandoRinde({ fecha: '2027-02-02', hora: '13:00:00', aula: null }), 'Mar 2 de febrero, 13:00');
  assert.equal(cuandoRinde({ fecha: '2027-02-06', hora: null, aula: 'Aula 7' }), 'Sáb 6 de febrero, sin hora - Aula 7');
});
