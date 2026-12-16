/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: script de Node sin tipos
import { analizar, problemaNombreNuevo } from '../../../scripts/control-migraciones.mjs';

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

test('los scripts de datos solo escriben migraciones nuevas, nunca una vieja', () => {
  const existentes = ['20261122190000_guia_tramites.sql', '20261211050000_topes_carnet_y_agenda.sql'];
  assert.equal(problemaNombreNuevo('20270101000000_tramites_2027', existentes), null);
  assert.match(problemaNombreNuevo('20261122190000_guia_tramites', existentes) ?? '', /Ya existe/);
  assert.match(problemaNombreNuevo('20261201000000_tarde', existentes) ?? '', /posterior/);
  // NC-2: mismo timestamp que la última, con un nombre que ordena después.
  const ultima = existentes.map((f) => f.replace('.sql', '')).sort().at(-1)!;
  assert.match(problemaNombreNuevo(`${ultima.slice(0, 14)}_zzz_otra`, existentes) ?? '', /posterior/);
  assert.match(problemaNombreNuevo('tramites', existentes) ?? '', /AAAAMMDDhhmmss/);
});
