/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { agruparHomologaciones, carrerasConDatos, etiquetaNivel, validarHomologacion, type HomologacionDb } from '../homologaciones.ts';

const fila = (o: Partial<HomologacionDb>): HomologacionDb => ({
  id: 'x', clave: null, carrera: 'IQ', plan_origen: '2008', plan_destino: '2018', materia_origen: 'Cálculo I', materia_destino: 'Cálculo I',
  nivel_origen: '1', nivel_destino: '1', nota: null, fuente: 'F', publicado: true, orden: 10, updated_at: '', ...o,
});

test('agrupa por carrera y par de planes, y busca sin tildes', () => {
  const filas = [fila({ id: '1' }), fila({ id: '2', plan_origen: '2018', plan_destino: '2026', materia_origen: 'Álgebra' }), fila({ id: '3', carrera: 'F' })];
  assert.deepEqual(carrerasConDatos(filas), ['F', 'IQ']);
  const g = agruparHomologaciones(filas, 'IQ');
  assert.deepEqual(g.map((x) => x.clave), ['2008>2018', '2018>2026']);
  assert.equal(agruparHomologaciones(filas, 'IQ', 'algebra').length, 1);
  assert.equal(agruparHomologaciones(filas, 'IQ', 'zzz').length, 0);
});

test('etiquetaNivel', () => {
  assert.equal(etiquetaNivel('3'), 'Nivel 3');
  assert.equal(etiquetaNivel('curso de ingreso y 1'), 'Curso de ingreso y 1');
  assert.equal(etiquetaNivel(null), null);
});

test('validarHomologacion', () => {
  const ok = { carrera: 'iq', plan_origen: '2018', plan_destino: '2026', materia_origen: ' Cálculo  I ', materia_destino: 'Cálculo', nivel_origen: '', nivel_destino: '', nota: '', fuente: 'Nota de Secretaría' };
  const r = validarHomologacion(ok);
  assert.ok('fila' in r && r.fila.carrera === 'IQ' && r.fila.materia_origen === 'Cálculo I' && r.fila.nota === null);
  assert.ok('error' in validarHomologacion({ ...ok, plan_destino: '2018' }));
  assert.ok('error' in validarHomologacion({ ...ok, materia_destino: ' ' }));
  assert.ok('error' in validarHomologacion({ ...ok, fuente: '' }));
});

test('la migración trae las 316 filas oficiales 2008 a 2018', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20261222080000_homologaciones.sql', import.meta.url), 'utf8');
  assert.equal((sql.match(/\('h2008-2018-/g) ?? []).length, 316);
});
