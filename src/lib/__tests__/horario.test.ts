/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abreviar, acomodarDia, chocan, choquesCon, horaParaBase, minutos, OPCIONES_AVISO_FECHA, rangoSemana, sigueAvisado, sinMateriasAprobadas, textoAviso, textoAvisoDeFecha, textoAvisoFecha, textoMinutos } from '../horario.ts';

const c = (id: string, dia: number, ini: string, fin: string) => ({ id, dia_semana: dia, hora_inicio: ini, hora_fin: fin });

test('minutos y vuelta', () => {
  assert.equal(minutos('07:30:00'), 450);
  assert.equal(minutos('13:05'), 785);
  assert.equal(textoMinutos(450), '07:30');
});

test('hora del selector a la base', () => {
  assert.equal(horaParaBase('7:30'), '07:30:00');
  assert.equal(horaParaBase('18:45'), '18:45:00');
  assert.equal(horaParaBase(''), null);
  assert.equal(horaParaBase('25:00'), null);
});

test('choques: mismo día y horas que se pisan', () => {
  assert.ok(chocan(c('a', 1, '07:30', '09:30'), c('b', 1, '09:00', '10:00')));
  assert.ok(!chocan(c('a', 1, '07:30', '09:30'), c('b', 1, '09:30', '10:00')), 'tocarse en el borde no es choque');
  assert.ok(!chocan(c('a', 1, '07:30', '09:30'), c('b', 2, '08:00', '09:00')), 'otro día');
  assert.ok(chocan(c('a', 3, '13:00', '17:00'), c('b', 3, '14:00', '15:00')), 'una dentro de la otra');
});

test('al editar, una clase no choca consigo misma', () => {
  const lista = [c('a', 1, '07:30', '09:30'), c('b', 1, '09:00', '10:00')];
  assert.deepEqual(choquesCon(c('a', 1, '07:30', '09:00'), lista).map((x) => x.id), []);
  assert.deepEqual(choquesCon(c('a', 1, '07:30', '09:45'), lista).map((x) => x.id), ['b']);
});

test('rango de la grilla en horas enteras', () => {
  assert.deepEqual(rangoSemana([]), { desde: 420, hasta: 780 });
  assert.deepEqual(rangoSemana([c('a', 1, '07:30', '09:30'), c('b', 4, '14:00', '17:45')]), { desde: 420, hasta: 1080 });
});

test('acomoda lado a lado las que se pisan', () => {
  const r = acomodarDia([c('a', 1, '07:30', '09:30'), c('b', 1, '08:00', '09:00'), c('d', 1, '10:00', '12:00'), c('e', 1, '09:00', '10:00')]);
  const de = (id: string) => r.find((x) => x.clase.id === id)!;
  assert.deepEqual([de('a').columna, de('a').columnas], [0, 2]);
  assert.deepEqual([de('b').columna, de('b').columnas], [1, 2]);
  // "e" empieza cuando termina "b" pero "a" sigue: va a la columna libre (la de b).
  assert.deepEqual([de('e').columna, de('e').columnas], [1, 2]);
  // "d" empieza cuando ya terminaron todas: grupo nuevo, ancho completo.
  assert.deepEqual([de('d').columna, de('d').columnas], [0, 1]);
});

test('textos del aviso', () => {
  assert.equal(textoAviso(null), 'Sin aviso');
  assert.equal(textoAviso(15), '15 min antes');
  assert.equal(textoAviso(60), '1 hora antes');
  assert.equal(textoAviso(120), '2 horas antes');
});

test('abrevia palabras largas para la grilla', () => {
  assert.equal(abreviar('Fisicoquímica I'), 'Fisico. I');
  assert.equal(abreviar('Bioquímica'), 'Bioquí.');
  assert.equal(abreviar('Química Analítica I'), 'Química Analít. I');
  assert.equal(abreviar('Tutoría de Física'), 'Tutoría de Física');
});

test('aviso de una fecha de la agenda', () => {
  assert.deepEqual(OPCIONES_AVISO_FECHA.map(textoAvisoFecha), ['1 hora antes', '3 horas antes', '1 día antes', '2 días antes', '1 semana antes']);
  assert.equal(textoAvisoFecha(30), '30 min antes');
  assert.equal(textoAvisoFecha(4320), '3 días antes');
});

test('textoAvisoDeFecha: ya avisado, momento cumplido o por venir', () => {
  const ahora = Date.parse('2026-12-12T12:00:00Z');
  // Fecha en 3 días, aviso 1 día antes: todavía falta.
  assert.equal(textoAvisoDeFecha('2026-12-15T12:00:00Z', 1440, false, true, ahora), 'Te avisamos 1 día antes');
  // Fecha en 5 horas, aviso 1 día antes: el momento ya pasó, sale en la próxima vuelta.
  assert.equal(textoAvisoDeFecha('2026-12-12T17:00:00Z', 1440, false, true, ahora), 'Te avisamos pronto: ya falta menos de 1 día');
  assert.equal(textoAvisoDeFecha('2026-12-12T13:00:00Z', 180, false, true, ahora), 'Te avisamos pronto: ya falta menos de 3 horas');
  // Ya avisado.
  assert.equal(textoAvisoDeFecha('2026-12-12T17:00:00Z', 1440, true, true, ahora), 'Ya te avisamos (1 día antes)');
  // Fecha inválida: no rompe.
  assert.equal(textoAvisoDeFecha('no-es-fecha', 1440, false, true, ahora), 'Te avisamos 1 día antes');
});

test('textoAvisoDeFecha: fecha de hoy que ya pasó y recordatorios apagados', () => {
  const ahora = Date.parse('2026-12-12T18:00:00Z'); // 15:00 en Paraguay
  // Parcial a las 08:00 de hoy, mirado a las 15:00: el servidor ya no avisa.
  assert.equal(textoAvisoDeFecha('2026-12-12T11:00:00Z', 1440, false, true, ahora), 'Esta fecha ya pasó');
  assert.equal(textoAvisoDeFecha('2026-12-12T11:00:00Z', 1440, true, true, ahora), 'Esta fecha ya pasó');
  // Recordatorios apagados: nunca "Te avisamos" ni "Ya te avisamos".
  assert.equal(textoAvisoDeFecha('2026-12-15T12:00:00Z', 1440, false, false, ahora), 'Tenés los recordatorios apagados en Perfil');
  assert.equal(textoAvisoDeFecha('2026-12-12T20:00:00Z', 1440, true, false, ahora), 'Tenés los recordatorios apagados en Perfil');
});

test('sigueAvisado: igual que reactivar_recordatorio en la base', () => {
  const ahora = Date.parse('2026-12-14T12:00:00Z');
  const ya = { fecha: '2026-12-17T12:00:00Z', aviso_minutos: 10080, notificado: true };
  // N2-B2: posponer una fecha ya avisada la vuelve a programar.
  assert.equal(sigueAvisado(ya, { fecha: '2026-12-19T12:00:00Z', aviso_minutos: 10080 }, ahora), false);
  // Cambiar solo el título no.
  assert.equal(sigueAvisado(ya, { fecha: ya.fecha, aviso_minutos: 10080 }, ahora), true);
  // Pasarla a una fecha que ya pasó no.
  assert.equal(sigueAvisado(ya, { fecha: '2026-12-13T12:00:00Z', aviso_minutos: 10080 }, ahora), true);
  // Cambiar el aviso: solo si el momento nuevo todavía no pasó.
  assert.equal(sigueAvisado(ya, { fecha: ya.fecha, aviso_minutos: 1440 }, ahora), false);
  assert.equal(sigueAvisado(ya, { fecha: ya.fecha, aviso_minutos: 5760 }, ahora), true);
  // Lo que no se avisó sigue sin avisar.
  assert.equal(sigueAvisado({ ...ya, notificado: false }, { fecha: ya.fecha, aviso_minutos: 60 }, ahora), false);
});

test('M20: en el celular las clases que se pisan van en un solo bloque', async () => {
  const { bloquesDelDia } = await import('../horario.ts');
  const cl = [c('a', 1, '07:30', '09:30'), c('b', 1, '08:00', '09:00'), c('d', 1, '10:00', '12:00'), c('e', 1, '09:00', '10:00')];
  const juntas = bloquesDelDia(cl, true);
  assert.deepEqual(juntas.map((x) => (x.tipo === 'varias' ? `varias:${x.clases.map((k) => k.id).join('+')}:${x.inicio}-${x.fin}` : `clase:${x.clase.id}:${x.columnas}`)), [
    // e (9 a 10) también pisa a a (7:30 a 9:30).
    'varias:a+b+e:450-600',
    'clase:d:1',
  ]);
  // En tablet siguen en columnas.
  const separadas = bloquesDelDia(cl, false);
  assert.equal(separadas.length, 4);
  assert.ok(separadas.every((x) => x.tipo === 'clase'));
  assert.equal(bloquesDelDia([], true).length, 0);
});

test('A3: las clases de otro plan no cuentan para Inicio, widget ni choques', async () => {
  const { clasesDelPlan } = await import('../horario.ts');
  const cl = [{ id: '1', materia_id: 'fis' }, { id: '2', materia_id: 'otra' }, { id: '3', materia_id: null }];
  assert.deepEqual(clasesDelPlan(cl, new Set(['fis'])).map((c) => c.id), ['1', '3']);
  assert.deepEqual(clasesDelPlan(cl, new Set()).map((c) => c.id), ['3']);
});

test('con dos carreras cuentan las clases de las dos, y no las de una que dejaste', async () => {
  const { clasesDelPlan, materiasQueCuentan } = await import('../horario.ts');
  const cl = [{ id: '1', materia_id: 'fis' }, { id: '2', materia_id: 'farm' }, { id: '3', materia_id: 'vieja' }, { id: '4', materia_id: null }];
  const ajenas = [{ id: 'farm', plan_id: 'farmacia' }, { id: 'vieja', plan_id: 'bioquimica' }];
  const cuentan = (planes: Set<string> | null) => clasesDelPlan(cl, materiasQueCuentan(new Set(['fis']), ajenas, planes)).map((c) => c.id);
  assert.deepEqual(cuentan(new Set(['quimica', 'farmacia'])), ['1', '2', '4']);
  assert.deepEqual(cuentan(new Set(['quimica'])), ['1', '4']);
  // Sin poder leer la lista no se esconde ninguna.
  assert.deepEqual(cuentan(null), ['1', '2', '3', '4']);
});

test('las clases de materias aprobadas no figuran', () => {
  const cl = [{ materia_id: 'a' }, { materia_id: 'b' }, { materia_id: null }];
  assert.deepEqual(sinMateriasAprobadas(cl, new Set(['a'])), [{ materia_id: 'b' }, { materia_id: null }]);
});
