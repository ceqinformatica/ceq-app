/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORREO_SIN_CONFIRMAR, traducirErrorAcceso, traducirErrorEnlace } from '../errores-acceso.ts';
import { SIN_CONEXION } from '../errores.ts';

test('los de Supabase, en castellano', () => {
  assert.equal(traducirErrorAcceso('Invalid login credentials'), 'Correo o contraseña incorrectos.');
  assert.equal(traducirErrorAcceso('Email not confirmed'), CORREO_SIN_CONFIRMAR);
  assert.equal(traducirErrorAcceso('Password should be at least 6 characters.'), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(traducirErrorAcceso('Password should be at least 8 characters.'), 'La contraseña debe tener al menos 8 caracteres.');
  assert.equal(traducirErrorAcceso('Password should contain at least one character of each: abc, 123'), 'La contraseña es muy débil. Probá con una más larga que combine letras y números.');
  assert.equal(traducirErrorAcceso('email rate limit exceeded'), 'Hiciste muchos intentos seguidos. Esperá un rato y probá de nuevo.');
  assert.equal(traducirErrorAcceso('For security purposes, you can only request this after 42 seconds.'), 'Por seguridad, esperá 42 segundos y probá de nuevo.');
  assert.match(traducirErrorAcceso('Error sending confirmation email'), /^No pudimos mandar el correo/);
});

test('sin internet ya no sale en inglés', () => {
  assert.equal(traducirErrorAcceso('TypeError: Network request failed'), SIN_CONEXION);
  assert.equal(traducirErrorAcceso('Failed to fetch'), SIN_CONEXION);
});

test('otro error que menciona la contraseña no se confunde con el largo', () => {
  assert.equal(traducirErrorAcceso('New password should be different from the old password.'), 'La contraseña nueva tiene que ser distinta de la anterior.');
});

test('nada sale en inglés: lo desconocido es un mensaje genérico', () => {
  for (const msg of ['Error sending magic link email', 'Signups not allowed for this instance', 'Database error saving new user', 'Something unexpected happened', 'Unable to validate email address: invalid format']) {
    const t = traducirErrorAcceso(msg);
    assert.doesNotMatch(t, /\b(error|the|for|this|email|not|allowed|unexpected)\b/i, `${msg} -> ${t}`);
  }
});

test('N-C4: errores de un enlace del correo, en castellano', () => {
  assert.match(traducirErrorEnlace('Email link is invalid or has expired'), /venció o ya se usó/);
  assert.match(traducirErrorEnlace('access_denied'), /venció o ya se usó/);
  assert.match(traducirErrorEnlace('invalid flow state, no valid flow state found'), /otro dispositivo/);
  assert.match(traducirErrorEnlace('Failed to fetch'), /conexión/);
  assert.equal(traducirErrorEnlace('Algo raro que no se conoce'), 'No se pudo completar. Probá de nuevo.');
});
