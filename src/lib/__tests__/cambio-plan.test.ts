import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarEnTabla, calcularCambioPlan, paresDisponibles } from '../cambio-plan.ts';
import type { HomologacionDb } from '../homologaciones.ts';

const fila = (o: string, d: string, extra: Partial<HomologacionDb> = {}): HomologacionDb => ({
  id: o + d, clave: null, publicado: true, orden: 1, updated_at: '', tipo: 'homologacion', carrera: 'F', plan_origen: '2008', plan_destino: '2018',
  materia_origen: o, materia_destino: d, nivel_origen: null, nivel_destino: null, nota: null, fuente: 'Res. X', ...extra,
});
const plan = {
  materias: [
    { id: 'm1', nombre: 'Química General', semestre: 1 },
    { id: 'm2', nombre: 'Química Orgánica I', semestre: 3 },
    { id: 'm3', nombre: 'Química Orgánica II', semestre: 4 },
    { id: 'm4', nombre: 'Física I', semestre: 2 },
    { id: 'm5', nombre: 'Biofísica', semestre: 5 },
  ],
  prerrequisitos: [
    { materiaId: 'm3', requiereId: 'm2' },
    { materiaId: 'm5', requiereId: 'm4' },
    { materiaId: 'm5', requiereId: 'm1' },
  ],
};
const filas = [fila('Química I', 'Química General'), fila('Orgánica 1', 'Química Orgánica I'), fila('Física', 'Física I')];

test('reconoce solo lo marcado y habilita lo que depende de eso', () => {
  const r = calcularCambioPlan(filas, ['Orgánica 1'], [], plan);
  assert.deepEqual(r.reconocidas.map((x) => x.destino), ['Química Orgánica I']);
  assert.deepEqual(r.habilitadas.map((m) => m.nombre), ['Química Orgánica II']);
});

test('una materia con dos correlativas necesita las dos', () => {
  assert.deepEqual(calcularCambioPlan(filas, ['Física'], [], plan).habilitadas, []);
  assert.deepEqual(calcularCambioPlan(filas, ['Física', 'Química I'], [], plan).habilitadas.map((m) => m.nombre), ['Biofísica']);
});

test('las materias propias que no figuran en la tabla van a "sin equivalencia"', () => {
  const r = calcularCambioPlan(filas, [], ['Taller de Escritura', '  '], plan);
  assert.deepEqual(r.sinEquivalencia, ['Taller de Escritura']);
});

test('una materia escrita igual que una fila cuenta como marcada (sin importar mayúsculas)', () => {
  const r = calcularCambioPlan(filas, [], ['química i', 'FÍSICA'], plan);
  assert.deepEqual(r.reconocidas.map((x) => x.destino).sort(), ['Física I', 'Química General']);
  assert.deepEqual(r.sinEquivalencia, []);
});

test('una materia que figura solo dentro de una fila compuesta no se reconoce sola y se avisa', () => {
  const comp = [fila('Física I y Física II', 'Física I'), fila('Inglés Técnico (Optativa I)', 'Inglés')];
  const r = calcularCambioPlan(comp, [], ['Física I', 'inglés técnico'], plan);
  assert.deepEqual(r.reconocidas, []);
  assert.deepEqual(r.enFilaCompuesta.map((c) => c.fila), ['Física I y Física II', 'Inglés Técnico (Optativa I)']);
  assert.deepEqual(r.sinEquivalencia, []);
  assert.equal(buscarEnTabla('Cálculo', comp).tipo, 'ninguna');
});

test('un destino unido solo se empareja si coinciden todas las partes', () => {
  const r = calcularCambioPlan([fila('X', 'Física I y Materia Inexistente')], ['X'], [], plan);
  assert.deepEqual(r.materiasReconocidasIds, []);
  assert.deepEqual(r.sinEmparejar, ['Física I y Materia Inexistente']);
});

test('lista aparte las materias del plan nuevo sin correlativas y marca las optativas', () => {
  const r = calcularCambioPlan(filas, ['Orgánica 1'], [], { ...plan, materias: plan.materias.map((m) => (m.id === 'm3' ? { ...m, optativa: true } : m)) });
  assert.equal(r.habilitadas[0].optativa, true);
  assert.deepEqual(r.sinCorrelativas.map((m) => m.nombre).sort(), ['Física I', 'Química General']);
});

test('un destino unido con "y" se empareja por partes cuando están todas', () => {
  const r = calcularCambioPlan([fila('Fisicoquímica', 'Física I y Química General')], ['Fisicoquímica'], [], plan);
  assert.deepEqual(r.materiasReconocidasIds.sort(), ['m1', 'm4']);
  assert.deepEqual(r.sinEmparejar, []);
});

test('un destino que no está en el plan cargado se avisa y no rompe', () => {
  const r = calcularCambioPlan([fila('Seminario', 'Seminario de Tesis')], ['Seminario'], [], plan);
  assert.equal(r.reconocidas.length, 1);
  assert.deepEqual(r.sinEmparejar, ['Seminario de Tesis']);
});

test('sin marcar nada no hay nada reconocido ni habilitado, y repetidas no duplican', () => {
  const vacio = calcularCambioPlan(filas, [], [], plan);
  assert.deepEqual([vacio.reconocidas, vacio.habilitadas], [[], []]);
  const doble = calcularCambioPlan([...filas, fila('Orgánica 1', 'Química Orgánica I')], ['Orgánica 1'], [], plan);
  assert.equal(doble.reconocidas.length, 1);
});

test('pares disponibles por carrera', () => {
  const todas = [...filas, fila('A', 'B', { plan_origen: '2018', plan_destino: '2026' }), fila('X', 'Y', { carrera: 'IQ' })];
  assert.deepEqual(paresDisponibles(todas, 'F'), [{ origen: '2008', destino: '2018' }, { origen: '2018', destino: '2026' }]);
});
