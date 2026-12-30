import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CURVA_PANTALLA, DURACION_PANTALLA, posicionAlArrastrar } from '../transiciones.ts';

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
