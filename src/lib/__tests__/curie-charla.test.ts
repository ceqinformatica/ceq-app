/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historialParaIa, MAX_LARGO_TURNO, MAX_TURNOS_CHARLA, perfilParaIa } from '../curie-charla.ts';

test('el historial se queda con los últimos mensajes, sin citas ni avisos', () => {
  const h = historialParaIa([
    { de: 'yo', texto: 'uno' },
    { de: 'bot', texto: 'Podés faltar a 1 parcial [1]. También [2, 3].' },
    { de: 'bot', texto: 'No pude responder ahora.', aviso: true },
    { de: 'yo', texto: 'dos' }, { de: 'bot', texto: 'respuesta dos' }, { de: 'yo', texto: 'tres' },
  ]);
  assert.equal(h.length, MAX_TURNOS_CHARLA);
  assert.deepEqual(h.map((t) => t.texto), ['Podés faltar a 1 parcial . También .', 'dos', 'respuesta dos', 'tres']);
  assert.ok(h.every((t) => !/\[\d/.test(t.texto)));
  assert.deepEqual(h.map((t) => t.de), ['curie', 'yo', 'curie', 'yo']);
});

test('cada turno se recorta y los vacíos se descartan', () => {
  const h = historialParaIa([{ de: 'bot', texto: 'a'.repeat(1000) }, { de: 'yo', texto: ' [1] ' }]);
  assert.equal(h.length, 1);
  assert.equal(h[0].texto.length, MAX_LARGO_TURNO);
});

test('un emoji no se parte al recortar', () => {
  const h = historialParaIa([{ de: 'yo', texto: '😀'.repeat(400) }]);
  assert.equal(Array.from(h[0].texto).length, MAX_LARGO_TURNO);
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(h[0].texto));
});

test('el perfil necesita carrera y plan', () => {
  assert.equal(perfilParaIa('Ingeniería Química', 'Plan 2018'), 'Carrera: Ingeniería Química. Plan: Plan 2018.');
  assert.equal(perfilParaIa(null, 'Plan 2018'), null);
  assert.equal(perfilParaIa('Química', '  '), null);
});
