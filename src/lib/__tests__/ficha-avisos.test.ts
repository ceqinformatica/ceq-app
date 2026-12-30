/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conLimiteDeTiempo, muestraDeshacerRecursada, textoAlDejarAprobada, vistaAlCambiarEstado, vistaDeParciales } from '../ficha-avisos.ts';
import { esErrorDeRed } from '../errores.ts';

test('Deshacer la recursada no depende de la pestaña: solo del respaldo y del estado guardado', () => {
  assert.equal(muestraDeshacerRecursada({ puedeDeshacerRecursada: true, estado: 'cursando' }), true);
  // Semestre opuesto con la firma conservada.
  assert.equal(muestraDeshacerRecursada({ puedeDeshacerRecursada: true, estado: 'firmada' }), true);
  assert.equal(muestraDeshacerRecursada({ puedeDeshacerRecursada: false, estado: 'cursando' }), false);
  assert.equal(muestraDeshacerRecursada({ puedeDeshacerRecursada: true, estado: 'aprobada' }), false);
  assert.equal(muestraDeshacerRecursada(null), false);
});

test('Parciales de una materia cursando se ven como cursando al volver de Finales', () => {
  assert.equal(vistaDeParciales('cursando'), 'cursando');
  assert.equal(vistaDeParciales('firmada'), 'firmada');
  assert.equal(vistaDeParciales('pendiente'), 'pendiente');
  assert.equal(vistaDeParciales(null), 'pendiente');
});

test('conLimiteDeTiempo: deja pasar lo que llega a tiempo y corta lo que no, como error de red', async () => {
  assert.equal(await conLimiteDeTiempo(Promise.resolve(3), 50), 3);
  await assert.rejects(conLimiteDeTiempo(Promise.reject(new Error('otro')), 50), /otro/);
  const nunca = new Promise<number>(() => {});
  await assert.rejects(conLimiteDeTiempo(nunca, 20), (e) => esErrorDeRed(e));
});

test('Aprobada a Pendiente avisa que la nota deja de contar, aunque no haya firma (auditoría 16/12)', () => {
  const t = textoAlDejarAprobada({ nuevo: 'pendiente', notaFinal: 5, finalesAprobados: 0, conFirma: false })!;
  assert.match(t, /Tu nota 5 deja de contar en tu promedio y en tu avance/);
  assert.doesNotMatch(t, /firma/);
  const conTodo = textoAlDejarAprobada({ nuevo: 'pendiente', notaFinal: 4, finalesAprobados: 1, conFirma: true })!;
  assert.match(conTodo, /Se borra el final aprobado/);
  assert.match(conTodo, /se borra tu firma/);
  const aCursando = textoAlDejarAprobada({ nuevo: 'cursando', notaFinal: 3, finalesAprobados: 2, conFirma: true })!;
  assert.match(aCursando, /Se borran los finales aprobados/);
  assert.match(aCursando, /semestre en que firmaste/);
  assert.equal(textoAlDejarAprobada({ nuevo: 'aprobada', notaFinal: 3, finalesAprobados: 0, conFirma: true }), null);
});

test('al guardar la firma desde Final, la persona se queda en Final', () => {
  const ver = (antes: 'pendiente' | 'cursando' | 'firmada' | 'finales', estado: 'pendiente' | 'cursando' | 'firmada' | 'aprobada', o = {}) =>
    vistaAlCambiarEstado({ antes, estado, seminario: false, irAFinales: false, vieneAPonerNota: false, ...o });
  assert.equal(ver('finales', 'firmada'), 'finales');
  assert.equal(ver('cursando', 'firmada'), 'firmada');
  assert.equal(ver('finales', 'cursando'), 'cursando'); // volver a cursar
  assert.equal(ver('pendiente', 'aprobada'), 'finales');
  assert.equal(ver('pendiente', 'aprobada', { vieneAPonerNota: true }), 'firmada');
  assert.equal(ver('pendiente', 'cursando', { irAFinales: true }), 'finales');
  assert.equal(ver('cursando', 'aprobada', { seminario: true }), 'aprobada');
});
