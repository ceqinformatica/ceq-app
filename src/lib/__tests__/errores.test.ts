import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esErrorDeRed, lanzar, SIN_CONEXION, textoError } from '../errores.ts';

test('los fallos de red se muestran como sin conexión', () => {
  assert.equal(textoError(new Error('TypeError: Network request failed')), SIN_CONEXION);
  assert.equal(textoError({ message: 'TypeError: Failed to fetch' }), SIN_CONEXION);
  assert.equal(esErrorDeRed(new Error('Load failed')), true);
  assert.equal(esErrorDeRed(new Error('Tu carnet está vencido.')), false);
});

test('sin internet en Android: el error de la red de Expo es un error de red', () => {
  // Texto que arma expo/fetch (FetchErrors.ts) con el error de Android (UnexpectedException).
  const sinRed = 'fetch failed: java.net.UnknownHostException: Unable to resolve host "x.supabase.co": No address associated with hostname';
  const cortada = 'fetch failed: java.net.ConnectException: Failed to connect to x.supabase.co/1.2.3.4:443';
  for (const m of [sinRed, `FetchError: ${sinRed}`, cortada, `Error: ${cortada}`]) {
    assert.equal(esErrorDeRed({ message: m }), true, m);
    assert.equal(textoError({ message: m }), SIN_CONEXION);
  }
});

test('un error de red que ya pasó por lanzar sigue siendo un error de red', () => {
  // Las cargas lanzan el texto en castellano: sin esto las pantallas no avisaban que era lo guardado ni volvían a probar.
  assert.throws(() => lanzar({ message: 'TypeError: Network request failed' }), (e) => esErrorDeRed(e));
  assert.equal(esErrorDeRed(new Error('No se pudo guardar.')), false);
});

test('los errores técnicos en inglés se traducen', () => {
  assert.match(textoError({ message: 'new row violates row-level security policy for table "eventos"' }), /permiso/);
  assert.match(textoError({ message: 'JWT expired' }), /sesión venció/);
  assert.equal(textoError({ message: 'duplicate key value violates unique constraint "x"' }), 'Eso ya estaba cargado.');
});

test('los mensajes propios en castellano quedan igual', () => {
  assert.equal(textoError(new Error('Ese código no es de un carnet del CEQ.')), 'Ese código no es de un carnet del CEQ.');
  assert.equal(textoError(null, 'Por defecto'), 'Por defecto');
  assert.equal(textoError(42), 'Algo salió mal. Probá de nuevo.');
});

test('un error técnico en inglés sin traducción no se muestra tal cual (N-B17)', () => {
  assert.equal(textoError({ message: 'JSON object requested, multiple (or no) rows returned' }, 'No pudimos cargar tu perfil.'), 'No pudimos cargar tu perfil.');
  assert.equal(textoError({ message: 'Cannot read property x of undefined' }), 'Algo salió mal. Probá de nuevo.');
  // Los mensajes propios de la base, aunque no lleven tildes, quedan igual.
  for (const m of ['Solo admin', 'Solo un admin puede cambiar roles', 'Ese horario ya no existe', 'No hay nada para deshacer en esta materia', 'Ya votaste en esta encuesta']) {
    assert.equal(textoError({ message: m }), m);
  }
});

test('lanzar no hace nada sin error y lanza el texto claro con error', () => {
  lanzar(null);
  assert.throws(() => lanzar({ message: 'TypeError: Network request failed' }), { message: SIN_CONEXION });
});

test('N-B17: respuestas HTTP y técnicas en inglés que se colaban', () => {
  assert.match(textoError({ message: 'Internal Server Error' }), /servidor tuvo un problema/);
  assert.equal(textoError({ message: 'Bad Request' }), 'No se pudo completar. Probá de nuevo.');
  assert.match(textoError({ message: 'Invalid API key' }), /no se pudo conectar con el servidor/);
  assert.match(textoError({ message: 'numeric field overflow' }), /no es válido/);
  assert.match(textoError({ message: 'value too long for type character varying(20)' }), /no es válido/);
  assert.match(textoError({ message: 'Token has expired or is invalid' }), /sesión venció/);
  assert.equal(textoError({ message: 'Request entity too large' }, 'No se pudo guardar.'), 'No se pudo guardar.');
  // Un mensaje propio en castellano sin tildes sigue igual.
  assert.equal(textoError({ message: 'Hubo un error con la foto' }), 'Hubo un error con la foto');
});
