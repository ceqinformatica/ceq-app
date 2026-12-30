/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerHistorial } from '../historial-curie.ts';
import { historialParaIa, mensajesParaIa, MAX_LARGO_TURNO, MAX_TURNOS_CHARLA, perfilParaIa } from '../curie-charla.ts';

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

test('las respuestas con datos del celular no viajan, ni siquiera después de guardar y leer el chat', () => {
  const guardado = JSON.stringify([
    { id: 1, de: 'yo', texto: '¿qué materias me faltan?' },
    { id: 2, de: 'bot', texto: 'Te faltan 12 materias y tenés un 2 en Física I.', automatica: true, conDatos: true },
    { id: 3, de: 'bot', texto: 'Respuesta vieja sin marca.', automatica: true, fuentes: [{ n: 1, titulo: 'Tus datos en la app', url: null, texto: 'x' }] },
    { id: 4, de: 'bot', texto: 'Tus clases de hoy: Física I.' },
    { id: 5, de: 'bot', texto: 'Podés faltar a 1 parcial [1].', automatica: true, fuentes: [{ n: 1, titulo: 'Reglamento', url: null, texto: 'x' }] },
  ]);
  const leidos = leerHistorial(guardado);
  const dos = leidos.find((m) => m.id === 2);
  assert.ok(dos && dos.de === 'bot' && dos.conDatos === true, 'la marca sobrevive al guardado');
  assert.deepEqual(mensajesParaIa(leidos).map((m) => m.id), [5]);
});

test('la pregunta que contestó el celular tampoco viaja después, con la de reglamento que sigue', () => {
  const charla = [
    { id: 1, de: 'yo' as const, texto: '¿Cuántas veces puedo faltar?' }, { id: 2, de: 'bot' as const, texto: 'A un parcial [1].', automatica: true },
    { id: 3, de: 'yo' as const, texto: '¿Qué nota saqué en Física II?' }, { id: 4, de: 'bot' as const, texto: 'Aprobaste Física II con 2.' },
    { id: 5, de: 'yo' as const, texto: 'mi situación académica' }, { id: 6, de: 'bot' as const, texto: 'Tenés un 2.', automatica: true, conDatos: true },
    { id: 7, de: 'yo' as const, texto: 'me fue mal en Cálculo' },
  ];
  assert.deepEqual(mensajesParaIa(charla).map((m) => m.id), [1, 2]);
  assert.deepEqual(historialParaIa(mensajesParaIa(charla)).map((t) => t.texto), ['¿Cuántas veces puedo faltar?', 'A un parcial .']);
});

test('"Entendí" no viaja en el historial, y lo que escribió la persona queda igual', () => {
  const t = historialParaIa([
    { de: 'yo', texto: 'Entendí: "hola"\n\nque pasa si fañto' }, { de: 'bot', texto: 'Entendí: "que pasa si "falto""\n\nPodés faltar a un parcial [1].' },
  ]);
  assert.deepEqual(t.map((x) => x.texto), ['Entendí: "hola" que pasa si fañto', 'Podés faltar a un parcial .']);
});
