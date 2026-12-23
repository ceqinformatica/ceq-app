/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AYUDA, esPestana, mostrarBotonPasteur, preguntaConContexto, respuestaBasica } from '../pasteur.ts';
import { MAX_PREGUNTA } from '../asistente.ts';

test('lo básico se responde sin consultar y lo demás va a buscar', () => {
  assert.match(respuestaBasica('Hola!') ?? '', /Pasteur/);
  assert.match(respuestaBasica('buenas tardes') ?? '', /Pasteur/);
  assert.match(respuestaBasica('Muchas gracias') ?? '', /De nada/);
  assert.match(respuestaBasica('gracias!!') ?? '', /De nada/);
  assert.match(respuestaBasica('chau') ?? '', /Hasta luego/);
  assert.match(respuestaBasica('¿Quién sos?') ?? '', /Pasteur/);
  assert.equal(respuestaBasica('¿Qué podés hacer?'), AYUDA);
  assert.equal(respuestaBasica('ayuda'), AYUDA);
  assert.equal(respuestaBasica('hola, cuántas veces puedo faltar a un parcial'), null);
  assert.equal(respuestaBasica('¿Cuántas veces puedo faltar?'), null);
  assert.equal(respuestaBasica('gracias por nada pero cuántas faltas hay'), null);
  assert.equal(respuestaBasica('   '), null);
});

test('una repregunta corta hereda el tema; una pregunta completa va sola', () => {
  const antes = '¿Cuántas veces puedo faltar a un parcial?';
  assert.equal(preguntaConContexto(null, '¿y si falto a dos?'), '¿y si falto a dos?');
  assert.equal(preguntaConContexto(antes, '¿y si falto a dos?'), `${antes} ¿y si falto a dos?`);
  assert.equal(preguntaConContexto(antes, 'y en el laboratorio'), `${antes} y en el laboratorio`);
  assert.equal(preguntaConContexto(antes, 'cuántas materias por semestre'), 'cuántas materias por semestre');
  assert.equal(preguntaConContexto(antes, '¿Puedo homologar Física General en Ingeniería Química?'), '¿Puedo homologar Física General en Ingeniería Química?');
  assert.equal(preguntaConContexto(antes, 'cuándo es el período de matriculación'), 'cuándo es el período de matriculación');
});

test('el contexto nunca pasa el máximo y lo nuevo se conserva', () => {
  const larga = 'palabra '.repeat(80).trim();
  const r = preguntaConContexto(larga, '¿y si falto a dos?');
  assert.ok(r.length <= MAX_PREGUNTA);
  assert.ok(r.endsWith('¿y si falto a dos?'));
  const casiLlena = 'a'.repeat(MAX_PREGUNTA - 5);
  assert.equal(preguntaConContexto('algo anterior', casiLlena), casiLlena);
});

test('el botón flotante se oculta en acceso, seguridad, panel y en el propio chat', () => {
  for (const r of ['/', '/ceq', '/carrera', '/materia/abc', '/tramites', '/perfil', '/homologaciones']) assert.equal(mostrarBotonPasteur(r), true, r);
  for (const r of ['/asistente', '/login', '/onboarding', '/pin', '/auth/callback', '/admin', '/admin/asistente', '/privacidad', '/terminos', '/verificar', '/carnet-validar', '/invitacion-admin']) assert.equal(mostrarBotonPasteur(r), false, r);
  assert.equal(mostrarBotonPasteur(''), false);
  assert.equal(mostrarBotonPasteur('/asistentes-otros'), true);
  assert.equal(esPestana('/ceq'), true);
  assert.equal(esPestana('/tramites'), false);
});
