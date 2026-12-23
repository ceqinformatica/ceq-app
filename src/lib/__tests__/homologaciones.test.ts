/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { agruparHomologaciones, carrerasConDatos, etiquetaNivel, soloHomologaciones, soloTipo, tituloGrupo, TIPOS_HOMOLOGACION, validarHomologacion, type HomologacionDb } from '../homologaciones.ts';
import { GUIA_TRAMITES_FCQ } from '../../datos/guia-tramites-fcq.ts';

const fila = (o: Partial<HomologacionDb>): HomologacionDb => ({
  id: 'x', clave: null, tipo: 'homologacion', carrera: 'IQ', plan_origen: '2008', plan_destino: '2018', materia_origen: 'Cálculo I', materia_destino: 'Cálculo I',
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
  const ok = { tipo: 'homologacion' as const, carrera: 'iq', plan_origen: '2018', plan_destino: '2026', materia_origen: ' Cálculo  I ', materia_destino: 'Cálculo', nivel_origen: '', nivel_destino: '', nota: '', fuente: 'Nota de Secretaría' };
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

test('homologación y convalidación son listas separadas', () => {
  const conv = fila({ id: 'c1', tipo: 'convalidacion', plan_origen: 'Facultad Politécnica', plan_destino: '2018', materia_origen: 'Física I', materia_destino: 'Física' });
  const sinTipo = { ...fila({ id: 'v1' }), tipo: undefined } as unknown as HomologacionDb; // fila anterior a la migración
  const filas = [fila({ id: 'h1' }), conv, sinTipo];
  assert.equal(soloHomologaciones(filas).length, 2);
  assert.equal(soloTipo(filas, 'convalidacion').length, 1);
  const g = agruparHomologaciones(filas, 'IQ', '', 'convalidacion');
  assert.equal(g.length, 1);
  assert.equal(tituloGrupo('convalidacion', g[0].origen, g[0].destino), 'Facultad Politécnica a plan 2018');
  assert.equal(tituloGrupo('homologacion', '2008', '2018'), 'Plan 2008 a plan 2018');
  assert.equal(agruparHomologaciones(filas, 'IQ').length, 1);
});

test('validar una convalidación pide la facultad de origen y no exige planes distintos', () => {
  const base = { tipo: 'convalidacion' as const, carrera: 'IQ', plan_origen: '', plan_destino: '2018', materia_origen: 'Física I', materia_destino: 'Física', nivel_origen: '', nivel_destino: '', nota: '', fuente: 'Res. CD 8847-00-2025' };
  const sin = validarHomologacion(base);
  assert.ok('error' in sin && /facultad/i.test(sin.error));
  const largo = 'Facultad Politécnica de la UNA, Ingeniería Electrónica';
  const ok = validarHomologacion({ ...base, plan_origen: largo });
  assert.ok('fila' in ok && ok.fila.tipo === 'convalidacion' && ok.fila.plan_origen === largo);
  // una homologación sí limita el plan a 20 letras y exige planes distintos
  assert.ok('error' in validarHomologacion({ ...base, tipo: 'homologacion', plan_origen: largo }));
  assert.ok('error' in validarHomologacion({ ...base, tipo: 'homologacion', plan_origen: '2018' }));
});

test('las dos definiciones citan su fuente y los formularios existen en la guía de trámites', () => {
  for (const t of Object.values(TIPOS_HOMOLOGACION)) {
    assert.ok(t.quees.length > 40 && t.fuente.length > 10);
    assert.ok(GUIA_TRAMITES_FCQ.some((x) => x.clave === t.tramite), `falta el trámite ${t.tramite}`);
  }
});
