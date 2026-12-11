/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: script de Node sin tipos
import { analizar } from '../../../scripts/control-migraciones.mjs';

// A3 (auditoría 11/12): toda migración lleva la guarda que impide re-correrla cuando
// ya hay migraciones más nuevas (no solo las que repiten funciones: también se
// redefinen políticas y restricciones, p. ej. "ver socios" en ajustes_seguridad).
test('toda migración tiene la guarda de control', () => {
  const { archivos, protegidas } = analizar() as { archivos: string[]; protegidas: Set<string> };
  assert.deepEqual(archivos.filter((f) => !protegidas.has(f)), []);
});

test('las migraciones protegidas tienen la guarda escrita', () => {
  const { textos, protegidas } = analizar() as { textos: Map<string, string>; protegidas: Set<string> };
  const sin = [...protegidas].filter((f) => !textos.get(f)!.includes('-- control-migracion: no volver a correr'));
  assert.deepEqual(sin, [], `Corré "node scripts/control-migraciones.mjs" para proteger: ${sin.join(', ')}`);
});

test('la tabla de control anota todas las migraciones previas', () => {
  const { archivos, textos } = analizar() as { archivos: string[]; textos: Map<string, string> };
  const control = archivos.find((f) => f.includes('control_migraciones'))!;
  const sql = textos.get(control)!;
  const faltan = archivos.filter((f) => f < control && !sql.includes(`'${f.replace('.sql', '')}'`));
  assert.deepEqual(faltan, []);
});
