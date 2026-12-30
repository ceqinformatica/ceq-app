import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CURVA_PANTALLA, DURACION_PANTALLA, lugarDePestana, posicionAlArrastrar } from '../transiciones.ts';

/** Igual que Animated: lineal por tramos y sigue de largo en las puntas. */
function interpolar({ inputRange: e, outputRange: s }: { inputRange: number[]; outputRange: number[] }, x: number) {
  let k = 0;
  while (k < e.length - 2 && x > e[k + 1]) k++;
  return s[k] + ((x - e[k]) / (e[k + 1] - e[k])) * (s[k + 1] - s[k]);
}
const lugares = (desde: number, hasta: number, x: number) => [0, 1, 2, 3, 4].map((i) => Math.round(interpolar(lugarDePestana(i, desde, hasta, 400), x)) + 0);

test('pestañas vecinas: una al lado de la otra', () => {
  assert.deepEqual(lugares(1, 2, 1), [-400, 0, 400, 800, 1200]);
  assert.deepEqual(lugares(1, 2, 1.5), [-600, -200, 200, 600, 1000]);
  assert.deepEqual(lugares(2, 2, 2), [-800, -400, 0, 400, 800]);
});

test('salto largo: solo se ven la que se va y la que llega, juntas', () => {
  const visibles = (x: number, desde: number, hasta: number) => lugares(desde, hasta, x).flatMap((v, i) => (Math.abs(v) < 400 ? [[i, v]] : []));
  assert.deepEqual(visibles(0, 0, 4), [[0, 0]]);
  assert.deepEqual(visibles(2, 0, 4), [[0, -200], [4, 200]]);
  assert.deepEqual(visibles(4, 0, 4), [[4, 0]]);
  // Al volver es el mismo camino al revés.
  assert.deepEqual(visibles(2, 4, 0), visibles(2, 0, 4));
  assert.deepEqual(visibles(2, 1, 3), [[1, -200], [3, 200]]);
});

test('al llegar de un salto largo, la pestaña queda en el mismo lugar con las reglas de siempre', () => {
  for (const [d, h] of [[0, 4], [4, 0], [1, 4], [3, 0], [0, 2]]) {
    assert.equal(lugares(d, h, h)[h], 0);
    assert.equal(lugares(h, h, h)[h], 0);
  }
});

test('arrastrar: sigue al dedo, no pasa de la vecina y cede en las puntas', () => {
  assert.equal(posicionAlArrastrar(2, 2, -200, 400, 5), 2.5);
  assert.equal(posicionAlArrastrar(2, 2, 200, 400, 5), 1.5);
  assert.equal(posicionAlArrastrar(2, 2, -900, 400, 5), 3);
  assert.equal(posicionAlArrastrar(0, 0, 80, 400, 5), -0.05);
  assert.equal(posicionAlArrastrar(0, 0, 4000, 400, 5), -0.12);
  assert.equal(posicionAlArrastrar(4, 4, -80, 400, 5), 4.05);
  assert.equal(posicionAlArrastrar(1, 1, 50, 0, 5), 1);
});

test('la animación nativa entre pantallas usa la misma duración y la misma curva, ida y vuelta', () => {
  const plugin = readFileSync('plugins/transiciones.js', 'utf8');
  assert.match(plugin, new RegExp(`const DURACION = ${DURACION_PANTALLA};`));
  assert.ok(plugin.includes(`const CURVA = [${CURVA_PANTALLA.join(', ')}];`));
  for (const n of ['foreground_open', 'background_open', 'foreground_close', 'background_close']) assert.ok(plugin.includes(`rns_ios_from_right_${n}.xml`), n);
  assert.ok(JSON.parse(readFileSync('app.json', 'utf8')).expo.plugins.includes('./plugins/transiciones'));
});

test('el interruptor de Modo oscuro muestra lo elegido desde el toque, no el tema que todavía se ve', () => {
  const tema = readFileSync('src/context/TemaProvider.tsx', 'utf8');
  assert.match(tema, /const cambiarPreferencia = useCallback\(\(p: PreferenciaTema\) => \{\s*setTocado\(p\);/);
  assert.match(tema, /aplicar: \(p\) => \{\s*setTocado\(null\);\s*setPreferencia\(p\);/);
  const perfil = readFileSync('src/app/perfil.tsx', 'utf8');
  assert.match(perfil, /const oscuro = useInterruptorOscuro\(\);/);
  assert.match(perfil, /<Interruptor valor=\{oscuro\} onCambio=\{\(v\) => cambiarTema\(v \? 'oscuro' : 'claro'\)\}/);
});
