/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENSAJE_NO_ENCONTRADO, validarRespuesta } from '../../../supabase/functions/preguntar-reglamento/validar.ts';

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

test('una afirmación sin su cita invalida la respuesta', () => {
  assert.equal(validarRespuesta('Podés faltar a 5 parciales. También hay multa de 100.000 Gs. Ver [1].', PASAJES), null);
  assert.equal(validarRespuesta('Podés faltar a 1 parcial teórico sin justificar [1]. Además la universidad ofrece becas especiales.', PASAJES), null);
});

test('un número que no está en los pasajes citados invalida la respuesta', () => {
  assert.equal(validarRespuesta('Podés faltar a 5 parciales teóricos [1].', PASAJES), null);
  assert.equal(validarRespuesta('La recuperación vale desde 70 % [2].', PASAJES), null);
  assert.equal(validarRespuesta('El final debe ser mayor o igual a 60 % [1].', PASAJES), null, '60 % está en otro pasaje, no en el citado');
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
