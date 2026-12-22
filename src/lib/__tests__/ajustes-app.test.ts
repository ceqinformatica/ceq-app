import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajustesApp, fijarAjustesApp, funcionActiva, hayAjustesPropios, textoApp, validarRed, validarTextoApp, valorGuardable } from '../ajustes-app.ts';
import { fijarTextos } from '../textos-app.ts';

test('sin nada guardado todo queda como en la app', () => {
  fijarAjustesApp(null);
  assert.equal(funcionActiva('asistente'), true);
  assert.equal(textoApp('ceq.servicios'), 'Servicios');
  assert.equal(hayAjustesPropios(), false);
});

test('se apagan funciones y se cambian textos; lo desconocido se ignora', () => {
  fijarAjustesApp({ apagadas: ['asistente', 'reglamento', 7, 'asistente'], textos: { 'ceq.servicios': '  Trámites y más ', 'otro.id': 'x', 'ceq.titulo': 'a'.repeat(99) }, redes: [] });
  assert.equal(funcionActiva('asistente'), false);
  assert.equal(funcionActiva('calendario'), true);
  assert.deepEqual(ajustesApp().apagadas, ['asistente']);
  assert.equal(textoApp('ceq.servicios'), 'Trámites y más');
  assert.equal(textoApp('ceq.titulo'), 'Centro de estudiantes');
});

test('solo redes con https válido', () => {
  fijarAjustesApp({ redes: [{ etiqueta: 'Instagram', enlace: 'https://www.instagram.com/ceq' }, { etiqueta: 'Mal', enlace: 'javascript:alert(1)' }, null, { etiqueta: '', enlace: 'https://a.py' }] });
  assert.equal(ajustesApp().redes.length, 1);
  assert.ok('error' in validarRed({ etiqueta: 'X', enlace: 'http://x.py' }));
  assert.ok('red' in validarRed({ etiqueta: ' X ', enlace: 'https://x.py' }));
});

test('datos rotos no rompen y fijarTextos aplica la clave ajustes', () => {
  for (const v of [[], 'x', 5, { apagadas: 'asistente', textos: [], redes: 3 }]) {
    fijarAjustesApp(v);
    assert.equal(funcionActiva('asistente'), true);
  }
  fijarTextos([{ clave: 'ajustes', valor: { apagadas: ['tramites'] } }]);
  assert.equal(funcionActiva('tramites'), false);
  fijarTextos([]);
  assert.equal(funcionActiva('tramites'), true);
});

test('validaciones y valor guardable', () => {
  assert.ok('error' in validarTextoApp('ceq.titulo', '  '));
  assert.ok('error' in validarTextoApp('ceq.titulo', 'x'.repeat(41)));
  assert.deepEqual(validarTextoApp('ceq.titulo', ' Hola '), { texto: 'Hola' });
  assert.equal(valorGuardable({ apagadas: [], textos: {}, redes: [] }), null);
  assert.ok(valorGuardable({ apagadas: ['asistente'], textos: {}, redes: [] }));
});

test('tope de redes, etiqueta larga, caracteres invisibles e ida y vuelta', () => {
  const muchas = Array.from({ length: 12 }, (_, i) => ({ etiqueta: `R${i}`, enlace: 'https://a.py/x' }));
  fijarAjustesApp({ redes: muchas });
  assert.equal(ajustesApp().redes.length, 8);
  assert.ok('error' in validarRed({ etiqueta: 'x'.repeat(41), enlace: 'https://a.py' }));
  assert.ok('error' in validarTextoApp('ceq.titulo', '\u200B\u200B'));
  const g = valorGuardable({ apagadas: ['calendario'], textos: { 'ceq.titulo': 'Mi CEQ' }, redes: [{ etiqueta: 'Web', enlace: 'https://a.py' }] });
  fijarAjustesApp(g);
  assert.equal(funcionActiva('calendario'), false);
  assert.equal(textoApp('ceq.titulo'), 'Mi CEQ');
  assert.equal(ajustesApp().redes.length, 1);
  fijarAjustesApp(null);
});

test('enlaces que engañan se rechazan', () => {
  for (const u of ['https://www.instagram.com@evil.com/x', 'https://a.', 'https://a.py\\x']) assert.equal(validarRed({ etiqueta: 'X', enlace: u }).hasOwnProperty('error'), true, u);
});

test('nombre de red invisible se rechaza y enlaces con @ en la ruta valen', () => {
  assert.ok('error' in validarRed({ etiqueta: '\u200B\u200B', enlace: 'https://a.py' }));
  assert.ok('red' in validarRed({ etiqueta: 'TikTok', enlace: 'https://www.tiktok.com/@ceq' }));
  assert.deepEqual(validarTextoApp('ceq.titulo', 'Hola\nmundo'), { texto: 'Hola mundo' });
});
