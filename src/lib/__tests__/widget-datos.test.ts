import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarVista, cuentaDias, leerDiasLibres, leerInstantanea, type InstantaneaWidget } from '../widget-datos.ts';
import { diaLibre, textoDiaLibre, type EventoCalendario } from '../calendario.ts';
import { CALENDARIO_FCQ_2026 } from '../../datos/calendario-fcq.ts';

// Miércoles 16 de diciembre de 2026 (hora local del que corre la prueba).
const en = (h: number, m = 0, dia = 16) => new Date(2026, 11, dia, h, m);
const clase = (dia: number, inicio: string, fin: string, titulo: string, extra: Partial<InstantaneaWidget['clases'][0]> = {}) => ({ dia, inicio, fin, titulo, tipo: '', aula: '', ...extra });

const snap: InstantaneaWidget = {
  guardada: 0,
  clases: [
    clase(3, '14:00', '16:00', 'Fisicoquímica', { tipo: 'Laboratorio', aula: 'Lab. 3' }),
    clase(3, '10:00', '12:00', 'Química Orgánica I', { tipo: 'Teoría', aula: 'Aula 12' }),
    clase(4, '07:30', '09:30', 'Cálculo II'),
  ],
  fechas: [
    { titulo: 'Parcial de Química Analítica', fecha: new Date(2026, 11, 18, 8, 0).toISOString(), sinHora: false },
    { titulo: 'Final de Física I', fecha: new Date(2026, 11, 22, 12, 0, 1).toISOString(), sinHora: true },
  ],
};

test('de mañana: la clase en curso va primero y marcada', () => {
  const v = armarVista(snap, en(10, 30));
  assert.deepEqual(v.hoy.map((c) => [c.titulo, c.enCurso]), [['Química Orgánica I', true], ['Fisicoquímica', false]]);
  assert.equal(v.siguiente, null);
  assert.equal(v.fecha, 'Mié 16 dic');
});

test('una clase que ya terminó no se muestra; la que termina justo ahora tampoco', () => {
  assert.deepEqual(armarVista(snap, en(12, 0)).hoy.map((c) => c.titulo), ['Fisicoquímica']);
  assert.deepEqual(armarVista(snap, en(9, 0)).hoy.map((c) => c.titulo), ['Química Orgánica I', 'Fisicoquímica']);
});

test('sin más clases hoy: se muestra la primera del próximo día con clases', () => {
  const v = armarVista(snap, en(17, 0));
  assert.equal(v.hoy.length, 0);
  assert.equal(v.siguiente?.etiqueta, 'Mañana');
  assert.equal(v.siguiente?.clase.titulo, 'Cálculo II');
});

test('el próximo día con clases puede ser la semana que viene', () => {
  const soloMiercoles: InstantaneaWidget = { ...snap, clases: snap.clases.filter((c) => c.dia === 3) };
  const v = armarVista(soloMiercoles, en(17, 0));
  assert.equal(v.siguiente?.etiqueta, 'Mié');
});

test('próximo examen: cuenta regresiva, día y hora', () => {
  const v = armarVista(snap, en(10, 30));
  assert.deepEqual(v.examen, { titulo: 'Parcial de Química Analítica', dia: 'Vie 18', cuenta: 'En 2 días', hora: '08:00' });
});

test('un examen con hora que ya pasó hoy se saltea; uno sin hora vale todo el día', () => {
  const hoy: InstantaneaWidget = {
    ...snap,
    fechas: [
      { titulo: 'Ya pasó', fecha: en(8, 0).toISOString(), sinHora: false },
      { titulo: 'Sin hora hoy', fecha: en(12, 0).toISOString(), sinHora: true },
    ],
  };
  const v = armarVista(hoy, en(18, 0));
  assert.equal(v.examen?.titulo, 'Sin hora hoy');
  assert.equal(v.examen?.cuenta, 'Hoy');
  assert.equal(v.examen?.hora, '');
  assert.equal(armarVista({ ...hoy, fechas: [hoy.fechas[0]] }, en(18, 0)).examen, null);
});

test('sin instantánea o vacía: se invita a abrir la app', () => {
  assert.equal(armarVista(null, en(10)).vacio, true);
  assert.equal(armarVista({ guardada: 1, clases: [], fechas: [] }, en(10)).vacio, true);
  assert.equal(armarVista(snap, en(10)).vacio, false);
  // Sin clases y con fechas que ya pasaron: tampoco hay nada que mostrar.
  assert.equal(armarVista({ guardada: 1, clases: [], fechas: [snap.fechas[0]] }, en(10, 0, 30)).vacio, true);
});

test('leerInstantanea descarta lo roto', () => {
  assert.equal(leerInstantanea(null), null);
  assert.equal(leerInstantanea('no es json'), null);
  assert.equal(leerInstantanea('{"clases":1}'), null);
  const raro = leerInstantanea(JSON.stringify({ guardada: 5, clases: [{ dia: 1, inicio: 'x', fin: '10:00' }, snap.clases[0]], fechas: [{ fecha: 'nada' }, snap.fechas[0]] }));
  assert.equal(raro?.clases.length, 1);
  assert.equal(raro?.fechas.length, 1);
});

test('cuentaDias', () => {
  assert.deepEqual([0, 1, 5].map(cuentaDias), ['Hoy', 'Mañana', 'En 5 días']);
});

const libre = (categoria: 'feriado' | 'asueto', titulo: string, desde: string, hasta = desde): EventoCalendario => ({ id: desde, anio: Number(desde.slice(0, 4)), semestre: null, categoria, titulo, desde, hasta, detalle: null });
// Los 12 del panel para 2027 (26/12/2026).
const feriados2027 = [
  libre('feriado', 'Año Nuevo', '2027-01-01'), libre('feriado', 'Día de los Héroes', '2027-03-01'), libre('feriado', 'Jueves Santo', '2027-03-25'),
  libre('feriado', 'Viernes Santo', '2027-03-26'), libre('feriado', 'Día del Trabajador', '2027-05-01'), libre('feriado', 'Independencia Nacional', '2027-05-14', '2027-05-15'),
  libre('feriado', 'Paz del Chaco', '2027-06-12'), libre('feriado', 'Jura de la Constitución Nacional', '2027-06-20'), libre('feriado', 'Fundación de Asunción', '2027-08-15'),
  libre('feriado', 'Victoria de Boquerón', '2027-09-29'), libre('feriado', 'Virgen de Caacupé', '2027-12-08'), libre('feriado', 'Navidad', '2027-12-25'),
];
const calendario2026: EventoCalendario[] = CALENDARIO_FCQ_2026.map((f) => ({ ...f, id: f.clave, detalle: f.detalle ?? null }));
const calendario = [...calendario2026, ...feriados2027];
/** Una clase todos los días de la semana, de 08:00 a 10:00. */
const todosLosDias: InstantaneaWidget = { guardada: 0, clases: [1, 2, 3, 4, 5, 6, 7].map((d) => clase(d, '08:00', '10:00', `Clase ${d}`)), fechas: [] };

test('1 de enero de 2027: dice el feriado, no muestra las clases del viernes y saltea al sábado', () => {
  const v = armarVista(todosLosDias, new Date(2027, 0, 1, 7, 0), calendario);
  assert.equal(v.libre, 'Feriado: Año Nuevo');
  assert.deepEqual(v.hoy, []);
  assert.equal(v.fecha, 'Vie 1 ene');
  assert.equal(v.siguiente?.etiqueta, 'Mañana');
  // Con clases solo de lunes a viernes, la próxima es la del lunes.
  const habiles = { ...todosLosDias, clases: todosLosDias.clases.filter((c) => c.dia <= 5) };
  assert.equal(armarVista(habiles, new Date(2027, 0, 1, 7, 0), calendario).siguiente?.etiqueta, 'Lun');
});

test('cambia justo a la medianoche, al entrar y al salir del feriado', () => {
  const v = (d: Date) => armarVista(todosLosDias, d, feriados2027);
  assert.equal(v(new Date(2026, 11, 31, 23, 59, 59)).libre, null);
  assert.equal(v(new Date(2027, 0, 1, 0, 0, 0)).libre, 'Feriado: Año Nuevo');
  assert.equal(v(new Date(2027, 0, 1, 23, 59, 59)).libre, 'Feriado: Año Nuevo');
  const sabado = v(new Date(2027, 0, 2, 0, 0, 0));
  assert.equal(sabado.libre, null);
  assert.deepEqual(sabado.hoy.map((c) => c.titulo), ['Clase 6']);
});

test('la próxima clase nunca cae en feriado o asueto', () => {
  // Jueves 24/12 a la noche: asueto hoy, feriado mañana, así que la próxima es la del sábado.
  const nochebuena = armarVista(todosLosDias, new Date(2026, 11, 24, 20, 0), calendario);
  assert.equal(nochebuena.libre, 'Asueto: Nochebuena');
  assert.equal(nochebuena.siguiente?.etiqueta, 'Sáb');
  // Miércoles 30/12 después de clase: el 31 es asueto y el 1 feriado.
  assert.equal(armarVista(todosLosDias, new Date(2026, 11, 30, 20, 0), calendario).siguiente?.etiqueta, 'Sáb');
  // Clase solo los viernes: 25/12 y 1/1 son feriado, sigue el viernes 8, con el número para no confundir.
  const viernes = { ...todosLosDias, clases: todosLosDias.clases.filter((c) => c.dia === 5) };
  assert.equal(armarVista(viernes, new Date(2026, 11, 18, 20, 0), calendario).siguiente?.etiqueta, 'Vie 8');
  assert.equal(armarVista(viernes, new Date(2027, 0, 1, 9, 0), calendario).siguiente?.etiqueta, 'Vie');
});

test('feriado de más de un día: los dos días, y el siguiente ya no', () => {
  const v = (dia: number) => armarVista(todosLosDias, new Date(2027, 4, dia, 7, 0), feriados2027).libre;
  assert.deepEqual([13, 14, 15, 16].map(v), [null, 'Feriado: Independencia Nacional', 'Feriado: Independencia Nacional', null]);
});

test('todos los días de 2026 y 2027 dicen lo mismo que Inicio', () => {
  let libres = 0;
  for (const f = new Date(2026, 0, 1, 7, 0); f.getFullYear() < 2028; f.setDate(f.getDate() + 1)) {
    const iso = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
    const inicio = diaLibre(calendario, iso);
    const v = armarVista(todosLosDias, f, calendario);
    assert.equal(v.libre, inicio ? textoDiaLibre(inicio) : null, iso);
    assert.equal(v.hoy.length, inicio ? 0 : 1, iso);
    if (inicio) libres++;
  }
  // 2026: 13 días de feriado y 9 de asueto. 2027: 13 de feriado.
  assert.equal(libres, 35);
});

test('un examen en feriado se sigue mostrando', () => {
  const conExamen: InstantaneaWidget = { ...todosLosDias, fechas: [{ titulo: 'Parcial', fecha: new Date(2027, 0, 1, 9, 0).toISOString(), sinHora: false }] };
  const v = armarVista(conExamen, new Date(2027, 0, 1, 7, 0), calendario);
  assert.equal(v.libre, 'Feriado: Año Nuevo');
  assert.deepEqual([v.examen?.titulo, v.examen?.cuenta, v.examen?.hora], ['Parcial', 'Hoy', '09:00']);
});

test('en un feriado sin nada cargado se dice el feriado; sin sesión se sigue invitando a abrir la app', () => {
  const nada: InstantaneaWidget = { guardada: 1, clases: [], fechas: [] };
  const v = armarVista(nada, new Date(2027, 0, 1, 7, 0), calendario);
  assert.equal(v.vacio, false);
  assert.equal(v.libre, 'Feriado: Año Nuevo');
  assert.equal(armarVista(nada, new Date(2027, 0, 2, 7, 0), calendario).vacio, true);
  assert.equal(armarVista(null, new Date(2027, 0, 1, 7, 0), calendario).vacio, true);
});

test('sin calendario guardado, o sin el de ese año, queda el horario de siempre', () => {
  for (const libres of [undefined, [], calendario2026]) {
    const v = armarVista(todosLosDias, new Date(2027, 0, 1, 7, 0), libres);
    assert.equal(v.libre, null);
    assert.deepEqual(v.hoy.map((c) => c.titulo), ['Clase 5']);
  }
});

test('leerDiasLibres: vuelve lo guardado y descarta lo roto y lo que no es feriado ni asueto', () => {
  assert.deepEqual(leerDiasLibres(JSON.stringify(feriados2027)), feriados2027);
  assert.deepEqual(leerDiasLibres(JSON.stringify(calendario2026)).length, 21);
  for (const roto of [null, undefined, '', 'no es json', '{"a":1}', 'null', '[null, 3, {"titulo":"x"}]', '[{"categoria":"feriado","titulo":"x","desde":"hoy","hasta":"2027-01-01"}]']) assert.deepEqual(leerDiasLibres(roto), []);
});
