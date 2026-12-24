/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esRenovacionDeSesion, saleSinSesion } from '../red-sesion.ts';

const B = 'https://x.supabase.co';

test('solo la renovación de la sesión lleva límite de tiempo', () => {
  assert.equal(esRenovacionDeSesion(`${B}/auth/v1/token?grant_type=refresh_token`), true);
  assert.equal(esRenovacionDeSesion(`${B}/auth/v1/token?a=1&grant_type=refresh_token&b=2`), true);
  assert.equal(esRenovacionDeSesion(`${B}/auth/v1/token?grant_type=password`), false);
  assert.equal(esRenovacionDeSesion(`${B}/auth/v1/token?grant_type=pkce`), false);
  assert.equal(esRenovacionDeSesion(`${B}/rest/v1/avisos?grant_type=refresh_token`), false);
});

test('con una sesión abierta, un pedido de datos con la clave pública no sale', () => {
  const datos = [`${B}/rest/v1/perfiles?select=*`, `${B}/storage/v1/object/carnets/a.jpg`, `${B}/functions/v1/preguntar-reglamento`];
  for (const u of datos) {
    assert.equal(saleSinSesion(u, 'Bearer publica', 'publica', true), true, u);
    assert.equal(saleSinSesion(u, null, 'publica', true), true, u);
    assert.equal(saleSinSesion(u, 'Bearer token-de-la-cuenta', 'publica', true), false, u);
    // Sin cuenta abierta (acceso, invitados) todo sigue igual.
    assert.equal(saleSinSesion(u, 'Bearer publica', 'publica', false), false, u);
  }
});

test('entrar, renovar y salir usan la clave pública y siempre pueden salir', () => {
  for (const r of ['token?grant_type=refresh_token', 'token?grant_type=password', 'logout', 'recover']) {
    assert.equal(saleSinSesion(`${B}/auth/v1/${r}`, 'Bearer publica', 'publica', true), false, r);
  }
});
