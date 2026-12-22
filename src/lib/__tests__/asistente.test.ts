/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  leerRespuesta, limpiarPregunta, mensajeSinRespuesta, validarAjustesAsistente, validarDocumento, validarPregunta,
  MAX_PREGUNTA, MAX_TEXTO_DOCUMENTO,
} from '../asistente.ts';

test('la pregunta se limpia y se valida', () => {
  assert.equal(limpiarPregunta('  ¿Cuántas   veces\n puedo faltar? '), '¿Cuántas veces puedo faltar?');
  assert.equal(validarPregunta('hola'), 'Escribí tu pregunta con un poco más de detalle.');
  assert.equal(validarPregunta('   ab   '), 'Escribí tu pregunta con un poco más de detalle.');
  assert.equal(validarPregunta('¿Qué necesito para rendir?'), null);
  assert.match(validarPregunta('a'.repeat(MAX_PREGUNTA + 1)) ?? '', /muy larga/);
  assert.equal(validarPregunta('a'.repeat(MAX_PREGUNTA)), null);
});

test('cada motivo de no responder tiene su mensaje, y el aviso del panel manda cuando está apagado', () => {
  for (const e of ['sin_resultados', 'desactivado', 'limite_usuario', 'limite_total'] as const) {
    const m = mensajeSinRespuesta(e);
    assert.ok(m.titulo.length > 5 && m.texto.length > 10, e);
  }
  assert.equal(mensajeSinRespuesta('desactivado', 'Volvemos el lunes').texto, 'Volvemos el lunes');
  assert.notEqual(mensajeSinRespuesta('desactivado', '   ').texto, '   ');
  assert.match(mensajeSinRespuesta('sin_resultados').texto, /Secretaría Académica/);
});

test('un documento se valida antes de guardarlo', () => {
  const ok = { titulo: ' Reglamento ', categoria: 'Reglamento', fuente_url: ' https://www.qui.una.py/reglamento.pdf ', texto: 'Artículo 1. Texto del reglamento de prueba.' };
  const r = validarDocumento(ok);
  assert.ok('documento' in r);
  if ('documento' in r) {
    assert.equal(r.documento.titulo, 'Reglamento');
    assert.equal(r.documento.fuente_url, 'https://www.qui.una.py/reglamento.pdf');
  }
  assert.ok('documento' in validarDocumento({ ...ok, fuente_url: '' }));
  assert.ok('documento' in validarDocumento({ ...ok, fuente_url: '' }) && (validarDocumento({ ...ok, fuente_url: '' }) as { documento: { fuente_url: string | null } }).documento.fuente_url === null);
  assert.ok('error' in validarDocumento({ ...ok, titulo: 'ab' }));
  assert.ok('error' in validarDocumento({ ...ok, texto: 'corto' }));
  assert.ok('error' in validarDocumento({ ...ok, texto: 'x'.repeat(MAX_TEXTO_DOCUMENTO + 1) }));
  assert.ok('error' in validarDocumento({ ...ok, fuente_url: 'http://inseguro.com' }));
  assert.ok('error' in validarDocumento({ ...ok, categoria: '  ' }));
});

test('los ajustes del asistente se validan', () => {
  const ok = { activo: true, limite_usuario: '15', limite_total: '500', aviso: '  ' };
  const r = validarAjustesAsistente(ok);
  assert.ok('ajustes' in r);
  if ('ajustes' in r) assert.deepEqual(r.ajustes, { activo: true, limite_usuario: 15, limite_total: 500, aviso: null });
  assert.ok('error' in validarAjustesAsistente({ ...ok, limite_usuario: '0' }));
  assert.ok('error' in validarAjustesAsistente({ ...ok, limite_usuario: '201' }));
  assert.ok('error' in validarAjustesAsistente({ ...ok, limite_usuario: 'diez' }));
  assert.ok('error' in validarAjustesAsistente({ ...ok, limite_total: '50001' }));
  assert.ok('error' in validarAjustesAsistente({ ...ok, aviso: 'a'.repeat(501) }));
});

test('la respuesta de la función se lee con cuidado', () => {
  assert.equal(leerRespuesta(null), null);
  assert.equal(leerRespuesta({ estado: 'raro' }), null);
  assert.deepEqual(leerRespuesta({ estado: 'limite_usuario' }), { estado: 'limite_usuario', fuentes: [] });
  const r = leerRespuesta({
    estado: 'ok', modo: 'ia', respuesta: ' Podés faltar a uno [1]. ',
    fuentes: [{ n: 1, titulo: 'Régimen', url: 'https://www.qui.una.py/a.pdf', texto: 'Art. 40' }, { n: 2, titulo: 'Otro', url: 'javascript:alert(1)', texto: 'x' }, { titulo: 3 }],
  });
  assert.ok(r && r.estado === 'ok');
  if (r && r.estado === 'ok') {
    assert.equal(r.modo, 'ia');
    assert.equal(r.respuesta, 'Podés faltar a uno [1].');
    assert.equal(r.fuentes.length, 2);
    assert.equal(r.fuentes[1].url, null, 'un enlace que no es https se descarta');
  }
  // Sin texto de IA queda en extractos, aunque diga "ia".
  const e = leerRespuesta({ estado: 'ok', modo: 'ia', respuesta: '  ', fuentes: [] });
  assert.ok(e && e.estado === 'ok' && e.modo === 'extractos' && e.respuesta === null);
});
