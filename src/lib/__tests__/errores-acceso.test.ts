/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORREO_SIN_CONFIRMAR, traducirErrorAcceso } from '../errores-acceso.ts';
import { SIN_CONEXION } from '../errores.ts';

test('los de Supabase, en castellano', () => {
  assert.equal(traducirErrorAcceso('Invalid login credentials'), 'Correo o contraseña incorrectos.');
  assert.equal(traducirErrorAcceso('Email not confirmed'), CORREO_SIN_CONFIRMAR);
  assert.equal(traducirErrorAcceso('Password should be at least 6 characters.'), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(traducirErrorAcceso('email rate limit exceeded'), 'Hiciste muchos intentos seguidos. Esperá un minuto y probá de nuevo.');
  assert.equal(traducirErrorAcceso('For security purposes, you can only request this after 42 seconds.'), 'Hiciste muchos intentos seguidos. Esperá un minuto y probá de nuevo.');
});

test('sin internet ya no sale en inglés', () => {
  assert.equal(traducirErrorAcceso('TypeError: Network request failed'), SIN_CONEXION);
  assert.equal(traducirErrorAcceso('Failed to fetch'), SIN_CONEXION);
});

test('otro error que menciona la contraseña no se confunde con el largo', () => {
  assert.notEqual(traducirErrorAcceso('New password should be different from the old password.'), 'Correo o contraseña incorrectos.');
});
