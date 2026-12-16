import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESCALA_MAXIMA, medirWidget } from '../widget-medidas.ts';

test('un 2x2 de celular queda con el diseño base', () => {
  const m = medirWidget(180, 186);
  assert.equal(m.escala, 1);
  assert.equal(m.escalaLetra, 1);
  assert.equal(m.modo, 'chico');
});

test('un 4x2 de celular sigue con la lista (no pasa a dos columnas)', () => {
  const m = medirWidget(370, 186, { conExamen: true });
  assert.equal(m.escala, 1);
  assert.equal(m.modo, 'normal');
  assert.ok(m.filas >= 1);
});

test('un 2x2 de tablet se agranda en vez de quedar con letra chica', () => {
  const m = medirWidget(380, 380, { conExamen: true });
  assert.ok(m.escala >= 1.5, `escala ${m.escala}`);
  // Además del agrandado sobra lugar para la lista con varias clases.
  assert.equal(m.modo, 'normal');
  assert.ok(m.filas >= 2, `filas ${m.filas}`);
});

test('un 4x2 de tablet usa dos columnas', () => {
  const m = medirWidget(780, 360, { conExamen: true });
  assert.equal(m.modo, 'ancho');
  // El examen va al costado, así que la lista tiene lugar para más de una clase.
  assert.ok(m.filas >= 2, `filas ${m.filas}`);
});

test('un widget grande de tablet muestra más clases', () => {
  const m = medirWidget(780, 560, { conExamen: true });
  assert.equal(m.modo, 'normal');
  assert.ok(m.filas >= 3, `filas ${m.filas}`);
});

test('la escala tiene tope y nunca achica', () => {
  assert.equal(medirWidget(1600, 1400).escala, ESCALA_MAXIMA);
  assert.equal(medirWidget(110, 110).escala, 1);
});

test('la letra grande del sistema se respeta con tope y deja menos filas', () => {
  const normal = medirWidget(370, 190 * 2, { conExamen: true });
  const grande = medirWidget(370, 190 * 2, { conExamen: true, tamañoLetra: 1.6 });
  assert.equal(grande.escalaLetra, Math.round(grande.escala * 1.2 * 100) / 100);
  assert.ok(grande.filas <= normal.filas);
  assert.equal(medirWidget(180, 186, { tamañoLetra: 0.85 }).escalaLetra, 1);
});

test('si Android manda un tamaño roto se usa el base', () => {
  const m = medirWidget(0, Number.NaN);
  assert.equal(m.escala, 1);
  assert.ok(m.filas >= 1);
});
