import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALTO_CAPSULA, ANCHO_MAXIMO_CAPSULA, MARGEN_CAPSULA, medidasCapsula, RELLENO_CAPSULA } from '../barra-flotante.ts';

test('celular: la cápsula flota con margen a los costados y reparte el ancho entre las 5 pestañas', () => {
  const c = medidasCapsula(390, 24, 5);
  assert.equal(c.x, MARGEN_CAPSULA);
  assert.equal(c.ancho, 390 - MARGEN_CAPSULA * 2);
  assert.ok(Math.abs(c.anchoPestana * 5 + RELLENO_CAPSULA * 2 - c.ancho) < 1e-9);
  assert.equal(c.alto, ALTO_CAPSULA);
});

test('queda por encima de la barra de gestos o de botones, y nunca pegada al borde', () => {
  assert.ok(medidasCapsula(390, 48, 5).separacion > 48); // tres botones
  assert.ok(medidasCapsula(390, 24, 5).separacion > 24); // barra de gestos
  assert.equal(medidasCapsula(390, 0, 5).separacion, MARGEN_CAPSULA); // sin margen del sistema
});

test('el hueco de las pantallas cubre la cápsula y su separación, con aire', () => {
  for (const inferior of [0, 16, 24, 48]) {
    const c = medidasCapsula(390, inferior, 5);
    assert.ok(c.hueco > c.alto + c.separacion);
  }
});

test('tablet en vertical: la cápsula no pasa del ancho máximo y queda centrada', () => {
  const c = medidasCapsula(800, 24, 5);
  assert.equal(c.ancho, ANCHO_MAXIMO_CAPSULA);
  assert.equal(c.x + c.ancho / 2, 400);
});

test('respeta los recortes de los costados', () => {
  const c = medidasCapsula(390, 0, 5, 30, 10);
  assert.ok(c.x >= 30 + MARGEN_CAPSULA - 1e-9);
  assert.ok(c.x + c.ancho <= 390 - 10 - MARGEN_CAPSULA + 1e-9);
});
