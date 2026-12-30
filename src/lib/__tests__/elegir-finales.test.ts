/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarPlan, cambiosDeFecha, claveFinal, diaCompleto, diasRepetidos, etiquetaDelDia, marcasDelDia, mesesConFinales, otrosExamenes, sinRepetir, textoAgregados, textoBotonAgregar, textoDelCambio, textoDelRecordatorio, textoSeparacion, tituloEnAgenda, yaPaso, type ExamenAgendado } from '../elegir-finales.ts';

const f = (materia: string, fecha: string, llamado = 1, hora: string | null = '08:00:00') => ({ materia, llamado, fecha, hora });

test('el plan va por fecha y dice cuántos días hay entre uno y el siguiente', () => {
  const plan = armarPlan([f('Bioquímica', '2026-12-12'), f('Analítica', '2026-12-08'), f('Física II', '2026-12-13'), f('Analítica', '2027-02-02', 3)]);
  assert.deepEqual(plan.map((p) => [p.final.materia, p.dias]), [['Analítica', null], ['Bioquímica', 4], ['Física II', 1], ['Analítica', 51]]);
  assert.deepEqual(plan.slice(1).map((p) => textoSeparacion(p.dias!)), ['4 días después', 'Al día siguiente', '51 días después']);
  assert.deepEqual(diasRepetidos(plan), []);
  assert.deepEqual(armarPlan([]), []);
});

test('avisa los días con más de un final, una vez por día y ordenados por hora', () => {
  const plan = armarPlan([f('C', '2026-12-08', 1, null), f('B', '2026-12-08', 1, '13:30:00'), f('A', '2026-12-08'), f('D', '2026-12-10')]);
  assert.deepEqual(plan.map((p) => [p.final.materia, p.dias]), [['C', null], ['A', 0], ['B', 0], ['D', 2]]);
  assert.equal(textoSeparacion(0), 'El mismo día');
  assert.deepEqual(diasRepetidos(plan), ['2026-12-08']);
});

test('la misma mesa en dos aulas es un solo final; otra hora u otro llamado, no', () => {
  const lista = [f('A', '2026-12-08'), f('A', '2026-12-08', 1, '08:00'), f('A', '2026-12-08', 1, '10:00'), f('A', '2026-12-08', 2)];
  assert.equal(sinRepetir(lista).length, 3);
  assert.equal(sinRepetir(lista)[0], lista[0]);
  // Sin hora publicada queda a las 07:00 en la agenda: es la misma clave.
  assert.equal(claveFinal(f('A', '2026-12-08', 1, null)), claveFinal(f('A', '2026-12-08', 1, '07:00')));
  assert.equal(armarPlan(lista.slice(0, 2)).length, 1);
});

test('ya pasó: a su hora en Paraguay; sin hora, recién al terminar el día', () => {
  const py = (h: number, min = 0) => new Date(Date.UTC(2026, 11, 8, h + 3, min));
  assert.equal(yaPaso(f('A', '2026-12-08'), py(7, 59)), false);
  assert.equal(yaPaso(f('A', '2026-12-08'), py(8)), true);
  assert.equal(yaPaso(f('A', '2026-12-08', 1, null), py(23, 59)), false);
  assert.equal(yaPaso(f('A', '2026-12-08', 1, null), py(24)), true);
});

test('la grilla: solo los meses con finales, de lunes a domingo y con todos los días', () => {
  const meses = mesesConFinales([{ fecha: '2027-02-10' }, { fecha: '2026-12-08' }, { fecha: '2026-12-22' }]);
  assert.deepEqual(meses.map((m) => m.titulo), ['Diciembre 2026', 'Febrero 2027']);
  // El 1 de diciembre de 2026 es martes y el 31, jueves.
  assert.deepEqual(meses[0].semanas[0], [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.deepEqual(meses[0].semanas.at(-1), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  // Febrero de 2027 empieza un lunes: cuatro semanas justas.
  assert.equal(meses[1].semanas.length, 4);
  for (const m of meses) assert.ok(m.semanas.every((s) => s.length === 7));
  // Un mes que empieza un domingo (agosto de 2027) y uno bisiesto.
  assert.equal(mesesConFinales([{ fecha: '2027-08-02' }])[0].semanas[0][6], '2027-08-01');
  assert.equal(mesesConFinales([{ fecha: '2028-02-01' }])[0].semanas.flat().filter(Boolean).length, 29);
});

test('la celda muestra primero lo tuyo y el lector lo dice con palabras', () => {
  assert.deepEqual(marcasDelDia(['libre', 'en_agenda', 'elegido']), ['elegido', 'en_agenda', 'libre']);
  assert.equal(diaCompleto('2026-12-08'), 'martes 8 de diciembre');
  assert.equal(etiquetaDelDia('2026-12-08', ['libre']), 'martes 8 de diciembre, 1 final');
  assert.equal(etiquetaDelDia('2026-12-08', ['elegido', 'libre', 'en_agenda']), 'martes 8 de diciembre, 3 finales, 1 elegido, 1 en tu agenda');
  assert.equal(etiquetaDelDia('2026-12-08', ['elegido', 'elegido']), 'martes 8 de diciembre, 2 finales, 2 elegidos');
  assert.equal(etiquetaDelDia('2026-12-08', ['libre'], 1), 'martes 8 de diciembre, 1 final, otro examen de tu agenda');
  assert.equal(etiquetaDelDia('2026-12-08', [], 2), 'martes 8 de diciembre, otros 2 exámenes de tu agenda');
});

test('no promete el recordatorio si no va a llegar', () => {
  assert.equal(textoDelRecordatorio(false, false, 'Te avisamos un día antes.'), 'Te avisamos un día antes.');
  assert.match(textoDelRecordatorio(true, false), /notificaciones de la app apagadas/);
  assert.match(textoDelRecordatorio(false, true), /recordatorios apagados en Perfil/);
});

const e = (titulo: string, fecha: string, hora: string | null = '08:00', id = `${titulo}${fecha}`): ExamenAgendado => ({ id, titulo, materiaId: null, materia: null, fecha, hora });

test('un llamado de la agenda que el CEQ movió de día o de hora es un cambio', () => {
  const uno = tituloEnAgenda({ materia: 'Física II', llamado: 1 });
  assert.equal(uno, 'Final de Física II (1.er llamado)');
  const publicadas = [f('Física II', '2027-07-12'), f('Física II', '2027-07-20', 2)];
  const agenda = [e(uno, '2027-07-14'), e(tituloEnAgenda({ materia: 'Física II', llamado: 2 }), '2027-07-20')];
  assert.deepEqual([...cambiosDeFecha(publicadas, agenda)].map(([t, x]) => [t, x.fecha]), [[uno, '2027-07-14']]);
  assert.equal(cambiosDeFecha([f('Física II', '2027-07-14', 1, '10:00:00')], agenda).size, 1);
  assert.equal(textoDelCambio(publicadas[0], agenda[0]), '1.er llamado: en tu agenda está el 14 jul a las 08:00 y ahora es el 12 jul a las 08:00.');
});

test('no es un cambio: otra mesa del mismo llamado, sin hora, o un llamado que no está publicado', () => {
  const uno = tituloEnAgenda({ materia: 'A', llamado: 1 });
  // Agendó una de las dos mesas: la otra no es un cambio.
  assert.equal(cambiosDeFecha([f('A', '2027-07-14'), f('A', '2027-07-14', 1, '13:30:00')], [e(uno, '2027-07-14')]).size, 0);
  // La publicada sin hora queda en la agenda a las 07:00, y a la que se le borró la hora vale por el día.
  assert.equal(cambiosDeFecha([f('A', '2027-07-14', 1, null)], [e(uno, '2027-07-14', '07:00')]).size, 0);
  assert.equal(cambiosDeFecha([f('A', '2027-07-14')], [e(uno, '2027-07-14', null)]).size, 0);
  assert.equal(cambiosDeFecha([f('B', '2027-07-12')], [e(uno, '2027-07-14')]).size, 0);
  assert.equal(cambiosDeFecha([f('A', '2027-07-12')], [e('Final de A', '2027-07-14')]).size, 0);
});

test('los otros exámenes de la agenda entran al plan: de otra carrera o cargados a mano', () => {
  const ahora = new Date(Date.UTC(2026, 11, 1, 15));
  const mios = [f('A', '2026-12-08'), f('B', '2026-12-10')];
  const agenda = [e(tituloEnAgenda(mios[0]), '2026-12-08'), e('Final de Botánica (1.er llamado)', '2026-12-10', '14:00'), e('Segundo parcial', '2026-12-01', null), e('Viejo', '2026-11-30')];
  const otros = otrosExamenes(agenda, mios, ahora);
  assert.deepEqual(otros.map((x) => x.titulo), ['Final de Botánica (1.er llamado)', 'Segundo parcial']);
  const plan = armarPlan([...mios, ...otros.map((x) => ({ materia: x.titulo, llamado: 0, fecha: x.fecha, hora: x.hora }))]);
  assert.deepEqual(plan.map((p) => p.dias), [null, 7, 2, 0]);
  assert.deepEqual(diasRepetidos(plan), ['2026-12-10']);
});

test('el botón y el mensaje dicen qué se agrega y qué se cambia', () => {
  assert.deepEqual([[1, 0], [3, 0], [0, 1], [0, 2], [2, 1]].map(([n, c]) => textoBotonAgregar(n, c)), ['Agregar 1 final', 'Agregar 3 finales', 'Cambiar 1 fecha', 'Cambiar 2 fechas', 'Agregar 2 y cambiar 1']);
  assert.equal(textoAgregados(2, 0), 'Listo: agregamos 2 finales a tu agenda.');
  assert.equal(textoAgregados(0, 1), 'Listo: cambiamos 1 fecha en tu agenda.');
  assert.equal(textoAgregados(1, 2), 'Listo: agregamos 1 final a tu agenda y cambiamos 2 fechas.');
});
