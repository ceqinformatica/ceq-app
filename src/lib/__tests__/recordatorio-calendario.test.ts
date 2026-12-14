/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveRecordatorio, fechaRecordatorio, opcionesRecordatorio, textoGuardado } from '../recordatorio-calendario.ts';

const hoy = '2026-12-12';

test('un día futuro: una sola opción', () => {
  const r = opcionesRecordatorio({ desde: '2026-12-20', hasta: '2026-12-20', titulo: 'Cierre de actas' }, hoy);
  assert.deepEqual(r, [{ clave: 'dia', texto: 'Recordame el 20 dic', dia: '2026-12-20', titulo: 'Cierre de actas' }]);
});

test('un período próximo: cuando empieza y antes de que cierre', () => {
  const r = opcionesRecordatorio({ desde: '2026-12-15', hasta: '2026-12-19', titulo: 'Inscripción a finales' }, hoy);
  assert.deepEqual(r.map((o) => [o.clave, o.dia, o.titulo, o.texto]), [
    ['inicio', '2026-12-15', 'Empieza: Inscripción a finales', 'Cuando empieza (15 dic)'],
    ['cierre', '2026-12-19', 'Cierra: Inscripción a finales', 'Antes de que cierre (19 dic)'],
  ]);
});

test('un período en curso: solo antes de que cierre, y nada si cierra hoy', () => {
  assert.deepEqual(opcionesRecordatorio({ desde: '2026-12-10', hasta: '2026-12-14', titulo: 'Aranceles' }, hoy).map((o) => o.clave), ['cierre']);
  assert.deepEqual(opcionesRecordatorio({ desde: '2026-12-10', hasta: '2026-12-12', titulo: 'Aranceles' }, hoy), []);
});

test('lo pasado, lo de hoy y lo sin título no se ofrecen', () => {
  assert.deepEqual(opcionesRecordatorio({ desde: '2026-12-01', hasta: '2026-12-05', titulo: 'X' }, hoy), []);
  assert.deepEqual(opcionesRecordatorio({ desde: hoy, hasta: hoy, titulo: 'X' }, hoy), []);
  assert.deepEqual(opcionesRecordatorio({ desde: '2026-12-20', hasta: '2026-12-20', titulo: '  ' }, hoy), []);
});

test('títulos largos se recortan a 120', () => {
  const [o] = opcionesRecordatorio({ desde: '2026-12-20', hasta: '2026-12-20', titulo: 'a'.repeat(200) }, hoy);
  assert.equal(o.titulo.length, 120);
  assert.ok(o.titulo.endsWith('…'));
});

test('la fecha queda al mediodía con un segundo, en hora local', () => {
  const f = fechaRecordatorio('2026-12-20');
  assert.deepEqual([f.getFullYear(), f.getMonth(), f.getDate(), f.getHours(), f.getMinutes(), f.getSeconds()], [2026, 11, 20, 12, 0, 1]);
  assert.equal(claveRecordatorio('T', f.toISOString()), claveRecordatorio('T', new Date(2026, 11, 20, 12, 0, 1).toISOString()));
});

test('textoGuardado: un día antes, en unos minutos o sin aviso', () => {
  const fecha = new Date(2026, 11, 20, 12, 0, 1);
  const iso = fecha.toISOString();
  const lejos = fecha.getTime() - 3 * 86_400_000;
  const cerca = fecha.getTime() - 3 * 3_600_000; // mañana pasado el mediodía
  assert.equal(textoGuardado(iso, true, lejos), 'Listo: quedó en tu Agenda y te avisamos un día antes.');
  assert.equal(textoGuardado(iso, true, cerca), 'Listo: quedó en tu Agenda. Como falta menos de un día, te avisamos en unos minutos.');
  assert.match(textoGuardado(iso, false, lejos), /recordatorios apagados en Perfil/);
});

test('textoGuardado: con las notificaciones bloqueadas en el celular no promete aviso', () => {
  const iso = new Date(2030, 0, 10, 12, 0, 1).toISOString();
  const lejos = new Date(2030, 0, 1).getTime();
  const t = textoGuardado(iso, true, lejos, true);
  assert.match(t, /notificaciones de la app apagadas/);
  assert.doesNotMatch(t, /te avisamos/);
});
