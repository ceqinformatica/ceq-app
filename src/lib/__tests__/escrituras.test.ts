/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { esEscritura, marcarEscritura, RPC_QUE_GUARDAN, RPC_SIN_CAMBIOS_VISIBLES, ultimaEscritura } from '../escrituras.ts';

const base = 'https://proyecto.supabase.co';

test('leer una tabla no es escribir', () => {
  assert.equal(esEscritura(`${base}/rest/v1/materias?select=*`, 'GET'), false);
  assert.equal(esEscritura(`${base}/rest/v1/materias?select=*`, undefined), false);
  assert.equal(esEscritura(`${base}/rest/v1/materias`, 'HEAD'), false);
});

test('insertar, cambiar o borrar en una tabla es escribir', () => {
  assert.equal(esEscritura(`${base}/rest/v1/horario`, 'POST'), true);
  assert.equal(esEscritura(`${base}/rest/v1/materias_estudiante?materia_id=eq.1`, 'PATCH'), true);
  assert.equal(esEscritura(`${base}/rest/v1/eventos?id=eq.1`, 'delete'), true);
});

test('las funciones que guardan cuentan; las que solo leen, no', () => {
  assert.equal(esEscritura(`${base}/rest/v1/rpc/guardar_final`, 'POST'), true);
  assert.equal(esEscritura(`${base}/rest/v1/rpc/guardar_parcial`, 'POST'), true);
  assert.equal(esEscritura(`${base}/rest/v1/rpc/verificar_carnet`, 'POST'), false);
  assert.equal(esEscritura(`${base}/rest/v1/rpc/registrar_dispositivo`, 'POST'), false);
  // Inicio la llama cada vez que entra un estudiante (auditor del CEQ, 16/12).
  assert.equal(esEscritura(`${base}/rest/v1/rpc/mi_invitacion_admin`, 'POST'), false);
  // Una función nueva que no está en la lista no prende el indicador.
  assert.equal(esEscritura(`${base}/rest/v1/rpc/funcion_nueva_de_lectura`, 'POST'), false);
});

test('fuera de la API de datos (sesión, archivos) no cuenta', () => {
  assert.equal(esEscritura(`${base}/auth/v1/token?grant_type=refresh_token`, 'POST'), false);
  assert.equal(esEscritura(`${base}/storage/v1/object/carnets/a.jpg`, 'POST'), false);
  assert.equal(esEscritura('no es una dirección', 'POST'), false);
});

test('la última escritura solo avanza', () => {
  marcarEscritura(1000);
  marcarEscritura(500);
  assert.equal(ultimaEscritura(), 1000);
  marcarEscritura(2000);
  assert.equal(ultimaEscritura(), 2000);
});

/** Todos los archivos .ts y .tsx de src, sin las pruebas. */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) return n === '__tests__' ? [] : archivos(ruta);
    return /\.tsx?$/.test(n) ? [ruta] : [];
  });
}

test('cada función de la base que llama la app está clasificada', () => {
  const src = join(import.meta.dirname, '..', '..');
  const llamadas = new Set(archivos(src).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\.rpc\(\s*'([a-z0-9_]+)'/g)].map((m) => m[1])));
  assert.ok(llamadas.size > 10);
  const sinClasificar = [...llamadas].filter((n) => !RPC_QUE_GUARDAN.has(n) && !RPC_SIN_CAMBIOS_VISIBLES.has(n));
  assert.deepEqual(sinClasificar, [], `Agregá estas funciones a RPC_QUE_GUARDAN o a RPC_SIN_CAMBIOS_VISIBLES en src/lib/escrituras.ts: ${sinClasificar.join(', ')}`);
  const enLasDos = [...RPC_QUE_GUARDAN].filter((n) => RPC_SIN_CAMBIOS_VISIBLES.has(n));
  assert.deepEqual(enLasDos, []);
});
