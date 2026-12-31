/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENSAJE_NO_ENCONTRADO, soloContestadas, validarRespuesta } from '../../../supabase/functions/preguntar-reglamento/validar.ts';

const PASAJES = [
  'Art. 40 y 41. Puede faltar a 1 parcial teórico sin justificar y rinde regularización en el 1.er o 2.º periodo de finales.',
  'Art. 46. Puede optar quien tenga promedio teórico menor a 50 % pero mayor o igual a 30 %. La recuperación vale desde 60 %.',
  'Art. 57. CF = 0,40 × PG + 0,60 × EF. El examen final debe ser mayor o igual a 60 %.',
];

test('una respuesta con citas válidas y datos de los pasajes se muestra, en texto plano', () => {
  assert.equal(
    validarRespuesta('**Podés faltar a 1 parcial teórico** [1]. Lo regularizás en finales [1].', PASAJES),
    'Podés faltar a 1 parcial teórico [1]. Lo regularizás en finales [1].',
  );
  assert.equal(validarRespuesta('La nota es 0,40 del PG y 0,60 del final [3].', PASAJES), 'La nota es 0,40 del PG y 0,60 del final [3].');
  assert.ok(validarRespuesta('Podés recuperar con 30 % [2] y el final tiene que llegar a 60 % [3].', PASAJES));
  assert.ok(validarRespuesta('Rige en ambos casos, con 60 % [2, 3].', PASAJES));
  assert.ok(validarRespuesta('Se aplica a las dos situaciones del reglamento. [1]', PASAJES), 'una cita suelta pegada a la oración anterior');
});

test('una cita que no existe o un corchete raro invalida toda la respuesta', () => {
  for (const r of [
    'Dato [1]. Otro dato [9].', 'Dato [0].', 'Dato [1, 7].', 'Dato [1]. Otro [100].', '[1] y [12345]', '[1][9-10]',
    'Dato [1]. Otro [pasaje 3]', '[ 9 ] y [1]', '【9】 [1]', 'Dato [1] y algo [2',
  ]) assert.equal(validarRespuesta(r, PASAJES), null, r);
});

const P = { parcial: true };
const AV = 'Saqué lo que no pude comprobar en los textos oficiales: confirmá lo demás en Secretaría Académica.';

test('sin modo parcial, una afirmación sin su cita descarta toda la respuesta', () => {
  assert.equal(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [1]. Además la universidad ofrece becas especiales.', PASAJES), null);
});

test('en modo parcial se saca solo una oración sin cita, sin cifras ni marcas normativas, y se avisa', () => {
  assert.equal(
    validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [1]. Además la universidad ofrece becas especiales.', PASAJES, P),
    `Podés faltar a 1 parcial teórico sin justificar [1]. ${AV}`,
  );
  assert.equal(
    validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [1]. La universidad ofrece becas especiales. Confirmá tu caso en Secretaría Académica.', PASAJES, P),
    `Podés faltar a 1 parcial teórico sin justificar [1]. Confirmá tu caso en Secretaría Académica. ${AV}`,
    'aunque cierre derivando, se avisa que se sacó algo',
  );
  assert.equal(validarRespuesta('Podés faltar a 5 parciales. También hay multa de 100.000 Gs. Ver [1].', PASAJES, P), null, 'se sacan más de las que quedan');
});

test('modo parcial: nunca se saca una oración que pueda cambiar el sentido de lo que queda', () => {
  const casos = [
    'Tenés que cumplir 60 % en prácticos y 50 % en teóricos [2]. También tenés que haber asistido al 60 % de las teóricas y aprobado todas las prácticas. Con todo eso ya quedás habilitado [2].',
    'Podés regularizar una práctica [1]. Hace falta un justificativo.',
    'Podés rendir la recuperación [2]. Está prohibido para quienes tengan poco promedio.',
    'Podés rendir [1]. Sólo si pagaste las cuotas.',
    'Podés rendir [1]. Solo quienes pagaron las cuotas.',
    'Podés rendir [1]. Tampoco hay descuento para otros.',
    'Sí, podés rendir el final [1]. Para eso te falta 1 parcial aprobado con 55 %.',
    'Podés rendir la recuperación [2]. Perdés el derecho si faltás.',
    'Podés regularizar [1]. Si faltás, no podés.',
    'Necesitás cumplir estos requisitos:\n- Aprobar teóricos [1].\n- Algo que no está citado.\n- Otro [1].',
    'Podés rendir en finales [1]. Dicho examen es oral. Eso es todo [1].',
    'Podés rendir en finales [1]. Es oral. Ambos casos valen [1].',
    'Podés rendir en finales [1]. Es oral. Y además vale [1].',
    'Podés rendir en finales [1]. Es oral. - Así también valen [1].',
    'El recuperatorio es distinto. Este se aprueba con 60 puntos [1].',
    'Es falso lo siguiente. Se aprueba con 60 % [2].',
    'Para el régimen libre el criterio es distinto. Se aprueba con 60 % [2].',
    'Podés rendir [1]. Hay que presentar certificado médico.',
    'Podés rendir [1]. La norma fue derogada.',
  ];
  for (const c of casos) assert.equal(validarRespuesta(c, PASAJES, P), null, c);
});

test('modo parcial: el cierre fijo del prompt no se descarta', () => {
  assert.ok(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [1]. La universidad ofrece becas especiales. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.', PASAJES, P));
});

test('una oración con cita y un número que no está en lo citado invalida todo, también en modo parcial', () => {
  assert.equal(validarRespuesta('La recuperación vale desde 60 % [2]. Podés faltar a 5 parciales [1]. El final debe llegar a 60 % [3].', PASAJES, P), null);
  assert.equal(validarRespuesta('La recuperación vale desde 60 % [2]. Podés faltar a 5 parciales [1]. El final debe llegar a 60 % [3].', PASAJES), null);
});

test('un número que no está en los pasajes citados no se muestra', () => {
  assert.equal(validarRespuesta('Podés faltar a 5 parciales teóricos [1].', PASAJES), null);
  assert.equal(validarRespuesta('La recuperación vale desde 70 % [2].', PASAJES), null);
  assert.equal(validarRespuesta('El final debe ser mayor o igual a 60 % [1].', PASAJES), null, '60 % está en otro pasaje, no en el citado');
});

// Pasajes reales del documento inicial: las cifras chicas (0 a 100) no se pueden "colar" por ser pedazos de otras.
const REALES = [
  'Habilitación a examen final ("firma") — Art. 43\nPara tener derecho a examen final el estudiante debe:\n- a) Promedio ≥ 60 % en las Evaluaciones Parciales Prácticas (si las hay).\n- b) Promedio ≥ 50 % en las Evaluaciones Parciales Teóricas, o ≥ 60 % en el Examen de Recuperación.\n- d) Asistir como mínimo al 60 % de las clases teóricas y haber cumplido y aprobado el 100 % de las clases prácticas.',
  'Parciales — Art. 35, 40, 41\n- Mínimo 2 parciales teóricos por semestre.\n- Puede faltar a 1 parcial teórico sin justificar → rinde "regularización" en el 1.er o 2.º periodo de finales.',
];

test('los números se comparan completos, no por pedazos', () => {
  assert.ok(validarRespuesta('Necesitás promedio de 50 % en los parciales teóricos [1].', REALES));
  assert.equal(validarRespuesta('Necesitás promedio de 5 % en los parciales teóricos [1].', REALES), null, '5 no es 50');
  assert.equal(validarRespuesta('Necesitás 6 % de asistencia a las clases teóricas [1].', REALES), null, '6 no es 60');
  assert.equal(validarRespuesta('Podés faltar a 3 parciales teóricos sin justificar [2].', REALES), null, '3 no está en el pasaje');
  assert.equal(validarRespuesta('Podés faltar a 54 parciales teóricos sin justificar [2].', REALES), null, '54 sale de juntar 35, 40, 41 en el pasaje');
  assert.ok(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [2].', REALES));
});

test('cada oración se controla con sus propias citas', () => {
  assert.equal(validarRespuesta('Podés faltar a 100 parciales [2]. La firma pide 60 % de asistencia [1].', REALES, P), null, '100 está en [1], no en [2]: invalida todo');
  assert.ok(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [2]. La firma pide 60 % de asistencia a teoría [1].', REALES));
});

test('las respuestas correctas de siempre no se rechazan de más', () => {
  assert.ok(validarRespuesta('Según lo establecido en el Art. 43, necesitás 60 % de asistencia a las clases teóricas [1].', REALES), 'Art. no corta la oración');
  assert.ok(validarRespuesta('Para rendir el examen final necesitás:\n- Promedio de 60 % en los parciales prácticos [1].\n- Promedio de 50 % en los parciales teóricos [1].', REALES), 'intro de lista');
  assert.ok(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [2]. Ante la duda, consultá en Secretaría Académica.', REALES), 'cierre que deriva');
  assert.equal(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [2]. Consultá en Secretaría Académica antes de los 5 días.', REALES, P), null, 'la derivación no puede traer cifras');
  assert.ok(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [2]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.', REALES, P), 'frase de cierre del prompt');
  assert.equal(validarRespuesta('Lo siento, pero no encontré eso en los reglamentos.', REALES), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('La información sobre becas no se encuentra en los pasajes.', REALES), MENSAJE_NO_ENCONTRADO);
});

test('una cantidad en letras obliga a citar', () => {
  assert.equal(validarRespuesta('Podés faltar a cinco parciales. Además, la regularización es en finales [2].', REALES), null);
  assert.equal(validarRespuesta('Podés faltar a dos. Regularizás en finales [2].', REALES, P), null, 'una cantidad en letras sin cita nunca se saca');
});

test('sin citas no se muestra lo que dijo la IA', () => {
  assert.equal(validarRespuesta('Se permiten 5 faltas.', PASAJES), null);
  assert.equal(validarRespuesta('', PASAJES), null);
  assert.equal(validarRespuesta('   ', PASAJES), null);
});

test('una negativa corta que abre la respuesta se reemplaza por un mensaje fijo', () => {
  assert.equal(validarRespuesta('No lo encontré en los pasajes.', PASAJES), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('Eso no figura en los reglamentos cargados.', PASAJES), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('No se encontró esa información.', PASAJES), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('No figura en los reglamentos, pero en general se permiten 5 faltas y multa de 100.000.', PASAJES), null);
  assert.equal(validarRespuesta('Los días en que no se indica clase, son cinco faltas.', PASAJES), null);
  assert.equal(validarRespuesta('No figura, pero seguramente se permiten faltas ' + 'x'.repeat(400), PASAJES), null);
});

test('una apertura sin cita invalida la respuesta: por eso el prompt pide empezar ya con la respuesta citada', () => {
  assert.equal(validarRespuesta('Buena pregunta. Podés faltar a 1 parcial teórico sin justificar [1].', PASAJES), null);
  assert.equal(validarRespuesta('Buena pregunta. Podés faltar a 1 parcial teórico sin justificar [1].', PASAJES, P), null);
});

test('del historial de una app vieja no llega a la IA la pregunta que se contestó en el celular', () => {
  const yo = (texto: string) => ({ de: 'yo', texto }), curie = (texto: string) => ({ de: 'curie', texto });
  assert.deepEqual(soloContestadas([yo('¿Cuántas veces puedo faltar?'), curie('A un parcial.'), yo('¿Qué nota saqué en Física II?'), yo('mi promedio')]), [yo('¿Cuántas veces puedo faltar?'), curie('A un parcial.')]);
  assert.deepEqual(soloContestadas([yo('¿Qué nota saqué en Física II?'), yo('¿Cómo homologo?'), curie('Con una nota.')]), [yo('¿Cómo homologo?'), curie('Con una nota.')]);
  assert.deepEqual(soloContestadas([null, 'x', yo('hola')]), []);
});
