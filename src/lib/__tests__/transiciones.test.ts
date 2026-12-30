import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { posicionAlArrastrar } from '../transiciones.ts';

test('arrastrar: sigue al dedo, no pasa de la vecina y cede en las puntas', () => {
  assert.equal(posicionAlArrastrar(2, 2, -200, 400, 5), 2.5);
  assert.equal(posicionAlArrastrar(2, 2, 200, 400, 5), 1.5);
  assert.equal(posicionAlArrastrar(2, 2, -900, 400, 5), 3);
  assert.equal(posicionAlArrastrar(0, 0, 80, 400, 5), -0.05);
  assert.equal(posicionAlArrastrar(0, 0, 4000, 400, 5), -0.12);
  assert.equal(posicionAlArrastrar(4, 4, -80, 400, 5), 4.05);
  assert.equal(posicionAlArrastrar(1, 1, 50, 0, 5), 1);
});

test('el interruptor de Modo oscuro muestra lo elegido desde el toque, no el tema que todavía se ve', () => {
  const tema = readFileSync('src/context/TemaProvider.tsx', 'utf8');
  assert.match(tema, /const cambiarPreferencia = useCallback\(\(p: PreferenciaTema\) => \{\s*setTocado\(p\);/);
  assert.match(tema, /aplicar: \(p\) => \{\s*setTocado\(null\);\s*setPreferencia\(p\);/);
  const perfil = readFileSync('src/app/perfil.tsx', 'utf8');
  assert.match(perfil, /const oscuro = useInterruptorOscuro\(\);/);
  assert.match(perfil, /<Interruptor valor=\{oscuro\} onCambio=\{\(v\) => cambiarTema\(v \? 'oscuro' : 'claro'\)\}/);
});
