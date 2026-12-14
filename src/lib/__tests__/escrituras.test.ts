/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esEscritura, marcarEscritura, ultimaEscritura } from '../escrituras.ts';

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
