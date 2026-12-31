/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cambiosDeFecha, claveFinal, cuandoCorto, detalleDelFinal, diaCompleto, esElAgendado, etiquetaDelDia, juntarAulas, mesesConFinales, nivelDe, nivelDeArranque, nivelesParaElegir, otrosExamenes, porMateria, renglonesDelTitulo, sinRepetir, textoCuandoAvisa, textoDelCambio, textoDelRecordatorio, textoFechaVieja, textoNivel, tituloEnAgenda, yaPaso, type ExamenAgendado } from '../elegir-finales.ts';

const f = (materia: string, fecha: string, llamado = 1, hora: string | null = '08:00:00') => ({ materia, llamado, fecha, hora });

test('la misma mesa en dos aulas es un solo final; otra hora u otro llamado, no', () => {
  const lista = [f('A', '2026-12-08'), f('A', '2026-12-08', 1, '08:00'), f('A', '2026-12-08', 1, '10:00'), f('A', '2026-12-08', 2)];
  assert.equal(sinRepetir(lista).length, 3);
  assert.equal(sinRepetir(lista)[0], lista[0]);
  // Sin hora publicada queda a las 07:00 en la agenda: es la misma clave.
  assert.equal(claveFinal(f('A', '2026-12-08', 1, null)), claveFinal(f('A', '2026-12-08', 1, '07:00')));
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
  assert.deepEqual([...cambiosDeFecha(publicadas, agenda)].map(([t, x]) => [t, x.fecha]), [[claveFinal(publicadas[0]), '2027-07-14']]);
  assert.equal(cambiosDeFecha([f('Física II', '2027-07-14', 1, '10:00:00')], agenda).size, 1);
  assert.equal(textoFechaVieja(agenda[0]), 'Cambió la fecha: antes era el 14 jul a las 08:00.');
  assert.equal(textoDelCambio('Física II', publicadas.slice(0, 1)), 'Cambió la fecha de tu final de Física II: ahora es el 12 jul a las 08:00.');
  assert.equal(textoDelCambio('Física II', publicadas), 'Cambiaron las fechas de tus finales de Física II: ahora son el 12 jul a las 08:00 y el 20 jul a las 08:00.');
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

test('los otros exámenes de la agenda también son días en que se rinde: de otra carrera o cargados a mano', () => {
  const ahora = new Date(Date.UTC(2026, 11, 1, 15));
  const mios = [f('A', '2026-12-08'), f('B', '2026-12-10')];
  const agenda = [e(tituloEnAgenda(mios[0]), '2026-12-08'), e('Final de Botánica (1.er llamado)', '2026-12-10', '14:00'), e('Segundo parcial', '2026-12-01', null), e('Viejo', '2026-11-30')];
  const otros = otrosExamenes(agenda, mios, ahora);
  assert.deepEqual(otros.map((x) => x.titulo), ['Final de Botánica (1.er llamado)', 'Segundo parcial']);
});

test('la misma materia en la otra carrera no es un cambio, y no tapa uno de verdad', () => {
  const uno = tituloEnAgenda({ materia: 'Física I', llamado: 1 });
  const ajeno: ExamenAgendado = { ...e(uno, '2027-07-14'), id: 'farmacia', materiaId: 'fisica-de-farmacia', materia: null };
  const quimica = [f('Física I', '2027-07-15')];
  assert.equal(cambiosDeFecha(quimica, [ajeno]).size, 0);
  // Es otro examen: se marca aparte.
  assert.equal(otrosExamenes([ajeno], quimica, new Date(Date.UTC(2027, 6, 1))).length, 1);
  // El propio, movido del 13 al 14, justo el día del de la otra carrera.
  const propio: ExamenAgendado = { ...e(uno, '2027-07-13'), id: 'propio', materiaId: 'fisica-de-quimica', materia: 'Física I' };
  assert.deepEqual([...cambiosDeFecha([f('Física I', '2027-07-14')], [ajeno, propio]).values()].map((x) => x.id), ['propio']);
});

test('dos mesas del mismo llamado: avisa la que se movió y no molesta a quien ya tiene la fecha nueva', () => {
  const uno = tituloEnAgenda({ materia: 'A', llamado: 1 });
  const dos = [e(uno, '2027-07-14'), e(uno, '2027-07-15')];
  // Movieron solo la del 15 al 17: la del 14 sigue bien.
  assert.deepEqual([...cambiosDeFecha([f('A', '2027-07-14'), f('A', '2027-07-17')], dos)].map(([k, x]) => [k, x.fecha]), [[claveFinal(f('A', '2027-07-17')), '2027-07-15']]);
  // Movieron las dos: cada vieja con su nueva.
  assert.deepEqual([...cambiosDeFecha([f('A', '2027-07-20'), f('A', '2027-07-21')], dos).values()].map((x) => x.fecha), ['2027-07-14', '2027-07-15']);
  // Tiene la vieja y la nueva: no hay nada que cambiar.
  assert.equal(cambiosDeFecha([f('A', '2027-07-15')], dos).size, 0);
  // Una vieja y dos mesas nuevas: las dos la señalan y se elige.
  assert.deepEqual([...cambiosDeFecha([f('A', '2027-07-20'), f('A', '2027-07-20', 1, '13:30:00')], dos.slice(0, 1)).values()].map((x) => x.fecha), ['2027-07-14', '2027-07-14']);
});


test('el lector de pantalla dice si hay final y si lo vas a rendir', () => {
  assert.equal(diaCompleto('2026-12-08'), 'martes 8 de diciembre');
  assert.equal(etiquetaDelDia('2026-12-08', 1, 0), 'martes 8 de diciembre, hay 1 final');
  assert.equal(etiquetaDelDia('2026-12-08', 3, 2), 'martes 8 de diciembre, hay 3 finales, vas a rendir 2');
  assert.equal(etiquetaDelDia('2026-12-08', 0, 1), 'martes 8 de diciembre, vas a rendir 1');
});

test('la misma mesa en dos aulas es una sola fila con las dos aulas', () => {
  const con = (aula: string | null, hora = '08:00:00') => ({ ...f('A', '2026-12-08', 1, hora), aula });
  assert.deepEqual(juntarAulas([con('Aula 12'), con('Aula 14'), con(null, '10:00:00')]).map((x) => [x.hora, x.aula]), [['08:00:00', 'Aula 12 y Aula 14'], ['10:00:00', null]]);
});

test('el mensaje no promete un día antes a lo que solo cambió de fecha', () => {
  assert.equal(textoCuandoAvisa(1, 0), 'Te avisamos un día antes.');
  assert.equal(textoCuandoAvisa(2, 0), 'Te avisamos un día antes de cada uno.');
  assert.equal(textoCuandoAvisa(0, 2), 'El recordatorio queda como lo tenías.');
  assert.equal(textoCuandoAvisa(2, 1), 'Te avisamos un día antes de los que agregaste.');
});

test('se saca de la agenda solo ese final: ni el de la otra carrera, ni otra fecha, ni uno cargado a mano', () => {
  const f = { materia: 'Física II', llamado: 1, fecha: '2026-12-08', hora: '08:00:00', materiaId: 'm-4' };
  const e: ExamenAgendado = { id: 'a', titulo: tituloEnAgenda(f), materiaId: 'm-4', materia: 'Física II', fecha: '2026-12-08', hora: '08:00' };
  assert.ok(esElAgendado(e, f));
  assert.ok(esElAgendado({ ...e, hora: '07:00' }, { ...f, hora: null }));
  for (const otro of [{ ...e, materiaId: 'otra', materia: null }, { ...e, materiaId: null }, { ...e, fecha: '2026-12-09' }, { ...e, hora: '10:00' }, { ...e, titulo: 'Final de Física II (2.º llamado)' }]) assert.ok(!esElAgendado(otro, f));
});

test('cada final dice qué llamado es, en la lista y en la agenda', () => {
  const fila = (llamado: number, hora: string | null, aula: string | null, rinde = false) => detalleDelFinal({ llamado, hora, aula }, rinde).replaceAll('\u00a0', ' ');
  assert.equal(fila(2, '08:00:00', 'Aula 3'), '2.º llamado - 08:00 - Aula 3');
  assert.equal(fila(1, '08:00:00', null, true), '1.er llamado - 08:00 - Lo rindo');
  assert.equal(fila(3, null, ''), '3.er llamado - Sin hora');
  // El llamado no se parte entre dos renglones; un aula larga, sí.
  assert.match(detalleDelFinal({ llamado: 2, hora: null, aula: 'Salón de actos' }, false), /^2\.º\u00a0llamado - Sin hora - Salón de actos$/);
  // En la agenda va al final del título: con los que se agregan desde acá no se corta. Los demás siguen en dos renglones.
  for (const llamado of [1, 2, 3, 4]) assert.equal(renglonesDelTitulo(tituloEnAgenda({ materia: 'Operaciones Unitarias en Ingeniería de Alimentos III', llamado })), undefined);
  assert.equal(renglonesDelTitulo('Tercer parcial'), 2);
});

test('cada materia una sola vez, con sus llamados en orden; primero la que se rinde antes', () => {
  const lista = [f('B', '2027-02-04', 3), f('A', '2026-12-10'), f('B', '2026-12-08', 1), f('A', '2026-12-22', 2), f('B', '2026-12-22', 2, null), f('C', '2026-12-08', 1, '07:30')];
  const grupos = porMateria(lista);
  assert.deepEqual(grupos.map((g) => [g.materia, g.finales.map((x) => x.llamado)]), [['C', [1]], ['B', [1, 2, 3]], ['A', [1, 2]]]);
  // No se pierde ni se repite ninguno.
  assert.equal(grupos.flatMap((g) => g.finales).length, lista.length);
  // Escrita de dos formas en el PDF, pero la misma materia de tu plan: va junta.
  assert.equal(porMateria([{ ...f('Física II', '2026-12-08'), materiaId: 'm' }, { ...f('Fisica 2', '2026-12-22', 2), materiaId: 'm' }]).length, 1);
});

test('los niveles: todos los del plan aunque no tengan fechas, las optativas y lo de afuera al final', () => {
  const plan = [{ nivel: 2 }, { nivel: 10 }, { nivel: 1 }, { nivel: 7, optativa: true }, { nivel: 2 }];
  assert.deepEqual(nivelesParaElegir(plan, [{ nivel: 1 }, { nivel: null }]), [1, 2, 10, 'optativas', 'otras']);
  assert.deepEqual(nivelesParaElegir(plan, [{ nivel: 1 }]), [1, 2, 10, 'optativas']);
  assert.deepEqual(['Nivel 5', 'Optativas', 'Otras'], [nivelDe({ nivel: 5 }), nivelDe({ nivel: 5, optativa: true }), nivelDe({})].map(textoNivel));
  // Lo guardado por una versión anterior no trae niveles: una sola lista.
  assert.deepEqual(nivelesParaElegir([], [{}, {}]), ['otras']);
});

test('abre en el nivel donde tenés más materias; sin ninguna, en el primero', () => {
  const niveles = [1, 2, 5, 6, 'optativas'] as const;
  assert.equal(nivelDeArranque(niveles, [{ nivel: 2 }, { nivel: 6 }, { nivel: 6 }]), 6);
  assert.equal(nivelDeArranque(niveles, [{ nivel: 6 }, { nivel: 5 }]), 5);
  assert.equal(nivelDeArranque(niveles, []), 1);
  assert.equal(nivelDeArranque([], []), null);
});

test('el día corto: "Mar 8 dic, 08:00"', () => {
  assert.equal(cuandoCorto(f('A', '2026-12-08')).replace(/\u00a0/g, ' '), 'Mar 8 dic, 08:00');
  assert.equal(cuandoCorto(f('A', '2026-12-09', 1, null)).replace(/\u00a0/g, ' '), 'Mié 9 dic, sin hora');
});
