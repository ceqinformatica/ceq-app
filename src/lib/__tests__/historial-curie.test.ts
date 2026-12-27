import assert from 'node:assert/strict';
import test from 'node:test';
import { textoHistorial } from './historial-de-antes.ts';
import {
  charlaDeAntes, charlasDeMas, claveCharla, claveHistorial, cuandoCharla, diaCharla, fechasDeCharla, generacionHistorial, ID_CHARLA_ANTERIOR, leerCharla, leerHistorial, MAX_CHARLAS,
  MAX_LETRAS_CHARLAS, MAX_MENSAJES_GUARDADOS, nuevoIdCharla, ordenarCharlas, prefijoCharlas, puedeGuardarHistorial, subirGeneracionHistorial, textoCharla, tituloCharla,
  type CharlaGuardada, type MensajeGuardado,
} from '../historial-curie.ts';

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

test('tras un borrado general, quien cargó antes ya no puede guardar', () => {
  const antes = generacionHistorial();
  assert.equal(puedeGuardarHistorial(antes), true);
  subirGeneracionHistorial();
  assert.equal(puedeGuardarHistorial(antes), false);
  assert.equal(puedeGuardarHistorial(generacionHistorial()), true);
});

const yo = (id: number, texto: string, en?: number): MensajeGuardado => ({ id, de: 'yo', texto, ...(en ? { en } : {}) });
const bot = (id: number, texto: string, en?: number): MensajeGuardado => ({ id, de: 'bot', texto, ...(en ? { en } : {}) });
const hora = (d: number, h = 10, m = 0) => new Date(2026, 11, d, h, m).getTime();

test('una conversación se guarda y se lee igual', () => {
  const c: CharlaGuardada = { id: 'a-1', titulo: '¿Puedo homologar Física I?', inicio: hora(23), ultimo: hora(23, 11), mensajes: [yo(1, '¿Puedo homologar Física I?', hora(23)), { id: 2, de: 'bot', texto: 'Sí', automatica: true, reportada: true, en: hora(23, 11) }] };
  assert.deepEqual(leerCharla('a-1', textoCharla(c)), c);
});

test('una conversación rota o vacía no se muestra', () => {
  for (const crudo of [null, '', 'x', 'null', '[]', '{}', '{"mensajes":3}', '{"mensajes":[]}', '{"mensajes":[{"id":1}]}']) assert.equal(leerCharla('a', crudo), null, String(crudo));
  const sinHoras = leerCharla('a', JSON.stringify({ mensajes: [{ id: 1, de: 'yo', texto: 'mi promedio' }] }));
  assert.equal(sinHoras?.titulo, 'Mi promedio');
  assert.equal(cuandoCharla(sinHoras!.ultimo, hora(26)), 'Sin fecha');
});

test('la conversación única de antes pasa entera al historial', () => {
  const m = [yo(1, 'hola'), bot(2, '¡Hola!'), yo(7, '¿qué necesito para rendir el final?', hora(23)), bot(8, 'La firma', hora(24))];
  const c = charlaDeAntes(textoHistorial(m), hora(26));
  assert.deepEqual(c, { id: ID_CHARLA_ANTERIOR, titulo: '¿Qué necesito para rendir el final?', inicio: hora(23), ultimo: hora(24), mensajes: m });
  assert.equal(charlaDeAntes(textoHistorial([yo(1, 'mi promedio')]), hora(26))?.ultimo, hora(26), 'sin horas: la de ahora');
  for (const crudo of [null, '[]', 'x']) assert.equal(charlaDeAntes(crudo, 1), null);
});

test('las conversaciones de una cuenta no se confunden con las de otra ni con la clave de antes', () => {
  assert.ok(claveCharla('u1', 'x').startsWith(prefijoCharlas('u1')));
  assert.ok(!claveCharla('u10', 'x').startsWith(prefijoCharlas('u1')));
  assert.ok(!claveHistorial('u1').startsWith(prefijoCharlas('u1')));
  assert.notEqual(nuevoIdCharla(5, 0.1), nuevoIdCharla(5, 0.2));
});

test('el título es la primera pregunta de verdad', () => {
  assert.equal(tituloCharla([yo(1, 'hola'), bot(2, '¡Hola!'), yo(3, '  que examen   me falta\nrendir ')]), 'Que examen me falta rendir');
  assert.equal(tituloCharla([yo(1, 'hola')]), 'Hola');
  assert.equal(tituloCharla([yo(1, 'hola'), yo(2, '¿mi promedio?')], 'Hola'), '¿Mi promedio?', 'el saludo deja el lugar');
  assert.equal(tituloCharla([yo(50, 'otra cosa')], 'Mi promedio'), 'Mi promedio', 'no cambia cuando la primera ya no está');
  assert.equal(tituloCharla([]), 'Conversación');
  const largo = tituloCharla([yo(1, 'a'.repeat(300))]);
  assert.equal(Array.from(largo).length, 90);
  assert.ok(largo.endsWith('…'));
  assert.ok(!tituloCharla([yo(1, `${'a'.repeat(88)}😀😀😀`)]).includes('\uFFFD'));
});

test('quedan las 30 últimas y no ocupan de más', () => {
  const muchas = Array.from({ length: 33 }, (_, i) => ({ id: `c${i}`, ultimo: i, letras: 10 }));
  assert.deepEqual(charlasDeMas(muchas).sort(), ['c0', 'c1', 'c2']);
  assert.deepEqual(charlasDeMas(muchas.slice(0, MAX_CHARLAS)), []);
  const pesadas = [3, 2, 1].map((n) => ({ id: `p${n}`, ultimo: n, letras: MAX_LETRAS_CHARLAS * 0.6 }));
  assert.deepEqual(charlasDeMas(pesadas), ['p2', 'p1']);
  assert.deepEqual(charlasDeMas([{ id: 'unica', ultimo: 1, letras: MAX_LETRAS_CHARLAS * 2 }]), []);
  assert.deepEqual(ordenarCharlas([{ ultimo: 1 }, { ultimo: 3 }, { ultimo: 2 }]).map((c) => c.ultimo), [3, 2, 1]);
});

test('las fechas se dicen por día del calendario', () => {
  const ahora = hora(26, 0, 5);
  assert.equal(cuandoCharla(hora(26, 0, 1), ahora), 'Hoy, 0:01');
  assert.equal(cuandoCharla(hora(25, 23, 59), ahora), 'Ayer, 23:59');
  assert.equal(cuandoCharla(hora(23, 9), ahora), 'Miércoles 23 de diciembre');
  assert.equal(diaCharla(hora(31), new Date(2027, 0, 1, 9).getTime()), 'Ayer');
  assert.equal(diaCharla(hora(23), new Date(2027, 0, 2).getTime()), 'Miércoles 23 de diciembre de 2026');
});

test('dentro de una conversación de otro día se ve la fecha, y una vez por día', () => {
  const m = [yo(1, 'a', hora(23)), bot(2, 'b', hora(23)), bot(3, 'sin hora'), yo(4, 'c', hora(26)), bot(5, 'd', hora(26))];
  assert.deepEqual([...fechasDeCharla(m, hora(26, 12))], [[1, 'Miércoles 23 de diciembre'], [4, 'Hoy']]);
  assert.equal(fechasDeCharla(m.slice(3), hora(26, 12)).size, 0, 'todo de hoy: sin fechas');
  assert.equal(fechasDeCharla([], hora(26)).size, 0);
});
