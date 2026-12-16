import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENLACE_INVITACION, estadoVisible, motivoSinReenvio, normalizarCorreo, problemaCorreo, textoParaCompartir, textoVencimiento, type InvitacionParaMostrar } from '../invitaciones-admin.ts';

const AHORA = Date.parse('2026-12-16T12:00:00Z');
const hace = (min: number) => new Date(AHORA - min * 60000).toISOString();
const base: InvitacionParaMostrar = { estado: 'pendiente', vence_en: '2026-12-23T12:00:00Z', envios: 1, ultimo_envio: hace(30), correo_estado: 'enviado' };

test('el correo se guarda sin espacios y en minúsculas', () => {
  assert.equal(normalizarCorreo('  Ana@Ejemplo.COM '), 'ana@ejemplo.com');
});

test('correos que no sirven', () => {
  assert.match(problemaCorreo('   ') ?? '', /Escribí/);
  assert.match(problemaCorreo('ana') ?? '', /no parece válido/);
  assert.match(problemaCorreo('ana@ejemplo') ?? '', /no parece válido/);
  assert.match(problemaCorreo('ana maria@ejemplo.com') ?? '', /no parece válido/);
  assert.match(problemaCorreo(`${'a'.repeat(250)}@e.com`) ?? '', /no parece válido/);
  assert.equal(problemaCorreo(' Ana@Ejemplo.com '), null);
});

test('una pendiente vencida se muestra como vencida', () => {
  assert.equal(estadoVisible(base, AHORA), 'pendiente');
  assert.equal(estadoVisible({ ...base, vence_en: hace(1) }, AHORA), 'vencida');
  assert.equal(estadoVisible({ ...base, estado: 'aceptada', vence_en: hace(1) }, AHORA), 'aceptada');
});

test('reenviar: espera de 10 minutos, hasta 5 envíos y solo pendientes', () => {
  assert.equal(motivoSinReenvio(base, AHORA), null);
  assert.equal(motivoSinReenvio({ ...base, vence_en: hace(1) }, AHORA), null, 'una vencida se puede reenviar (renueva el plazo)');
  assert.equal(motivoSinReenvio({ ...base, ultimo_envio: hace(9.5) }, AHORA), 'Podés reenviarla en 1 minuto.');
  assert.equal(motivoSinReenvio({ ...base, ultimo_envio: hace(2) }, AHORA), 'Podés reenviarla en 8 minutos.');
  assert.match(motivoSinReenvio({ ...base, envios: 5 }, AHORA) ?? '', /5 veces/);
  assert.match(motivoSinReenvio({ ...base, estado: 'revocada' }, AHORA) ?? '', /no está pendiente/);
});

test('vencimiento en hora de Paraguay', () => {
  assert.equal(textoVencimiento('2026-12-23T02:00:00Z', AHORA), 'vence el 22/12');
  assert.equal(textoVencimiento(hace(60), AHORA), 'venció el 16/12');
});

test('texto para compartir la invitación a mano', () => {
  const t = textoParaCompartir('  Ana@Ejemplo.com ');
  assert.ok(t.includes('ana@ejemplo.com'));
  assert.ok(t.endsWith(ENLACE_INVITACION));
  assert.equal(ENLACE_INVITACION, 'https://ceqinformatica.github.io/abrir.html?ruta=invitacion-admin');
  assert.ok(!/[·•]/.test(t), 'sin punto centrado ni viñeta');
});
