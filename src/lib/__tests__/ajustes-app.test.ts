import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ajustesApp, funcionesOrdenadas, fijarAjustesApp, funcionActiva, hayAjustesPropios, textoApp, validarRed, validarTextoApp, valorGuardable } from '../ajustes-app.ts';
import { fijarTextos } from '../textos-app.ts';

test('sin nada guardado todo queda como en la app', () => {
  fijarAjustesApp(null);
  assert.equal(funcionActiva('asistente'), true);
  assert.equal(textoApp('ceq.servicios'), 'Servicios');
  assert.equal(hayAjustesPropios(), false);
});

test('se apagan funciones y se cambian textos; lo desconocido se ignora', () => {
  fijarAjustesApp({ apagadas: ['asistente', 'reglamento', 7, 'asistente'], textos: { 'ceq.servicios': '  Trámites y más ', 'otro.id': 'x', 'ceq.titulo': 'a'.repeat(99) }, redes: [], orden: [] });
  assert.equal(funcionActiva('asistente'), false);
  assert.equal(funcionActiva('calendario'), true);
  assert.deepEqual(ajustesApp().apagadas, ['asistente']);
  assert.equal(textoApp('ceq.servicios'), 'Trámites y más');
  assert.equal(textoApp('ceq.titulo'), 'Más');
});

test('el carnet va solo grande en Más, sin accesos repetidos; Tutorías ocupa ese lugar en Inicio y en Más, si está prendida', () => {
  const leer = (nombre: string) => readFileSync(new URL(`../../app/(tabs)/${nombre}.tsx`, import.meta.url), 'utf8');
  const pantalla = leer('ceq');
  for (const p of [pantalla, leer('index')]) assert.doesNotMatch(p, /<Acceso [^>]*texto="Carnet"/);
  assert.match(pantalla, /<Carnet socio=/);
  for (const p of [pantalla, leer('index')]) {
    assert.equal(p.match(/'\/tutorias'/g)?.length, 1);
    assert.match(p, /funcionActiva\('tutorias'\) && <Acceso [^>]*texto="Tutorías"/);
  }
  fijarAjustesApp({ apagadas: ['tutorias'] });
  assert.equal(funcionActiva('tutorias'), false);
  fijarAjustesApp(null);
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
  assert.equal(valorGuardable({ apagadas: [], textos: {}, redes: [], orden: [] }), null);
  assert.ok(valorGuardable({ apagadas: ['asistente'], textos: {}, redes: [], orden: [] }));
});

test('tope de redes, etiqueta larga, caracteres invisibles e ida y vuelta', () => {
  const muchas = Array.from({ length: 12 }, (_, i) => ({ etiqueta: `R${i}`, enlace: 'https://a.py/x' }));
  fijarAjustesApp({ redes: muchas });
  assert.equal(ajustesApp().redes.length, 8);
  assert.ok('error' in validarRed({ etiqueta: 'x'.repeat(41), enlace: 'https://a.py' }));
  assert.ok('error' in validarTextoApp('ceq.titulo', '\u200B\u200B'));
  const g = valorGuardable({ apagadas: ['calendario'], textos: { 'ceq.titulo': 'Mi CEQ' }, redes: [{ etiqueta: 'Web', enlace: 'https://a.py' }], orden: [] });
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

test('orden de las filas: lo elegido primero, lo que falta al final, sin repetidos ni ids raros', () => {
  fijarAjustesApp({ orden: ['calendario', 'x', 'calendario', 'asistente'] });
  assert.deepEqual(ajustesApp().orden, ['calendario', 'asistente']);
  assert.deepEqual(funcionesOrdenadas().slice(0, 3), ['calendario', 'asistente', 'finales_fechas']);
  assert.equal(funcionesOrdenadas().length, 7);
  const g = valorGuardable({ apagadas: [], textos: {}, redes: [], orden: ['asistente', 'finales_fechas', 'homologaciones', 'tutorias', 'calendario', 'tramites', 'sugerencias'] });
  assert.equal(g, null); // el orden original no se guarda
  fijarAjustesApp(null);
});

test('moverFuncion: bordes, no ordenables intercalados y ida y vuelta', async () => {
  const { moverFuncion } = await import('../ajustes-app.ts');
  assert.equal(moverFuncion([], 'asistente', -1), null);
  assert.equal(moverFuncion([], 'calendario', 1), null);
  assert.equal(moverFuncion([], 'tramites', 1), null);
  // Tutorías es un acceso de arriba: se puede ocultar, pero no tiene orden, y las filas de al lado la saltean.
  assert.equal(moverFuncion([], 'tutorias', -1), null);
  assert.deepEqual(moverFuncion([], 'calendario', -1)!.filter((x) => x !== 'tutorias').slice(0, 4), ['asistente', 'finales_fechas', 'calendario', 'homologaciones']);
  // Un orden guardado con Tutorías en el medio sigue sirviendo.
  assert.deepEqual(moverFuncion(['tutorias', 'calendario', 'asistente'], 'asistente', -1)!.slice(0, 3), ['tutorias', 'asistente', 'calendario']);
  const o = moverFuncion([], 'asistente', 1)!;
  assert.deepEqual(o.slice(0, 2), ['finales_fechas', 'asistente']);
  const mezclado = moverFuncion(['calendario', 'tramites', 'asistente', 'finales_fechas', 'homologaciones', 'sugerencias'], 'asistente', -1)!;
  assert.deepEqual(mezclado, ['asistente', 'tramites', 'calendario', 'finales_fechas', 'homologaciones', 'sugerencias', 'tutorias']);
  const vuelta = moverFuncion(o, 'asistente', -1)!;
  assert.equal(valorGuardable({ apagadas: [], textos: {}, redes: [], orden: vuelta }), null);
});

test('orden: ida y vuelta, datos viejos y valores que no son lista', () => {
  fijarAjustesApp({ apagadas: ['tramites'] });
  assert.deepEqual(ajustesApp().orden, []);
  fijarAjustesApp({ orden: 'calendario' });
  assert.deepEqual(ajustesApp().orden, []);
  const g = valorGuardable({ apagadas: [], textos: {}, redes: [], orden: ['calendario', 'asistente'] });
  fijarAjustesApp(g);
  assert.deepEqual(ajustesApp().orden, ['calendario', 'asistente']);
  fijarAjustesApp(null);
});
