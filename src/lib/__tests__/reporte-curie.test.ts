/// <reference types="node" />
import { test } from 'node:test';
import { textoHistorial } from './historial-de-antes.ts';
import assert from 'node:assert/strict';
import { avisoDeEnvio, CATEGORIA_REPORTE, MAX_COMENTARIO_REPORTE, MAX_REPORTE, MOTIVOS_REPORTE, paraReportar, partesReporte, sePuedeReportar, textoReporte } from '../reporte-curie.ts';
import { leerHistorial, type MensajeGuardado } from '../historial-curie.ts';

const largo = (t: string) => Array.from(t).length;

test('el reporte lleva motivo, comentario, pregunta y respuesta, en ese orden', () => {
  assert.equal(
    textoReporte({ motivo: 'Información incorrecta', comentario: ' El artículo es otro ', pregunta: '¿Puedo faltar?', respuesta: 'Podés faltar a todo [1].' }),
    'Motivo: Información incorrecta\nComentario: El artículo es otro\nPregunta: ¿Puedo faltar?\nRespuesta de Curie: Podés faltar a todo [1].',
  );
});

test('sin comentario ni pregunta no quedan renglones vacíos', () => {
  assert.equal(textoReporte({ motivo: 'Otro problema', comentario: '  ', pregunta: null, respuesta: 'Hola' }), 'Motivo: Otro problema\nRespuesta de Curie: Hola');
});

test('nunca pasa del tope de la base, aunque todo sea largo y con emojis', () => {
  const d = { motivo: MOTIVOS_REPORTE[0], comentario: '😀'.repeat(900), pregunta: 'ñ'.repeat(900), respuesta: '😀'.repeat(6000) };
  const t = textoReporte(d);
  assert.equal(largo(t), MAX_REPORTE);
  assert.ok(t.endsWith('…'));
  assert.ok(t.isWellFormed(), 'ningún emoji partido');
  const partes = Object.fromEntries(partesReporte(d).map((p) => [p.clave, p.texto]));
  assert.equal(largo(partes.comentario), MAX_COMENTARIO_REPORTE);
  assert.equal(largo(partes.pregunta), 500);
});

test('una respuesta de largo normal (170 palabras) entra completa con la pregunta y el comentario más largos', () => {
  const respuesta = 'x'.repeat(1100);
  const partes = partesReporte({ motivo: MOTIVOS_REPORTE[0], comentario: 'c'.repeat(300), pregunta: 'p'.repeat(500), respuesta });
  assert.equal(partes.at(-1)?.texto, respuesta);
});

test('la categoría entra en la base (hasta 60 letras) y no usa punto centrado', () => {
  assert.ok(CATEGORIA_REPORTE.length <= 60);
  for (const t of [CATEGORIA_REPORTE, ...MOTIVOS_REPORTE]) assert.ok(!/[·•]/.test(t));
});

test('solo se reporta lo que redactó la IA', () => {
  assert.equal(sePuedeReportar({ de: 'bot', texto: 'x', automatica: true }), true);
  assert.equal(sePuedeReportar({ de: 'bot', texto: 'Hoy tenés 2 clases' }), false);
  assert.equal(sePuedeReportar({ de: 'bot', texto: 'Sin conexión', aviso: true }), false);
  assert.equal(sePuedeReportar({ de: 'yo', texto: 'hola' }), false);
});

test('se toma la pregunta de esa respuesta, no la última del chat', () => {
  const chat = [
    { id: 1, de: 'yo' as const, texto: 'primera' }, { id: 2, de: 'bot' as const, texto: 'r1', automatica: true },
    { id: 3, de: 'yo' as const, texto: 'segunda' }, { id: 4, de: 'bot' as const, texto: 'r2', automatica: true },
  ];
  assert.deepEqual(paraReportar(chat, 2), { id: 2, pregunta: 'primera', respuesta: 'r1' });
  assert.deepEqual(paraReportar(chat, 4), { id: 4, pregunta: 'segunda', respuesta: 'r2' });
  assert.deepEqual(paraReportar(chat.slice(1), 2), { id: 2, pregunta: null, respuesta: 'r1' }, 'la pregunta quedó fuera del historial guardado');
  assert.equal(paraReportar(chat, 1), null);
  assert.equal(paraReportar(chat, 99), null);
});

test('si la respuesta usó las notas de la persona, su texto no se manda', () => {
  const chat = [{ id: 1, de: 'yo' as const, texto: '¿Cómo voy?' }, { id: 2, de: 'bot' as const, texto: 'Tenés 4 en Física I', automatica: true, conDatos: true }];
  const r = paraReportar(chat, 2);
  assert.deepEqual(r, { id: 2, pregunta: '¿Cómo voy?', respuesta: null });
  assert.ok(!textoReporte({ motivo: 'Otro problema', pregunta: r!.pregunta, respuesta: r!.respuesta }).includes('Física'));
  // Chats guardados antes de la marca `conDatos`: se reconocen por la fuente.
  const viejo = [{ id: 2, de: 'bot' as const, texto: 'Tenés 4', automatica: true, fuentes: [{ titulo: 'Tus datos en la app' }] }];
  assert.equal(paraReportar(viejo, 2)?.respuesta, null);
});

test('la marca de reportada se conserva en el historial del celular', () => {
  const m: MensajeGuardado[] = [{ id: 2, de: 'bot', texto: 'r', automatica: true, reportada: true }];
  assert.deepEqual(leerHistorial(textoHistorial(m)), m);
  assert.equal((leerHistorial('[{"id":2,"de":"bot","texto":"r","reportada":"si"}]')[0] as { reportada?: boolean }).reportada, undefined);
});

test('el aviso fijo dice qué más se envía y quién lo lee', () => {
  const aviso = (pregunta: string | null, respuesta: string | null) => avisoDeEnvio(partesReporte({ motivo: 'Otro problema', pregunta, respuesta }));
  const lector = 'Lo lee el CEQ, que puede ver quién lo mandó.';
  assert.equal(aviso('p', 'r'), `También se envían tu pregunta y la respuesta. ${lector}`);
  assert.equal(aviso('p', null), `También se envía tu pregunta. ${lector}`);
  assert.equal(aviso(null, 'r'), `También se envía la respuesta. ${lector}`);
  assert.equal(aviso(null, null), lector);
});
