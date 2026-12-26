/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marcarTutorialVisto, PASOS_TUTORIAL, reiniciarTutorial, tutorialVisto } from '../tutorial-diagrama.ts';

test('sale una vez por sesión y vuelve a salir después de reiniciar', () => {
  reiniciarTutorial();
  assert.equal(tutorialVisto(), false);
  marcarTutorialVisto();
  assert.equal(tutorialVisto(), true);
  reiniciarTutorial();
  assert.equal(tutorialVisto(), false);
});

test('los pasos son cortos y no usan emojis', () => {
  assert.ok(PASOS_TUTORIAL.length >= 3 && PASOS_TUTORIAL.length <= 5);
  const emoji = /\p{Extended_Pictographic}/u;
  for (const p of PASOS_TUTORIAL) {
    assert.ok(p.titulo.length > 0 && p.texto.length > 0 && p.texto.length < 260);
    assert.ok(!emoji.test(p.titulo + p.texto), `sin emojis en ${p.id}`);
  }
});

test('el diagrama ya no enseña a mantener apretado: se toca y se usa "Ver detalles"', () => {
  const textos = PASOS_TUTORIAL.map((p) => p.texto).join(' ');
  assert.ok(!/manten/i.test(textos));
  assert.ok(textos.includes('"Ver detalles"'));
});
