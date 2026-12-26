/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limpiarRespuesta, leerRespuesta, MAX_PREGUNTA } from '../asistente.ts';
import { corregirPregunta, paraBuscar, prepararConsulta, sinRespuesta, temasDe } from '../curie-tecleo.ts';

const bien = (p: string) => corregirPregunta(p).texto;

test('corrige el tecleo de una pregunta de reglamento, con las teclas de al lado', () => {
  const casos: [string, string][] = [
    ['Que pasa si fañto a in ginal?', 'Que pasa si falto a un final?'],
    ['cuantas vecea puedo faltar a un parciak', 'cuantas veces puedo faltar a un parcial'],
    ['como pido revison de mi exanen', 'como pido revisión de mi examen'],
    ['cuando vemce mi firna', 'cuando vence mi firma'],
    ['que necesito para el recuperatprio', 'que necesito para el recuperatorio'],
    ['como me desmatriculp', 'como me desmatriculo'],
    ['puedo homologsr una materia', 'puedo homologar una materia'],
    ['como pido una becs', 'como pido una beca'],
  ];
  for (const [mal, ok] of casos) assert.equal(bien(mal), ok, mal);
});

test('no toca palabras que existen, nombres propios, códigos ni números', () => {
  for (const p of [
    'quiero pasarme a farmacia', 'que pasa si me copio en un examen', 'puedo rendir con la profe Benítez', 'el año que viene hay clases en la mañana',
    'puedo usar calculadora en el parcial', 'me enfermé el día del final', 'hay que pagar algo por el título', 'cuánto cuesta el carnet', 'tengo un hijo y no llego a la clase',
    'puedo llevar agua al examen', 'mi hermana puede retirar mi certificado', 'me mudé y cambié de número', 'necesito el RUC de la facultad', 'estoy embarazada, qué hago con los parciales',
  ]) assert.deepEqual(corregirPregunta(p), { texto: p, cambio: false }, p);
});

test('suma las palabras del reglamento, sin cifras ni palabras que cambian la búsqueda', () => {
  assert.match(paraBuscar('Que pasa si falto a un final?'), /^Que sucede si falto a un final\? \(Temas: .*inasistencia.*examen final/);
  assert.match(paraBuscar('cuanto dura la firma'), /vigencia/);
  assert.match(paraBuscar('puedo usar el celular en el examen'), /dispositivos electrónicos/);
  assert.equal(paraBuscar('quien es el rector'), 'quien es el rector');
  // Las que en la base disparan otra búsqueda (plan de estudios y contactos).
  const otra = /requisito|habilit|aprobar|aprobad|cursar(?!\w)|nivel|correlativ|secretar|contact|reclamo|queja|\bceq\b/i;
  for (const p of FRASES) for (const t of temasDe(p)) {
    assert.doesNotMatch(t.replace(/recursar/g, ''), otra, `${p}: ${t}`);
    assert.doesNotMatch(t, /\d/, t);
  }
});

test('una pregunta larga no pasa el tope por las palabras sumadas', () => {
  const larga = `que pasa si falto a un final ${'porque '.repeat(66)}`.trim();
  assert.ok(larga.length <= MAX_PREGUNTA);
  assert.equal(paraBuscar(larga), larga);
});

test('"Entendí" sale solo si se corrigió, con sus palabras y sin las sumadas', () => {
  const mal = prepararConsulta('Que pasa si fañto a in ginal?', 'Que pasa si fañto a in ginal?');
  assert.equal(mal.entendi, 'Entendí: "Que pasa si falto a un final?"\n\n');
  assert.match(mal.consulta, /inasistencia/);
  const ok = prepararConsulta('Que pasa si falto a un final?', 'Que pasa si falto a un final?');
  assert.equal(ok.entendi, '');
  // Repregunta: viaja con el tema anterior, pero "Entendí" repite solo lo que escribió ahora.
  assert.equal(prepararConsulta('y al recuperatprio?', 'puedo faltar a un final y al recuperatprio?').entendi, 'Entendí: "y al recuperatorio?"\n\n');
});

test('cuando no lo encuentra lo dice una sola vez, sin artículos de otra cosa', () => {
  const NO = 'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';
  const deJosie = 'No encontré información sobre exámenes finales en los reglamentos cargados. El reglamento solo menciona que hay una tolerancia de 15 minutos para el inicio de las clases [4]. En días de lluvia es de 30 minutos [4]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.';
  assert.equal(limpiarRespuesta(deJosie), NO);
  assert.equal(limpiarRespuesta('Los textos cargados no mencionan el costo del carnet [2]. La biblioteca abre a las 8 [2].'), NO);
  const r = leerRespuesta({ estado: 'ok', modo: 'ia', respuesta: deJosie, fuentes: [{ n: 4, titulo: 'Reglamento', url: null, texto: 'Art. 32' }] });
  assert.deepEqual(r, { estado: 'ok', modo: 'ia', respuesta: NO, fuentes: [] });
});

test('una regla que empieza con "no" y una respuesta a medias se dejan como están', () => {
  for (const t of [
    'No hay justificativo de inasistencia válido para los exámenes finales [1]. Si no vas, perdés el derecho a ese examen [1].',
    'No podés rendir sin la firma, según el reglamento [2].',
    'No encontré el costo en los textos cargados, pero el trámite se hace en Secretaría Académica [2]. Llevá tu cédula [2].',
    'Pedilo en Secretaría Académica [2]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.',
    'El reglamento no permite usar el celular en el examen [1].',
  ]) assert.equal(limpiarRespuesta(t), t);
  assert.equal(limpiarRespuesta('El título se pide al egresar [1]. Los textos cargados no dicen cuánto tarda. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.'),
    'El título se pide al egresar [1]. Los textos cargados no dicen cuánto tarda.');
});

test('de un tema que sí está cargado no dice que no hay nada', () => {
  assert.match(sinRespuesta('que pasa si fañto a in ginal', 'general'), /^Ese tema está en los reglamentos/);
  assert.equal(sinRespuesta('quien gano el mundial', 'general'), 'general');
});

const FRASES = `
Que pasa si falto a un final?
puedo justificar mi falta a un final
cuantas veces puedo faltar a un parcial
que pasa si falto al recuperatorio
que pasa si falto a un laboratorio
cuanto de asistencia necesito
cuando se rinde la regularizacion
cuanto dura la firma
no saque la firma
que necesito para tener la firma
que pasa si me aplazo tres veces
cuantas veces puedo rendir un final
cuantos llamados hay por semestre
con que nota apruebo
como se calcula la nota final
hasta cuando puedo reclamar la nota del final
cuanto tardan en entregar las notas del parcial
cuando salen las notas del final
puedo usar el celular en el examen
que pasa si me copio en un examen
que pasa si llego tarde a clase
puedo mejorar mi promedio de parciales
puedo pedir otro profe
cuantos parciales hay por materia
como me anoto para un final
como me inscribo a las materias
como me doy de baja de una materia
quiero sumar una materia mas
me sirve una materia de otra carrera
vengo de otra universidad
como pido una mesa especial
como saco mi titulo
como retiro libros de la biblioteca
hay becas
como pido mi certificado de notas
necesito una constancia
como me cambio de carrera
como me paso al plan nuevo
puedo hacer dos carreras
como hago para ser ayudante
como justifico una falta a clases
me chocan dos finales el mismo dia
como consigo el correo de la facu
`.trim().split('\n');
