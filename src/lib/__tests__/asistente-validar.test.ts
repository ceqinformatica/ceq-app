/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENSAJE_NO_ENCONTRADO, validarRespuesta } from '../../../supabase/functions/preguntar-reglamento/validar.ts';

test('una respuesta con citas válidas se muestra, en texto plano', () => {
  assert.equal(validarRespuesta('**Podés faltar a un parcial** [1]. Lo regularizás en finales [2].', 3), 'Podés faltar a un parcial [1]. Lo regularizás en finales [2].');
  assert.equal(validarRespuesta('Rige para ambos casos [1, 2].', 2), 'Rige para ambos casos [1, 2].');
});

test('una cita que no existe invalida toda la respuesta', () => {
  assert.equal(validarRespuesta('Dato [1]. Otro dato [9].', 2), null);
  assert.equal(validarRespuesta('Dato [0].', 2), null);
  assert.equal(validarRespuesta('Dato [1, 7].', 2), null);
});

test('sin citas no se muestra lo que dijo la IA', () => {
  assert.equal(validarRespuesta('Se permiten 5 faltas.', 3), null);
  assert.equal(validarRespuesta('', 3), null);
  assert.equal(validarRespuesta('   ', 3), null);
});

test('una negativa corta se reemplaza por un mensaje fijo, y una negativa con datos no pasa', () => {
  assert.equal(validarRespuesta('No lo encontré en los pasajes.', 3), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('Eso no figura en los reglamentos cargados.', 3), MENSAJE_NO_ENCONTRADO);
  assert.equal(validarRespuesta('No figura en los reglamentos, pero en general se permiten 5 faltas y multa de 100.000.', 3), null);
  assert.equal(validarRespuesta('Los días en que no se indica clase, son cinco faltas.', 3), null);
  assert.equal(validarRespuesta('No figura, pero seguramente se permiten faltas ' + 'x'.repeat(400), 3), null);
});
