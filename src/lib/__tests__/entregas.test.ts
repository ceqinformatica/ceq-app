/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAS_ENTREGADAS, entregadasVisibles, estaEntregada, separarEntregas, sePuedeDeshacer, sePuedeEntregar, sigueComoEntrega, textoEntregado } from '../entregas.ts';
import type { TipoEvento } from '../tipos-db.ts';

const AHORA = new Date(2027, 3, 8, 10, 0, 0);
const dia = (n: number, h = 12) => new Date(2027, 3, 8 + n, h).toISOString();
const ev = (id: string, tipo: TipoEvento, fecha: string, entregado_el?: string | null, usuario_id: string | null = 'yo') => ({ id, tipo, fecha, entregado_el, usuario_id });

test('se ofrece marcar solo una entrega propia y pendiente', () => {
  assert.equal(sePuedeEntregar(ev('a', 'entrega', dia(2), null)), true);
  assert.equal(sePuedeEntregar(ev('a', 'entrega', dia(2), dia(0))), false, 'ya entregada');
  assert.equal(sePuedeEntregar(ev('a', 'examen', dia(2), null)), false);
  assert.equal(sePuedeEntregar(ev('a', 'recordatorio', dia(2), null)), false);
  assert.equal(sePuedeEntregar(ev('a', 'entrega', dia(2), null, null)), false, 'una fecha del CEQ');
});

test('sin la migración (la columna no llega) no se ofrece marcar y la entrega sigue pendiente', () => {
  const e = ev('a', 'entrega', dia(2), undefined);
  assert.equal(sePuedeEntregar(e), false);
  assert.deepEqual(separarEntregas([e], AHORA), { pendientes: [e], entregadas: [] });
});

test('la entregada sale de las pendientes, que es lo que ven Inicio, el widget y Curie', () => {
  const lista = [ev('hecha', 'entrega', dia(1), dia(-1)), ev('falta', 'entrega', dia(2), null), ev('parcial', 'examen', dia(6), null)];
  const { pendientes, entregadas } = separarEntregas(lista, AHORA);
  assert.deepEqual(pendientes.map((e) => e.id), ['falta', 'parcial']);
  assert.deepEqual(entregadas.map((e) => e.id), ['hecha']);
});

test('una entrega vencida sin marcar no aparece en ninguna lista; la de hoy sigue todo el día', () => {
  const { pendientes, entregadas } = separarEntregas([ev('vencida', 'entrega', dia(-1), null), ev('hoy', 'entrega', dia(0, 7), null)], AHORA);
  assert.deepEqual(pendientes.map((e) => e.id), ['hoy']);
  assert.deepEqual(entregadas, []);
});

test('las entregadas se ven hasta 30 días después de su fecha, primero la última marcada', () => {
  const v = entregadasVisibles([ev('30', 'entrega', dia(-30), dia(-31)), ev('31', 'entrega', dia(-31), dia(-32)), ev('nueva', 'entrega', dia(3), dia(0, 9))], AHORA);
  assert.deepEqual(v.map((e) => e.id), ['nueva', '30']);
});

test('Deshacer se ofrece solo hasta el día de la entrega: después no volvería a ninguna lista', () => {
  assert.equal(sePuedeDeshacer(ev('a', 'entrega', dia(2), dia(0, 9)), AHORA), true);
  assert.equal(sePuedeDeshacer(ev('a', 'entrega', dia(0, 7), dia(-1)), AHORA), true, 'la de hoy, aunque ya pasó la hora');
  assert.equal(sePuedeDeshacer(ev('a', 'entrega', dia(-1, 23), dia(-1)), AHORA), false, 'la de ayer');
  assert.equal(sePuedeDeshacer(ev('a', 'entrega', dia(2), null), AHORA), false, 'sin marcar');
});

test('todo lo que se puede deshacer vuelve a verse como pendiente', () => {
  for (let n = -31; n <= 3; n++) {
    const e = ev(`${n}`, 'entrega', dia(n, 7), dia(-1));
    if (sePuedeDeshacer(e, AHORA)) assert.equal(separarEntregas([{ ...e, entregado_el: null }], AHORA).pendientes.length, 1, `a ${n} días`);
    else if (n >= 0) assert.fail(`a ${n} días tendría que poder deshacerse`);
  }
});

test('al editar, una entregada con la fecha pasada sigue siendo entrega; con otra fecha se puede cambiar', () => {
  const vencida = ev('a', 'entrega', dia(-1), dia(-2));
  assert.equal(sigueComoEntrega(vencida, dia(-1), AHORA), true);
  assert.equal(sigueComoEntrega(vencida, null, AHORA), true, 'fecha a medio escribir');
  assert.equal(sigueComoEntrega(vencida, dia(0, 7), AHORA), false, 'la pasó a hoy');
  assert.equal(sigueComoEntrega(ev('a', 'entrega', dia(2), dia(0)), dia(2), AHORA), false, 'todavía no venció');
  assert.equal(sigueComoEntrega(ev('a', 'examen', dia(-1), null), dia(-1), AHORA), false);
});

test('editar el tipo de una entregada nunca la saca de todas las listas', () => {
  for (let n = -DIAS_ENTREGADAS; n <= 3; n++) {
    const e = ev(`${n}`, 'entrega', dia(n, 7), dia(-1));
    // La base borra la marca al cambiar el tipo.
    const cambiada = sigueComoEntrega(e, e.fecha, AHORA) ? e : ev(e.id, 'examen', e.fecha, null);
    const { pendientes, entregadas } = separarEntregas([cambiada], AHORA);
    assert.equal(pendientes.length + entregadas.length, 1, `a ${n} días`);
  }
});

test('un examen con marca (no debería pasar) sigue siendo una fecha pendiente', () => {
  assert.equal(estaEntregada(ev('x', 'examen', dia(1), dia(0))), false);
});

test('cuándo la entregó', () => {
  assert.equal(textoEntregado(dia(0, 9), AHORA), 'Entregado hoy');
  assert.equal(textoEntregado(dia(1, 1), AHORA), 'Entregado hoy', 'reloj del celular atrasado');
  assert.equal(textoEntregado(dia(-1, 23), AHORA), 'Entregado ayer');
  assert.equal(textoEntregado(dia(-3), AHORA), 'Entregado el 5 de abril');
});
