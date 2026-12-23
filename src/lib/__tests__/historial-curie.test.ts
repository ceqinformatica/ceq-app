import assert from 'node:assert/strict';
import test from 'node:test';
import { claveHistorial, generacionHistorial, puedeGuardarHistorial, subirGeneracionHistorial, leerHistorial, MAX_MENSAJES_GUARDADOS, sinRespuestasVencidas, textoHistorial, type MensajeGuardado } from '../historial-curie.ts';

test('el historial se guarda y se lee igual', () => {
  const m: MensajeGuardado[] = [
    { id: 1, de: 'yo', texto: '¿Qué clases tengo hoy?' },
    { id: 2, de: 'bot', texto: 'Hoy tenés 1 clase', ir: { ruta: '/agenda', nombre: 'Agenda' } },
    { id: 3, de: 'bot', texto: 'Según el reglamento…', automatica: true, fuentes: [{ n: 1, titulo: 'Reglamento', url: 'https://ejemplo.py/r', texto: 'Art. 1' }] },
  ];
  assert.deepEqual(leerHistorial(textoHistorial(m)), m);
});

test('lo roto o raro se ignora sin romper', () => {
  assert.deepEqual(leerHistorial(null), []);
  assert.deepEqual(leerHistorial('no es json'), []);
  assert.deepEqual(leerHistorial('{"a":1}'), []);
  const r = leerHistorial(JSON.stringify([
    { id: 1, de: 'yo', texto: 'hola' },
    { id: 'x', de: 'yo', texto: 'sin id' },
    { id: 2, de: 'otro', texto: 'rol raro' },
    { id: 3, de: 'bot', texto: '' },
    { id: 4, de: 'bot', texto: 'ok', ir: { ruta: 'javascript:1', nombre: 'x' }, fuentes: [{ n: 1, titulo: 't', texto: 'x', url: 'http://inseguro' }] },
  ]));
  assert.equal(r.length, 2);
  assert.equal((r[1] as { ir?: unknown }).ir, undefined);
  assert.equal((r[1] as { fuentes?: { url: string | null }[] }).fuentes?.[0].url, null);
});

test('solo se guardan los últimos mensajes y la clave es por cuenta', () => {
  const muchos: MensajeGuardado[] = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, de: 'yo' as const, texto: `m${i}` }));
  const r = leerHistorial(textoHistorial(muchos));
  assert.equal(r.length, MAX_MENSAJES_GUARDADOS);
  assert.equal(r[r.length - 1].id, 100);
  assert.notEqual(claveHistorial('a'), claveHistorial('b'));
});

test('una ruta que parece enlace externo se descarta', () => {
  const r = leerHistorial(JSON.stringify([{ id: 1, de: 'bot', texto: 'x', ir: { ruta: '//sitio.com', nombre: 'x' } }]));
  assert.equal((r[0] as { ir?: unknown }).ir, undefined);
});

test('las respuestas de agenda de otro día se descartan con su pregunta', () => {
  const ayer = new Date(2026, 11, 22, 10).getTime();
  const hoy = new Date(2026, 11, 23, 9).getTime();
  const m: MensajeGuardado[] = [
    { id: 1, de: 'yo', texto: '¿Qué clases tengo hoy?', en: ayer },
    { id: 2, de: 'bot', texto: 'Hoy tenés 2 clases', en: ayer, ir: { ruta: '/agenda', nombre: 'Agenda' } },
    { id: 3, de: 'yo', texto: '¿Cuántas veces puedo faltar?', en: ayer },
    { id: 4, de: 'bot', texto: 'Según el reglamento…', en: ayer },
    { id: 5, de: 'yo', texto: '¿Qué clases tengo hoy?', en: hoy },
    { id: 6, de: 'bot', texto: 'Hoy tenés 1 clase', en: hoy, ir: { ruta: '/agenda', nombre: 'Agenda' } },
    { id: 7, de: 'bot', texto: 'Sin fecha', ir: { ruta: '/agenda', nombre: 'Agenda' } },
  ];
  assert.deepEqual(sinRespuestasVencidas(m, hoy).map((x) => x.id), [3, 4, 5, 6]);
});

test('tras un borrado general, quien cargó antes ya no puede guardar', () => {
  const antes = generacionHistorial();
  assert.equal(puedeGuardarHistorial(antes), true);
  subirGeneracionHistorial();
  assert.equal(puedeGuardarHistorial(antes), false);
  assert.equal(puedeGuardarHistorial(generacionHistorial()), true);
});
