import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correoEnmascarado, mismoCorreo, correoValido, metodosDeCuenta, problemaClaveNueva, traducirErrorClave } from '../recuperacion.ts';

test('cuenta de Google sola: confirma con Google, no con contraseña', () => {
  const m = metodosDeCuenta({ email: 'a@gmail.com', app_metadata: { provider: 'google', providers: ['google'] } });
  assert.deepEqual(m, { google: true, microsoft: false, clave: false, correo: 'a@gmail.com' });
});

test('cuenta con correo y contraseña', () => {
  const m = metodosDeCuenta({ email: 'b@ejemplo.com', app_metadata: { provider: 'email' }, identities: [{ provider: 'email' }] });
  assert.deepEqual(m, { google: false, microsoft: false, clave: true, correo: 'b@ejemplo.com' });
});

test('cuenta con las dos formas de entrar', () => {
  const m = metodosDeCuenta({ email: 'c@ejemplo.com', app_metadata: { provider: 'email', providers: ['email', 'google'] } });
  assert.equal(m.google, true);
  assert.equal(m.clave, true);
});

test('cuenta de Microsoft: confirma con Microsoft', () => {
  const m = metodosDeCuenta({ email: 'd@outlook.com', app_metadata: { provider: 'azure', providers: ['azure'] } });
  assert.deepEqual(m, { google: false, microsoft: true, clave: false, correo: 'd@outlook.com' });
});

test('sin correo no se puede confirmar con contraseña', () => {
  assert.equal(metodosDeCuenta({ email: '', app_metadata: { provider: 'email' } }).clave, false);
  assert.deepEqual(metodosDeCuenta(null), { google: false, microsoft: false, clave: false, correo: null });
});

test('valida la contraseña nueva', () => {
  assert.match(problemaClaveNueva('abc', 'abc')!, /al menos 6/);
  assert.match(problemaClaveNueva('      ', '      ')!, /espacios/);
  assert.match(problemaClaveNueva('clave123', 'clave124')!, /no coinciden/);
  assert.equal(problemaClaveNueva('clave123', 'clave123'), null);
});

test('reconoce correos', () => {
  assert.equal(correoValido(' nombre@ejemplo.com '), true);
  assert.equal(correoValido('nombre@ejemplo'), false);
  assert.equal(correoValido('sin arroba.com'), false);
});

test('traduce los errores de Supabase', () => {
  assert.match(traducirErrorClave('PKCE code verifier not found in storage.'), /otro dispositivo/);
  assert.match(traducirErrorClave('Email link is invalid or has expired'), /venció/);
  assert.match(traducirErrorClave('New password should be different from the old password.'), /distinta/);
  assert.match(traducirErrorClave('Password should be at least 6 characters.'), /débil/);
  assert.match(traducirErrorClave('For security purposes, you can only request this after 42 seconds.'), /Esperá/);
  assert.match(traducirErrorClave('email rate limit exceeded'), /Esperá/);
  assert.match(traducirErrorClave('Auth session missing!'), /sesión se cerró/);
  assert.match(traducirErrorClave('Invalid login credentials'), /no es correcta/);
  assert.match(traducirErrorClave('TypeError: Failed to fetch'), /conexión/);
  assert.match(traducirErrorClave(null), /Probá de nuevo/);
});

test('correo enmascarado al recuperar el PIN', () => {
  assert.equal(correoEnmascarado('ana.gimenez@gmail.com'), 'an•••••••••@gmail.com');
  assert.equal(correoEnmascarado('a@b.com'), 'a•••@b.com');
  assert.equal(correoEnmascarado(null), '');
});

test('el correo escrito tiene que ser el de la cuenta (sin importar mayúsculas ni espacios)', () => {
  assert.equal(mismoCorreo(' Ana.Gimenez@Gmail.com ', 'ana.gimenez@gmail.com'), true);
  assert.equal(mismoCorreo('ana@gmail.com', 'ana.gimenez@gmail.com'), false);
  assert.equal(mismoCorreo('', ''), false);
  assert.equal(mismoCorreo('  ', null), false);
  assert.equal(mismoCorreo('ana@gmail.com', null), false);
});

test('B6: avisos junto a cada campo mientras se escribe la contraseña', async () => {
  const { avisosClaveEnVivo } = await import('../recuperacion.ts');
  assert.deepEqual(avisosClaveEnVivo('', ''), { nueva: null, repetida: null });
  assert.equal(avisosClaveEnVivo('abc', '').nueva, 'Te faltan 3 caracteres.');
  assert.equal(avisosClaveEnVivo('abcde', '').nueva, 'Te falta 1 carácter.');
  assert.equal(avisosClaveEnVivo('      ', '').nueva, 'No puede ser solo espacios.');
  assert.equal(avisosClaveEnVivo('abcdef', 'abc').repetida, null);
  assert.equal(avisosClaveEnVivo('abcdef', 'abcdeg').repetida, 'No coincide con la contraseña nueva.');
  assert.deepEqual(avisosClaveEnVivo('abcdef', 'abcdef'), { nueva: null, repetida: null });
});
