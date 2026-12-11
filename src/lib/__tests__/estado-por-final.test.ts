/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoPorFinal, notaQueVuelve, type FilaEstado } from '../estado-por-final.ts';

test('sin registro: el final aprueba y al quitarlo se borra la fila', () => {
  const aprobada = estadoPorFinal(null, [4]);
  assert.equal(aprobada?.estado, 'aprobada');
  assert.equal(aprobada?.nota_final, 4);
  assert.equal(estadoPorFinal(aprobada, []), null);
});

test('cursando: vuelve a cursando sin nota', () => {
  const a = estadoPorFinal({ estado: 'cursando', nota_final: null }, [3]);
  const b = estadoPorFinal(a, []);
  assert.deepEqual([b?.estado, b?.nota_final, b?.nota_desde_final], ['cursando', null, false]);
});

test('aprobada a mano: un final la toma y al quitarlo vuelve con su nota (resto de M8)', () => {
  const conFinal = estadoPorFinal({ estado: 'aprobada', nota_final: 4, nota_desde_final: false }, [5]);
  assert.deepEqual([conFinal?.estado, conFinal?.nota_final, conFinal?.estado_antes_final], ['aprobada', 5, 'aprobada']);
  const sinFinal = estadoPorFinal(conFinal, [1]);
  assert.deepEqual([sinFinal?.estado, sinFinal?.nota_final, sinFinal?.nota_desde_final], ['aprobada', 4, false]);
});

test('un segundo final conserva lo anotado la primera vez', () => {
  const uno = estadoPorFinal({ estado: 'firmada', nota_final: null }, [3]);
  const dos = estadoPorFinal(uno, [3, 5]);
  assert.equal(dos?.nota_final, 5);
  assert.equal(estadoPorFinal(dos, [])?.estado, 'firmada');
});

test('una aprobada a mano sin finales no cambia', () => {
  const fila: FilaEstado = { estado: 'aprobada', nota_final: 4, nota_desde_final: false };
  assert.equal(estadoPorFinal(fila, []), fila);
});

test('nota que vuelve: entera de 2 a 5, con redondeo desde 0,5', () => {
  assert.equal(notaQueVuelve(4), 4);
  assert.equal(notaQueVuelve(3.5), 4);
  assert.equal(notaQueVuelve(3.49), 3);
  assert.equal(notaQueVuelve(1), null);
  assert.equal(notaQueVuelve(null), null);
});
