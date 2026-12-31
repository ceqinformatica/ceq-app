/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aBase64Url, cifrar, crearClave, deBase64Url, esServicioDeNavegador, firmar, resultadoDe } from '../../../supabase/functions/notificaciones-web/cifrado.ts';

const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;
/** Un par a partir de las claves en crudo, como las escribe la norma. */
async function parDe(publica: string, privada: string): Promise<CryptoKeyPair> {
  const p = deBase64Url(publica);
  const jwk = { kty: 'EC', crv: 'P-256', x: aBase64Url(p.slice(1, 33)), y: aBase64Url(p.slice(33)) };
  return {
    publicKey: await crypto.subtle.importKey('jwk', jwk, P256, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: privada }, P256, true, ['deriveBits']),
  };
}

test('cifra igual que el ejemplo de la norma (RFC 8291, apéndice A)', async () => {
  const par = await parDe('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw');
  const destino = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
  const r = await cifrar('When I grow up, I want to be a watermelon', destino, par, deBase64Url('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(aBase64Url(r), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('dos envíos del mismo texto no se parecen', async () => {
  const destino = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
  assert.notDeepEqual(await cifrar('hola', destino), await cifrar('hola', destino));
});

test('la firma se comprueba con la parte pública, y dice para qué servicio es y hasta cuándo', async () => {
  const clave = await crearClave();
  assert.match(clave.publica, /^[A-Za-z0-9_-]{87}$/);
  assert.ok(!clave.publica.includes(JSON.parse(clave.privada).d));
  const ahora = Date.parse('2027-01-10T12:00:00Z');
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(await firmar(clave, 'https://web.push.apple.com/abc', 'https://x.dev', ahora))!;
  assert.equal(k, clave.publica);
  const [cabeza, datos, firma] = jwt.split('.');
  const publica = await crypto.subtle.importKey('raw', deBase64Url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publica, deBase64Url(firma), new TextEncoder().encode(`${cabeza}.${datos}`)));
  assert.deepEqual(JSON.parse(atob(datos.replaceAll('-', '+').replaceAll('_', '/'))), { aud: 'https://web.push.apple.com', exp: ahora / 1000 + 12 * 3600, sub: 'https://x.dev' });
});

test('solo le habla a los servicios de los navegadores', () => {
  for (const si of ['https://fcm.googleapis.com/fcm/send/a:b', 'https://web.push.apple.com/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-by3p.notify.windows.com/w/?token=a']) assert.ok(esServicioDeNavegador(si), si);
  for (const no of ['http://fcm.googleapis.com/a', 'https://fcm.googleapis.com.malo.com/a', 'https://malo.com/fcm.googleapis.com', 'https://a@fcm.googleapis.com/a', 'https://fcm.googleapis.com:8443/a', 'https://malopush.apple.com/a', 'http://localhost/a', 'nada']) assert.ok(!esServicioDeNavegador(no), no);
});

test('solo se borra un navegador que ya no existe: un problema de la firma no borra a nadie', () => {
  assert.deepEqual([201, 200, 404, 410, 429, 500, 503, 400, 401, 403, 413, 302].map(resultadoDe),
    ['enviado', 'enviado', 'no_existe', 'no_existe', 'despues', 'despues', 'despues', 'error', 'error', 'error', 'error', 'error']);
});
