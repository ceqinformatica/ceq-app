/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anioIngresoValido, armarLista, carreraParaAbrir, conNombres, problemaDatosPersonales, puedeAgregar, rutaSigueLaCarrera, separarNombre, TOPE_CARRERAS, unirNombre, yaCargada } from '../mis-carreras.ts';

const fila = (id: string, carrera: string, plan: string, anio: number | null = null) => ({ id, carrera_id: carrera, plan_id: plan, anio_ingreso: anio });

test('La carrera activa va primera y las otras siguen en orden', () => {
  const l = armarLista({ carrera_id: 'b', plan_id: 'b1', anio_ingreso: 2022 }, [fila('1', 'a', 'a1', 2020), fila('2', 'b', 'b1', 2022)]);
  assert.deepEqual(l.map((c) => [c.planId, c.activa]), [['b1', true], ['a1', false]]);
  assert.equal(l[0].id, '2');
});

test('La activa aparece aunque no esté en la lista (cuenta vieja o tabla sin aplicar)', () => {
  const l = armarLista({ carrera_id: 'a', plan_id: 'a1', anio_ingreso: 2020 }, null);
  assert.equal(l.length, 1);
  assert.equal(l[0].id, null);
  assert.equal(l[0].activa, true);
});

test('Sin plan en el perfil no hay ninguna activa y no se repite un plan', () => {
  const l = armarLista({ carrera_id: null, plan_id: null, anio_ingreso: null }, [fila('1', 'a', 'a1'), fila('2', 'a', 'a1')]);
  assert.equal(l.length, 1);
  assert.equal(l[0].activa, false);
});

test('Los nombres que faltan se completan', () => {
  const l = conNombres(armarLista({ carrera_id: 'a', plan_id: 'a1', anio_ingreso: null }, null), [{ id: 'a', nombre: 'Química' }], [{ id: 'a1', nombre: 'Plan 2018' }]);
  assert.equal(l[0].carreraNombre, 'Química');
  assert.equal(l[0].planNombre, 'Plan 2018');
});

test('Tope de carreras y plan repetido', () => {
  const l = armarLista({ carrera_id: 'a', plan_id: 'a1', anio_ingreso: null }, [fila('1', 'a', 'a1')]);
  assert.equal(yaCargada(l, 'a1'), true);
  assert.equal(yaCargada(l, 'x'), false);
  assert.equal(puedeAgregar(l), true);
  const llena = Array.from({ length: TOPE_CARRERAS }, (_, i) => fila(String(i), 'a', `p${i}`));
  assert.equal(puedeAgregar(armarLista(null, llena)), false);
});

test('Separar y unir el nombre', () => {
  assert.deepEqual(separarNombre('Ana Giménez'), { nombre: 'Ana', apellido: 'Giménez' });
  assert.deepEqual(separarNombre('Ana María Pérez Gómez'), { nombre: 'Ana María', apellido: 'Pérez Gómez' });
  assert.deepEqual(separarNombre('Ana'), { nombre: 'Ana', apellido: '' });
  assert.deepEqual(separarNombre(null), { nombre: '', apellido: '' });
  assert.equal(unirNombre(' Ana ', ' Giménez '), 'Ana Giménez');
});

test('Datos personales: nombre y apellido obligatorios, cédula opcional pero válida si se escribe', () => {
  assert.ok(problemaDatosPersonales({ nombre: '', apellido: 'Pérez', ci: '' }));
  assert.ok(problemaDatosPersonales({ nombre: 'Ana', apellido: ' ', ci: '' }));
  assert.equal(problemaDatosPersonales({ nombre: 'Ana', apellido: 'Pérez', ci: '' }), null);
  assert.equal(problemaDatosPersonales({ nombre: 'Ana', apellido: 'Pérez', ci: '4.555.666' }), null);
  assert.ok(problemaDatosPersonales({ nombre: 'Ana', apellido: 'Pérez', ci: '12' }));
});

test('Año de ingreso', () => {
  assert.equal(anioIngresoValido('', 2026), true);
  assert.equal(anioIngresoValido('2021', 2026), true);
  assert.equal(anioIngresoValido('1980', 2026), false);
  assert.equal(anioIngresoValido('2030', 2026), false);
});

test('Una notificación de tu otra carrera pide pasar a esa; la de la que ves, o la de una que no tenés, no', () => {
  const l = armarLista({ carrera_id: 'q', plan_id: 'q18', anio_ingreso: null }, [fila('1', 'q', 'q18'), fila('2', 'f', 'f18'), fila('3', 'f', 'f26')]);
  assert.equal(carreraParaAbrir(l, 'f')?.planId, 'f18');
  assert.equal(carreraParaAbrir(l, 'q'), null);
  assert.equal(carreraParaAbrir(l, 'otra'), null);
});

test('Con dos planes de la misma carrera, la notificación de esa carrera no pide cambiar', () => {
  const l = armarLista({ carrera_id: 'q', plan_id: 'q26', anio_ingreso: null }, [fila('1', 'q', 'q18'), fila('2', 'q', 'q26')]);
  assert.equal(carreraParaAbrir(l, 'q'), null);
});

test('Solo las pantallas que siguen a la carrera a la vista piden cambiarla', () => {
  assert.deepEqual(['/finales-fechas', '/agenda', '/avisos', '/aviso/1', '/'].map(rutaSigueLaCarrera), [true, true, false, false, false]);
});
