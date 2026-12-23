import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultaPersonal } from '../curie.ts';
import { PREGUNTAS_EJEMPLO } from '../asistente.ts';
import { frasePorMateria, MAX_CONTEXTO, preguntaPersonal, resumenAcademico, textoMateriasCursando, type MateriaResumen } from '../curie-datos.ts';

const m = (nombre: string, estado: MateriaResumen['estado'], nota: number | null = null, semestre = 1): MateriaResumen => ({ nombre, semestre, estado, nota, optativa: false });

const PLAN = ['Física I', 'Física II', 'Simulación de Procesos', 'Síntesis Orgánica', 'Cálculo II'];

test('solo las frases claramente sobre la situación propia llevan el resumen', () => {
  for (const p of ['¿Qué me falta para recibirme?', 'cuál es mi promedio', 'mis notas', 'Hola Curie, ¿qué materias tengo aprobadas?', 'qué finales debo', 'qué materias me faltan para recibirme', 'voy bien con la carrera?', 'en qué semestre voy', 'cuántas optativas hice', 'cuántas materias me faltan']) assert.equal(preguntaPersonal(p), true, p);
  for (const p of ['puedo rendir Física II', 'puedo cursar Síntesis Orgánica', 'puedo rendir Simulación de Procesos', 'me habilitan para cursar Física II', 'qué me habilita Cálculo II', 'tengo aprobada Física I', 'qué nota saqué en Física I', 'ya aprobé Cálculo II', '¿Puedo rendir Física II?']) { assert.equal(frasePorMateria(p), true, p); assert.equal(preguntaPersonal(p), false, p); assert.equal(preguntaPersonal(p, PLAN), true, p); }
});

test('las preguntas generales nunca llevan el resumen', () => {
  const generales = [
    '¿Cuántos parciales se pueden recuperar?', 'Requisitos para homologar materias', 'me pasás el teléfono del CEQ', '¿Cómo tramito mi carnet?', 'cuál es la nota mínima para aprobar', 'cuándo es la mesa de la cursada',
    '¿Cuántas veces puedo rendir un final?', 'cuántas veces puedo cursar una materia', 'puedo rendir un parcial si falté', 'cuándo puedo rendir finales', 'puedo rendir un examen extraordinario',
    'qué tengo que hacer para homologar materias', 'qué debo hacer para cambiar de plan', 'cómo puedo inscribirme a un final', 'dónde puedo hacer mi carnet', 'puedo hacer un cambio de carrera',
    'qué documentos debo llevar', 'puedo llevar calculadora al examen', 'cuánto falta para las vacaciones', 'cuántos días me quedan para reclamar una nota', 'cuánto me falta para que venza el carnet',
    'dónde veo mis notas', 'mi carrera tiene pasantía', 'qué pasa si curse dos veces la misma materia', 'la mesa sigue firme?',
    '¿Puedo rendir online?', '¿Puedo rendir libre?', '¿Puedo rendir después de la fecha?', '¿Puedo cursar trabajando?', '¿Puedo cursar optativas de otra carrera?', '¿Debo firmar asistencia?',
    'Hola, ¿dónde veo mis notas?', 'Hola Curie, ¿cómo reclamo mis notas?', '¿A dónde reclamo mis notas?', '¿Quién carga mis notas?', '¿Mis notas son privadas?', '¿Cuánto duran mis firmas?', '¿Para qué sirve mi promedio?',
    '¿Qué nota tengo que sacar para aprobar?', '¿Qué nota debo sacar para exonerar?', '¿Qué materias tengo que aprobar para la pasantía?', '¿Qué necesito para recibirme?', 'tengo clase de Física I mañana', 'tengo el libro de Cálculo II', 'tengo una duda sobre Física I', 'tengo que comprar guardapolvo para Física I', 'tengo examen de física', 'debo firmar la lista de Física I', 'puedo cursar Cálculo II en otra facultad', 'puedo firmar Cálculo II con 60% de asistencia', 'qué me habilita el título de Síntesis Orgánica', 'qué nota saqué en el final se promedia', 'qué nota saque en cada parcial cuenta', '¿Qué me falta para inscribirme?',
    '¿Qué pasa si no aprobé el final en tres oportunidades?', 'Si ya firmé, ¿cuántos años vale la firma?', ...PREGUNTAS_EJEMPLO,
  ];
  for (const p of generales) { assert.equal(preguntaPersonal(p, PLAN), false, p); assert.equal(preguntaPersonal(p), false, p); }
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
