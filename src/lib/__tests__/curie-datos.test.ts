import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultaPersonal } from '../curie.ts';
import { PREGUNTAS_EJEMPLO } from '../asistente.ts';
import { MAX_CONTEXTO, preguntaPersonal, resumenAcademico, textoMateriasCursando, type MateriaResumen } from '../curie-datos.ts';

const m = (nombre: string, estado: MateriaResumen['estado'], nota: number | null = null, semestre = 1): MateriaResumen => ({ nombre, semestre, estado, nota, optativa: false });

test('solo las preguntas sobre la situación propia llevan el resumen', () => {
  for (const p of ['¿Qué me falta para recibirme?', 'puedo rendir Física II', 'ya pasé Física I?', 'qué materias pendientes tengo', 'voy bien con la carrera?', 'cuál es mi promedio', 'mis notas', 'qué me habilita Cálculo II', 'qué notas tengo', 'qué nota saqué en Física I', 'qué materias tengo aprobadas', 'qué finales debo', 'tengo aprobada Física I', 'me habilitan para cursar Física II', 'puedo rendir Simulación de Procesos', 'puedo cursar Síntesis Orgánica', 'cuántas optativas hice', 'en qué semestre voy']) assert.equal(preguntaPersonal(p), true, p);
  for (const p of ['¿Cuántos parciales se pueden recuperar?', 'Requisitos para homologar materias', 'me pasás el teléfono del CEQ', '¿Cómo tramito mi carnet?', 'cuál es la nota mínima para aprobar', 'cuándo es la mesa de la cursada', '¿Cuántas veces puedo rendir un final?', 'cuántas veces puedo cursar una materia', 'puedo rendir un parcial si falté', 'cuándo puedo rendir finales', 'puedo rendir un examen extraordinario', 'qué tengo que hacer para homologar materias', 'qué debo hacer para cambiar de plan', 'cómo puedo inscribirme a un final', 'dónde puedo hacer mi carnet', 'puedo hacer un cambio de carrera', 'qué documentos debo llevar', 'puedo llevar calculadora al examen', 'cuánto falta para las vacaciones', 'cuántos días me quedan para reclamar una nota', 'cuánto me falta para que venza el carnet', 'dónde veo mis notas', 'mi carrera tiene pasantía', 'qué pasa si curse dos veces la misma materia', 'la mesa sigue firme?', ...PREGUNTAS_EJEMPLO]) assert.equal(preguntaPersonal(p), false, p);
});

test('el resumen lista cursando, firmadas, aprobadas con nota y pendientes, sin datos personales', () => {
  const t = resumenAcademico('Ingeniería Química', 'Plan 2018', [m('Física I', 'aprobada', 4), m('Química General', 'cursando'), m('Cálculo II', 'firmada'), m('Termodinámica', 'pendiente', null, 5), { ...m('Optativa A', 'pendiente'), optativa: true }], [{ nombre: 'Optativa I', exigidas: 1, aprobadas: 0 }]);
  assert.match(t, /Carrera: Ingeniería Química\. Plan: Plan 2018\./);
  assert.match(t, /Cursando \(1\): Química General\./);
  assert.match(t, /Firmadas, falta el final \(1\): Cálculo II\./);
  assert.match(t, /Aprobadas \(1\): Física I \(nota 4\)\./);
  assert.match(t, /Optativas: Optativa I, aprobó 0 de 1 exigidas\./);
  assert.match(t, /Obligatorias pendientes, todavía no cursadas \(1\): Termodinámica\./);
});

test('el resumen nunca pasa del máximo y avisa cuántas materias quedan afuera', () => {
  const muchas = Array.from({ length: 300 }, (_, i) => m(`Materia número ${i} de la carrera`, 'pendiente'));
  const t = resumenAcademico('Carrera', 'Plan', muchas, []);
  assert.ok(t.length <= MAX_CONTEXTO);
  assert.match(t, /y \d+ más/);
});

test('"qué materias llevo" se contesta en el celular', () => {
  assert.equal(consultaPersonal('¿Qué materias llevo?'), 'materias_cursando');
  assert.equal(consultaPersonal('que materias estoy cursando'), 'materias_cursando');
  assert.equal(consultaPersonal('mis materias'), 'materias_cursando');
  assert.equal(consultaPersonal('cuántas materias llevo'), 'materias_cursando');
  assert.equal(consultaPersonal('qué materias tengo'), 'materias_cursando');
  assert.equal(consultaPersonal('qué materias llevo si repruebo Física'), null);
});

test('el texto de materias que llevás separa cursando y firmadas, y avisa si no hay', () => {
  assert.match(textoMateriasCursando([m('Física I', 'cursando'), m('Cálculo', 'firmada')]), /Estás cursando 1 materia:\n• Física I\n\nFirmadas, con el final pendiente:\n• Cálculo/);
  assert.match(textoMateriasCursando([m('Física I', 'aprobada', 3)]), /No tenés materias marcadas/);
});
