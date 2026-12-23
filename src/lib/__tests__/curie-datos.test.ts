import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultaPersonal } from '../curie.ts';
import { MAX_CONTEXTO, preguntaPersonal, resumenAcademico, textoMateriasCursando, type MateriaResumen } from '../curie-datos.ts';

const m = (nombre: string, estado: MateriaResumen['estado'], nota: number | null = null, semestre = 1): MateriaResumen => ({ nombre, semestre, estado, nota, optativa: false });

test('solo las preguntas sobre la situación propia llevan el resumen', () => {
  assert.equal(preguntaPersonal('¿Qué me falta para recibirme?'), true);
  assert.equal(preguntaPersonal('puedo rendir Física II'), true);
  assert.equal(preguntaPersonal('¿Cuántos parciales se pueden recuperar?'), false);
  assert.equal(preguntaPersonal('Requisitos para homologar materias'), false);
});

test('el resumen lista cursando, firmadas, aprobadas con nota y pendientes, sin datos personales', () => {
  const t = resumenAcademico('Ingeniería Química', 'Plan 2018', [m('Física I', 'aprobada', 4), m('Química General', 'cursando'), m('Cálculo II', 'firmada'), m('Termodinámica', 'pendiente', null, 5)], 4);
  assert.match(t, /Carrera: Ingeniería Química\. Plan: Plan 2018\./);
  assert.match(t, /Promedio de notas finales: 4,00\./);
  assert.match(t, /Cursando \(1\): Química General\./);
  assert.match(t, /Firmadas, falta el final \(1\): Cálculo II\./);
  assert.match(t, /Aprobadas \(1\): Física I \(nota 4\)\./);
  assert.match(t, /Pendientes, todavía no cursadas \(1\): Termodinámica\./);
});

test('el resumen nunca pasa del máximo y avisa cuántas materias quedan afuera', () => {
  const muchas = Array.from({ length: 300 }, (_, i) => m(`Materia número ${i} de la carrera`, 'pendiente'));
  const t = resumenAcademico('Carrera', 'Plan', muchas, null);
  assert.ok(t.length <= MAX_CONTEXTO);
  assert.match(t, /y \d+ más/);
});

test('"qué materias llevo" se contesta en el celular', () => {
  assert.equal(consultaPersonal('¿Qué materias llevo?'), 'materias_cursando');
  assert.equal(consultaPersonal('que materias estoy cursando'), 'materias_cursando');
  assert.equal(consultaPersonal('mis materias'), 'materias_cursando');
  assert.equal(consultaPersonal('qué materias llevo si repruebo Física'), null);
});

test('el texto de materias que llevás separa cursando y firmadas, y avisa si no hay', () => {
  assert.match(textoMateriasCursando([m('Física I', 'cursando'), m('Cálculo', 'firmada')]), /Estás cursando 1 materia:\n• Física I\n\nFirmadas, con el final pendiente:\n• Cálculo/);
  assert.match(textoMateriasCursando([m('Física I', 'aprobada', 3)]), /No tenés materias marcadas/);
});
