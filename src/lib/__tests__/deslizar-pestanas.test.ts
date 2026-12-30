import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { esDeslizamientoHorizontal, GESTO_PESTANAS, pestanaAlSoltar, pestanaVecina, ZONA_HORIZONTAL } from '../deslizar-pestanas.ts';

test('un roce chico o muy vertical no cuenta como deslizamiento', () => {
  assert.equal(esDeslizamientoHorizontal(8, 0), false);
  assert.equal(esDeslizamientoHorizontal(30, 30), false);
  assert.equal(esDeslizamientoHorizontal(20, 5), true);
  assert.equal(esDeslizamientoHorizontal(-30, 18), true); // diagonal suave
  assert.equal(esDeslizamientoHorizontal(-60, 10), true);
});

test('al soltar: alcanza un golpe corto y rápido, o un recorrido corto aunque sea lento', () => {
  assert.equal(pestanaAlSoltar(-40, 0, -0.05), 0);
  assert.equal(pestanaAlSoltar(-50, 0, -0.05), 1);
  assert.equal(pestanaAlSoltar(50, 0, 0), -1);
  assert.equal(pestanaAlSoltar(-22, 5, -0.6), 1); // golpe rápido y cortito
  assert.equal(pestanaAlSoltar(22, -15, 0.6), -1);
  assert.equal(pestanaAlSoltar(-40, 30, -0.5), 1); // torcido
  assert.equal(pestanaAlSoltar(-90, 0, 0.6), 0); // se arrepintió: volvió rápido para el otro lado
  assert.equal(pestanaAlSoltar(0, 0, 0), 0);
});

test('al soltar: un toque que resbaló o una lista desplazada en arco no cambian de pestaña', () => {
  assert.equal(pestanaAlSoltar(12, 0, 0.8), 0);
  assert.equal(pestanaAlSoltar(-19, 2, -1), 0);
  assert.equal(pestanaAlSoltar(75, -250, 0.4), 0);
  assert.equal(pestanaAlSoltar(-75, -250, -0.05), 0);
  assert.equal(pestanaAlSoltar(30, -90, 0.5), 0);
});

test('en Android lo decide la parte nativa, con los mismos números', () => {
  const vista = readFileSync('modules/gesto-pestanas/android/src/main/java/expo/modules/gestopestanas/GestoPestanasView.kt', 'utf8');
  assert.equal(Number(/MINIMO = ([\d.]+)f/.exec(vista)?.[1]), GESTO_PESTANAS.inicio);
  assert.equal(Number(/RAZON = ([\d.]+)f/.exec(vista)?.[1]), GESTO_PESTANAS.razon);
  assert.match(vista, /"vertical" to \(y - y0\) \/ densidad/);
  assert.equal(/ZONA = "([^"]+)"/.exec(vista)?.[1], ZONA_HORIZONTAL.nativeID);
  const conf = JSON.parse(readFileSync('modules/gesto-pestanas/expo-module.config.json', 'utf8'));
  assert.deepEqual(conf.android.modules, ['expo.modules.gestopestanas.GestoPestanasModule']);
  assert.match(readFileSync('src/components/GestoPestanas.android.tsx', 'utf8'), /requireNativeView<PropsNativa>\('GestoPestanas'\)/);
});

test('en los extremos no se pasa de largo', () => {
  assert.equal(pestanaVecina(0, -1, 5), 0);
  assert.equal(pestanaVecina(4, 1, 5), 4);
  assert.equal(pestanaVecina(2, 1, 5), 3);
});
