import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CALENDARIO_FCQ_2026 } from '../../datos/calendario-fcq.ts';
import { CATEGORIAS_CALENDARIO, cuando, destacados, diaLibre, filtrar, hastaParaEditar, hoyPy, isoDeFecha, momento, porMes, problemaEvento, rango, soloDiasLibres, textoDiaLibre, textoSemanaLibre, type EventoCalendario } from '../calendario.ts';
import { sqlAgregarCalendario } from '../../../scripts/seed-calendario.ts';

const ev = (id: string, desde: string, hasta = desde, categoria: EventoCalendario['categoria'] = 'examenes'): EventoCalendario =>
  ({ id, anio: 2026, semestre: 2, categoria, titulo: id, desde, hasta, detalle: null });

test('momento y cuándo', () => {
  const hoy = '2026-11-23';
  assert.equal(momento(ev('a', '2026-11-19', '2026-12-03'), hoy), 'ahora');
  assert.equal(momento(ev('a', '2026-11-24'), hoy), 'proximo');
  assert.equal(momento(ev('a', '2026-11-01', '2026-11-22'), hoy), 'pasado');
  assert.equal(cuando(ev('a', '2026-11-19', '2026-12-03'), hoy), 'Hasta el 3 dic');
  assert.equal(cuando(ev('a', '2026-11-19', '2026-11-23'), hoy), 'Termina hoy');
  assert.equal(cuando(ev('a', '2026-11-23'), hoy), 'Hoy');
  assert.equal(cuando(ev('a', '2026-11-24'), hoy), 'Mañana');
  assert.equal(cuando(ev('a', '2026-12-08'), hoy), 'En 15 días');
  assert.equal(cuando(ev('a', '2027-02-01'), hoy), 'El 1 feb');
});

test('rango de fechas', () => {
  assert.equal(rango('2026-11-23', '2026-11-23'), '23 nov');
  assert.equal(rango('2026-11-23', '2026-11-27'), '23 al 27 nov');
  assert.equal(rango('2026-11-19', '2026-12-03'), '19 nov al 3 dic');
  assert.equal(rango('2026-12-28', '2027-01-02'), '28 dic 2026 al 2 ene 2027');
});

test('hoy en Paraguay', () => {
  // 01:00 UTC del 24 es todavía el 23 en Paraguay.
  assert.equal(hoyPy(new Date('2026-11-24T01:00:00Z')), '2026-11-23');
  assert.equal(hoyPy(new Date('2026-11-24T04:00:00Z')), '2026-11-24');
});

test('destacados: lo en curso y lo próximo, sin clases ni pasados', () => {
  const hoy = '2026-11-23';
  const lista = [ev('pasado', '2026-11-01'), ev('clases', '2026-08-03', '2026-12-30', 'clases'), ev('lejos', '2026-12-25', '2026-12-25', 'feriado'), ev('insc', '2026-11-19', '2026-12-03'), ev('finales', '2026-11-23', '2026-12-05'), ev('cuota', '2026-11-30', '2026-11-30', 'aranceles')];
  assert.deepEqual(destacados(lista, hoy).map((e) => e.id), ['insc', 'finales', 'cuota']);
});

test('por mes y filtros', () => {
  const lista = [ev('b', '2026-12-07'), ev('a', '2026-11-19', '2026-12-03'), ev('c', '2026-12-25', '2026-12-25', 'feriado')];
  const meses = porMes(lista);
  assert.deepEqual(meses.map((m) => m.titulo), ['Noviembre 2026', 'Diciembre 2026']);
  assert.deepEqual(meses[1].eventos.map((e) => e.id), ['b', 'c']);
  assert.deepEqual(filtrar(lista, '2026-12-10', null, false).map((e) => e.id), ['c']);
  assert.deepEqual(filtrar(lista, '2026-12-10', 'feriado', true).map((e) => e.id), ['c']);
  assert.equal(filtrar(lista, '2026-12-10', null, true).length, 3);
});

test('validación de una fila', () => {
  assert.equal(problemaEvento({ titulo: 'Finales', desde: '2026-12-01', hasta: '2026-12-05' }), null);
  assert.match(problemaEvento({ titulo: 'Fi', desde: '2026-12-01', hasta: '2026-12-05' })!, /3 letras/);
  assert.match(problemaEvento({ titulo: 'Finales', desde: '2026-12-05', hasta: '2026-12-01' })!, /antes/);
});

test('mover un feriado de un día en el panel lo deja de un día', () => {
  const feriado = ev('Batalla de Boquerón', '2027-09-29', '2027-09-29', 'feriado');
  // Como lo guarda el panel: sin "Hasta", termina el mismo día en que empieza.
  const guardar = (desde: string, hasta: string) => ({ ...feriado, desde, hasta: hasta || desde });
  const adelantado = guardar('2027-09-27', hastaParaEditar(feriado));
  assert.equal(rango(adelantado.desde, adelantado.hasta), '27 sep');
  assert.equal(diaLibre([adelantado], '2027-09-28'), null);
  assert.equal(problemaEvento(guardar('2027-10-04', hastaParaEditar(feriado))), null, 'atrasarlo tampoco da error');
  // Lo que dura varios días conserva su fin.
  assert.equal(hastaParaEditar({ desde: '2027-03-25', hasta: '2027-03-26' }), '2027-03-26');
});

test('la carga 2026 es coherente', () => {
  const claves = new Set(CALENDARIO_FCQ_2026.map((f) => f.clave));
  assert.equal(claves.size, CALENDARIO_FCQ_2026.length, 'claves repetidas');
  for (const f of CALENDARIO_FCQ_2026) {
    assert.equal(problemaEvento(f), null, f.clave);
    assert.ok((CATEGORIAS_CALENDARIO as readonly string[]).includes(f.categoria), f.clave);
  }
  assert.ok(CALENDARIO_FCQ_2026.length > 60);
});

test('la migración del calendario conserva su guarda; las fechas nuevas van en una migración nueva', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20261123120000_calendario_academico.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes('-- control-migracion'));
  const nuevo = sqlAgregarCalendario();
  assert.ok(nuevo.startsWith('-- Agrega al calendario'));
  assert.ok(!nuevo.includes('create table'), 'la migración nueva solo agrega fechas');
  assert.match(nuevo, /on conflict \(clave\) do nothing;\s*$/);
});

test('fecha tentativa: la nota cita otro año que el de la fecha', async () => {
  const { esFechaTentativa } = await import('../calendario.ts');
  assert.equal(esFechaTentativa({ detalle: 'Fecha a confirmar: la web de la FCQ la publica como 01/02 al 13/02 de 2026.' }), true);
  assert.equal(esFechaTentativa({ detalle: 'Fecha tentativa, por confirmar' }), true);
  assert.equal(esFechaTentativa({ detalle: 'Cronograma provisorio' }), true);
  // Una nota que cita otro año no la hace tentativa si la fecha es firme.
  assert.equal(esFechaTentativa({ detalle: 'Tercer período del año lectivo 2026' }), false);
  assert.equal(esFechaTentativa({ detalle: 'Inscripciones 2026' }), false);
  assert.equal(esFechaTentativa({ detalle: 'Ya se confirmó' }), false);
  assert.equal(esFechaTentativa({ detalle: null }), false);
});

test('día libre: solo feriados y asuetos, con sus rangos', () => {
  const lista = [
    ev('Exámenes', '2026-12-21', '2026-12-31'), ev('Clases', '2026-08-03', '2026-12-31', 'clases'),
    ev('Nochebuena', '2026-12-24', '2026-12-24', 'asueto'), ev('Navidad', '2026-12-25', '2026-12-25', 'feriado'),
    ev('Receso', '2026-12-25', '2026-12-28', 'asueto'),
  ];
  assert.equal(diaLibre(lista, '2026-12-23'), null);
  assert.equal(textoDiaLibre(diaLibre(lista, '2026-12-24')!), 'Asueto: Nochebuena');
  // Con feriado y asueto el mismo día, manda el feriado.
  assert.equal(textoDiaLibre(diaLibre(lista, '2026-12-25')!), 'Feriado: Navidad');
  assert.equal(diaLibre(lista, '2026-12-28')?.titulo, 'Receso');
  assert.equal(diaLibre(lista, '2026-12-29'), null);
  assert.equal(diaLibre([], '2026-12-25'), null);
});

test('la semana dice qué días no hay clases', () => {
  const semana = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'];
  const lista = [ev('Nochebuena', '2026-12-24', '2026-12-24', 'asueto'), ev('Navidad', '2026-12-25', '2026-12-25', 'feriado')];
  assert.equal(textoSemanaLibre(lista, semana), 'Sin clases: jueves 24 (asueto: Nochebuena) y viernes 25 (feriado: Navidad).');
  assert.equal(textoSemanaLibre(lista, semana.slice(0, 3)), null);
  // Un asueto largo va en un solo tramo; el feriado del medio se nombra aparte.
  assert.equal(textoSemanaLibre([ev('Receso', '2026-12-20', '2026-12-30', 'asueto')], semana), 'Sin clases: lunes 21 a sábado 26 (asueto: Receso).');
  assert.equal(textoSemanaLibre([ev('Receso', '2026-12-23', '2026-12-30', 'asueto'), lista[1]], semana),
    'Sin clases: miércoles 23 a jueves 24 (asueto: Receso), viernes 25 (feriado: Navidad) y sábado 26 (asueto: Receso).');
  // El mismo motivo en días separados no se une.
  assert.equal(textoSemanaLibre([ev('Paro', '2026-12-21', '2026-12-21', 'asueto'), ev('Paro', '2026-12-23', '2026-12-23', 'asueto')], semana),
    'Sin clases: lunes 21 (asueto: Paro) y miércoles 23 (asueto: Paro).');
});

test('una fecha del celular pasa a AAAA-MM-DD sin correrse de día', () => {
  assert.equal(isoDeFecha(new Date(2026, 11, 25)), '2026-12-25');
  assert.equal(isoDeFecha(new Date(2027, 0, 1, 23, 59)), '2027-01-01');
});

test('los días libres guardados sirven para el día en que se miran, no el día en que se guardaron', () => {
  const guardado = soloDiasLibres([ev('Clases', '2026-08-03', '2026-12-31', 'clases'), ev('Nochebuena', '2026-12-24', '2026-12-24', 'asueto'), ev('Navidad', '2026-12-25', '2026-12-25', 'feriado')]);
  assert.deepEqual(guardado.map((e) => e.id), ['Nochebuena', 'Navidad']);
  assert.equal(diaLibre(guardado, '2026-12-25')?.titulo, 'Navidad');
  assert.equal(diaLibre(guardado, '2026-12-26'), null);
});
