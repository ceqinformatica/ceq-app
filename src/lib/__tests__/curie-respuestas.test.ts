/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esNoEncontrado } from '../asistente.ts';
import { responderCarrera, responderMateria, SIN_MATERIAS, textoFechasDeMateria, type CarreraPropia, type TipoDeCarrera } from '../curie-respuestas.ts';
import { calcularEstadisticas } from '../estadisticas.ts';
import type { EstadoEstudiante, Materia } from '../progreso.ts';
import { MENSAJE_NO_ENCONTRADO } from '../../../supabase/functions/preguntar-reglamento/validar.ts';

const mat = (id: string, nombre: string, semestre: number, grupoOptativaId: string | null = null): Materia => ({ id, nombre, semestre, grupoOptativaId });
const est = (estado: EstadoEstudiante['estado'], notaFinal: number | null = null): EstadoEstudiante => ({ estado, notaFinal });
const final = (materia_id: string, nota: number | null, llamado: number | null = 1, tipo = 'final') => ({ materia_id, nota, llamado, tipo, cursada_anterior: false });

function carrera(cambios: Partial<CarreraPropia> = {}): CarreraPropia {
  const finalesBrutos = [final('f1', 4), final('q1', 1), final('q1', 3, 2), final('f2', 1), final('c2', null, 1, 'pendiente'), final('eq', 1), final('eq', 1, 2), final('eq', 1, 3)];
  return {
    materias: [
      mat('f1', 'Física I', 1), mat('q1', 'Química General', 1), mat('sem', 'Seminario I', 1), mat('f2', 'Física II', 2), mat('c2', 'Cálculo II', 2), mat('eq', 'Equilibrio', 2),
      mat('ter', 'Termodinámica I', 3), mat('org', 'Química Orgánica', 3), mat('f3', 'Física III', 3), mat('tg', 'Trabajo de Grado', 4), mat('op', 'Portugués', 3, 'g'), mat('op2', 'Inglés', 3, 'g'),
    ],
    grupos: [{ id: 'g', nombre: 'Optativas', cantidadExigida: 1 }],
    prerrequisitos: [
      { materiaId: 'f2', requiereId: 'f1', tipo: 'aprobada' }, { materiaId: 'f3', requiereId: 'f2', tipo: 'firmada' }, { materiaId: 'ter', requiereId: 'f2', tipo: 'aprobada' }, { materiaId: 'ter', requiereId: 'org', tipo: 'firmada' },
      { materiaId: 'tg', requiereId: 'ter', tipo: 'aprobada' },
    ],
    estados: new Map([['f1', est('aprobada', 4)], ['q1', est('aprobada', 3)], ['f2', est('firmada')], ['c2', est('firmada')], ['eq', est('firmada')], ['org', est('cursando')]]),
    finalesBrutos,
    intentos: finalesBrutos.filter((f) => f.nota != null).map((f) => ({ materiaId: f.materia_id, nota: f.nota!, llamado: f.llamado })),
    finalesPendientes: ['c2'],
    unidad: 'materias',
    ...cambios,
  };
}
const dice = (t: TipoDeCarrera, c = carrera(), niveles?: number[]) => responderCarrera(t, c, niveles).texto;

test('"qué examen me falta rendir": las firmadas, con los finales que quedan, y aparte las que hay que recursar', () => {
  const r = responderCarrera('finales_pendientes', carrera());
  assert.equal(r.texto, 'Te falta aprobar el final de 2 materias:\n- Cálculo II: rendiste y esperás la nota\n- Física II: te quedan 2 de 3 finales\n\nEsta ya no la podés rendir sin volver a cursarla, porque tenés 3 aplazos:\n- Equilibrio\n\nAdemás estás cursando 1 materia: el final lo rendís cuando la firmes.');
  assert.equal(r.ir.ruta, '/finales-restantes');
  const sinFinales = carrera({ finalesBrutos: [], intentos: [], estados: new Map([['f1', est('aprobada', 4)], ['f2', est('firmada')]]) });
  assert.match(dice('finales_pendientes', sinFinales), /^Te falta aprobar el final de 1 materia:\n- Física II: te quedan los 3 finales$/);
  const nada = carrera({ finalesBrutos: [], intentos: [], estados: new Map([['f1', est('aprobada', 4)]]) });
  assert.match(dice('finales_pendientes', nada), /^No tenés finales pendientes: no te figura ninguna materia firmada sin aprobar\.$/);
  assert.match(dice('finales_pendientes', carrera(), [3]), /^No tenés finales pendientes del 3\.er semestre/);
});

test('sin materias cargadas lo dice y ofrece importar el extracto, en todas', () => {
  const vacia = carrera({ estados: new Map(), intentos: [], finalesBrutos: [], finalesPendientes: [] });
  for (const t of ['finales_pendientes', 'materias_pendientes', 'por_firmar', 'puedo_cursar', 'materias_cursando', 'aprobadas', 'firmadas', 'notas', 'promedio', 'avance', 'semestre', 'optativas', 'aplazos', 'recursar'] as const) assert.equal(responderCarrera(t, vacia), SIN_MATERIAS, t);
  assert.equal(SIN_MATERIAS.ir.ruta, '/extracto');
});

test('qué falta para recibirse: cuenta lo mismo que Estadísticas y separa por estado', () => {
  const t = dice('materias_pendientes');
  assert.match(t, /^Para recibirte te faltan aprobar 9 materias de 11\./);
  assert.match(t, /Estás cursando 1:\n- Química Orgánica/);
  assert.match(t, /te falta el final de 3:\n- Cálculo II \(esperás la nota\)\n- Equilibrio \(hay que volver a cursarla\)\n- Física II/);
  assert.match(t, /Todavía no cursaste 4:\n- Seminario I \(1\.er\ssemestre\)\n- Física III \(3\.er\ssemestre\)/);
  assert.match(t, /Y te falta aprobar 1 optativa\.$/);
  assert.match(dice('materias_pendientes', carrera(), [3]), /^Te faltan aprobar 3 materias del 3\.er semestre\./);
  assert.match(dice('materias_pendientes', carrera(), [9]), /no tiene materias del 9\.º semestre/);
  const todo = carrera({ finalesBrutos: [], intentos: [], estados: new Map(carrera().materias.map((m) => [m.id, est('aprobada', 3)])) });
  assert.match(dice('materias_pendientes', todo), /No te falta ninguna materia/);
});

test('qué puedo cursar: por correlativas, sin las que ya llevás', () => {
  const t = dice('puedo_cursar');
  assert.match(t, /hoy podés cursar 2 materias:\n- Seminario I \(1\.er\ssemestre\)\n- Física III \(3\.er\ssemestre\)/);
  assert.doesNotMatch(t, /Termodinámica|Química Orgánica|Trabajo/);
  assert.match(t, /También tenés 2 optativas habilitadas\./);
});

test('promedio, notas, avance, aprobadas, firmadas, aplazos, optativas y semestre', () => {
  assert.equal(dice('promedio'), 'Tu promedio es 1,71 contando los aplazos, y 3,5 sin contarlos.');
  assert.match(dice('notas'), /de 2 materias aprobadas:\n- Química General: 3\n- Física I: 4/);
  assert.match(dice('avance'), /^Llevás 18,2 % de la carrera: aprobaste 2 de 11 materias\. Ahora estás cursando 1 y tenés 3 firmadas sin el final\./);
  assert.match(dice('aprobadas'), /^Aprobaste 2 materias de las 11/);
  assert.match(dice('firmadas'), /^Tenés 3 materias firmadas/);
  assert.match(dice('aplazos'), /^Te figuran 5 aplazos en total:\n- Química General: 1 \(ya la aprobaste\)\n- Equilibrio: 3\n- Física II: 1/);
  assert.match(dice('recursar'), /volver a cursar 1 materia, porque tiene 3 aplazos:\n- Equilibrio/);
  assert.match(dice('optativas'), /^Optativas: aprobaste 0 de las 1 que pide el plan\.\n\nPor las correlativas, hoy podés cursar:\n- Portugués\n- Inglés/);
  assert.match(dice('semestre'), /cursando materias del 3\.er semestre de la malla\. Lo primero que te queda por aprobar es del 1\.er semestre/);
  assert.match(dice('por_firmar'), /^Te falta firmar 1 materia que estás cursando:\n- Química Orgánica/);
  assert.match(dice('materias_cursando'), /^Estás cursando 1 materia:\n- Química Orgánica\n\nFirmadas con el final pendiente:/);
});

test('una lista larga se corta y dice cuántas quedan', () => {
  const muchas = Array.from({ length: 40 }, (_, i) => mat(`m${i}`, `Materia ${String(i).padStart(2, '0')}`, 1));
  const c = carrera({ materias: muchas, grupos: [], prerrequisitos: [], finalesBrutos: [], intentos: [], finalesPendientes: [], estados: new Map(muchas.map((m) => [m.id, est('firmada')])) });
  const t = dice('finales_pendientes', c);
  assert.match(t, /de 40 materias:/);
  assert.match(t, /\n- y 28 más/);
});

test('una materia puntual: rendir, cursar, qué falta, nota, finales y qué habilita', () => {
  const c = carrera();
  const r = (accion: Parameters<typeof responderMateria>[0], id: string) => responderMateria(accion, c.materias.filter((m) => m.id === id), c).texto;
  assert.match(r('rendir', 'f2'), /^Sí: ya podés rendir Física II, porque la tenés firmada y te quedan 2 de 3 finales\./);
  assert.match(r('requisitos_rendir', 'f2'), /^No te falta nada: ya podés rendir Física II/);
  assert.match(r('rendir', 'c2'), /esperando la nota/);
  assert.match(r('rendir', 'eq'), /tenés que volver a cursarla/);
  assert.match(r('rendir', 'org'), /^Todavía no: estás cursando Química Orgánica/);
  assert.equal(r('rendir', 'f1'), 'Ya aprobaste Física I con 4.');
  assert.match(r('rendir', 'ter'), /te figura sin cursar[\s\S]*para cursarla te falta:\n- aprobar Física II \(la tenés firmada\)\n- firmar Química Orgánica \(la tenés cursando\)/);
  assert.match(r('rendir', 'sem'), /no tiene final/);
  assert.match(r('cursar', 'f3'), /^Sí: por las correlativas ya podés cursar Física III/);
  assert.match(r('cursar', 'tg'), /^Todavía no\. Para cursar Trabajo de Grado te falta:\n- aprobar Termodinámica I$/);
  assert.match(r('requisitos_cursar', 'tg'), /^Para cursar Trabajo de Grado te falta:/);
  assert.match(r('cursar', 'f2'), /ya la tenés firmada/);
  assert.match(r('habilita', 'f2'), /Ya las podés cursar o ya las cursaste:\n- Física III[\s\S]*esperan otras materias:\n- Termodinámica I/);
  assert.match(r('habilita', 'tg'), /Ninguna materia/);
  assert.equal(r('nota', 'q1'), 'Aprobaste Química General con 3.');
  assert.match(r('nota', 'f2'), /Todavía no aprobaste Física II, y te figura 1 aplazo/);
  assert.equal(r('finales', 'f2'), 'Física II: te quedan 2 de 3 finales.');
  assert.match(r('estado', 'org'), /cursando: todavía no la firmaste/);
  assert.equal(responderMateria('estado', c.materias.filter((m) => m.id === 'f2'), c).ir.ruta, '/materia/f2');
  const varias = responderMateria('estado', c.materias.filter((m) => m.nombre.startsWith('Física')), c);
  assert.equal(varias.texto.split('\n\n').length, 3);
  assert.match(responderMateria('estado', c.materias.slice(0, 6), c).texto, /^¿De cuál me hablás\?/);
});

test('fechas de una materia: si no hay ninguna, null (se busca en los textos)', () => {
  assert.equal(textoFechasDeMateria('Física III', [], []), null);
  assert.match(textoFechasDeMateria('Física III', [], ['1.er llamado: lunes 8 de febrero'])!, /^Finales publicados de Física III:\n- 1\.er llamado/);
});

test('se reconoce el mensaje fijo de "no encontré" de la función', () => {
  assert.equal(esNoEncontrado(MENSAJE_NO_ENCONTRADO), true);
  assert.equal(esNoEncontrado('Podés rendir hasta tres veces [1].'), false);
  assert.equal(esNoEncontrado(null), false);
});

test('un seminario no tiene finales, se pregunte como se pregunte', () => {
  const c = carrera();
  for (const a of ['finales', 'rendir', 'requisitos_rendir'] as const) assert.match(responderMateria(a, c.materias.filter((m) => m.id === 'sem'), c).texto, /^Seminario I no tiene final/, a);
  const firmado = carrera({ estados: new Map([['sem', est('firmada')]]) });
  for (const t of ['firmadas', 'materias_cursando', 'materias_pendientes'] as const) assert.match(dice(t, firmado), /- Seminario I \(los seminarios no tienen final\)/, t);
  // Finales pendientes y avance dicen lo mismo: está firmado, no aprobado, y no le falta ningún final.
  assert.match(dice('finales_pendientes', firmado), /Además firmaste este seminario y te falta que figure aprobado \(no llevan final\):\n- Seminario I$/);
  assert.match(dice('avance', firmado), /tenés 1 seminario firmado sin aprobar/);
  assert.doesNotMatch(dice('avance', firmado), /sin el final/);
});

test('optativas: una de más en un grupo no tapa la que falta en otro, y solo se ofrecen las de grupos sin completar', () => {
  const c = carrera({
    grupos: [{ id: 'g', nombre: 'Idiomas', cantidadExigida: 1 }, { id: 'h', nombre: 'Gestión', cantidadExigida: 2 }],
    materias: [...carrera().materias, mat('ge1', 'Calidad', 4, 'h'), mat('ge2', 'Proyectos', 4, 'h'), mat('op3', 'Guaraní', 3, 'g')],
    estados: new Map([...carrera().estados, ['op', est('aprobada', 4)], ['op2', est('aprobada', 4)], ['ge1', est('aprobada', 3)]]),
  });
  assert.match(dice('materias_pendientes', c), /Y de las optativas te falta aprobar 1 de Gestión\.$/);
  assert.match(dice('puedo_cursar', c), /También tenés 1 optativa habilitada\./);
  const t = dice('optativas', c);
  assert.match(t, /Idiomas: completo\. Aprobaste 2 y el plan pide 1\.\nGestión: aprobaste 1 de las 2/);
  assert.match(t, /hoy podés cursar:\n- Proyectos \(Gestión\)$/);
});

test('usar los 3 finales sin 3 aplazos no obliga a volver a cursar: se dice lo mismo que en Finales', () => {
  const fb = [final('f2', 1), final('f2', null, 2), final('f2', 1, 3)];
  const c = carrera({ finalesBrutos: fb, intentos: [], finalesPendientes: [], estados: new Map([['f1', est('aprobada', 4)], ['f2', est('firmada')]]) });
  const una = (a: Parameters<typeof responderMateria>[0]) => responderMateria(a, c.materias.filter((m) => m.id === 'f2'), c).texto;
  for (const a of ['rendir', 'finales', 'estado', 'cursar'] as const) {
    assert.match(una(a), /^Usaste los 3 finales de Física II\. .*Secretaría Académica\.$/, a);
    assert.doesNotMatch(una(a), /volver a cursar/, a);
  }
  assert.match(dice('finales_pendientes', c), /^No tenés finales para rendir ahora\.\n\nEn esta ya usaste los 3 finales\./);
  assert.match(dice('recursar', c), /no tenés ninguna materia para volver a cursar/);
  assert.match(dice('firmadas', c), /- Física II \(usaste los 3 finales\)/);
});

test('con 3 aplazos, las listas de firmadas avisan que hay que volver a cursarla', () => {
  for (const t of ['firmadas', 'materias_cursando', 'materias_pendientes'] as const) assert.match(dice(t), /- Equilibrio \(hay que volver a cursarla\)/, t);
});

test('una firma de hace varios semestres no se da por vigente', () => {
  const fb = [{ ...final('f2', 1), periodo: '2020-1' }, { ...final('f2', 1, 2), periodo: '2020-2' }];
  const c = carrera({ finalesBrutos: fb, intentos: [], finalesPendientes: [], estados: new Map([['f1', est('aprobada', 4)], ['f2', est('firmada')]]) });
  const t = responderMateria('rendir', c.materias.filter((m) => m.id === 'f2'), c).texto;
  assert.doesNotMatch(t, /^Sí/);
  assert.match(t, /la firma puede haber vencido: confirmalo en Secretaría Académica\.$/);
  assert.match(dice('finales_pendientes', c), /- Física II: te queda 1 de 3 finales, pero confirmá si la firma sigue vigente/);
  assert.match(dice('firmadas', c), /- Física II \(confirmá si la firma sigue vigente\)/);
});

test('con un semestre pedido, cada respuesta es de ese semestre y lo dice', () => {
  assert.equal(dice('materias_cursando', carrera(), [3, 4]), 'Tus materias del 3.er y 4.º semestre:\n- Física III: sin cursar\n- Química Orgánica: cursando\n- Termodinámica I: sin cursar\n- Trabajo de Grado: sin cursar');
  assert.equal(dice('promedio', carrera(), [1]), 'Tu promedio en las materias obligatorias del 1.er semestre es 2,67 contando los aplazos, y 3,5 sin contarlos.');
  assert.match(dice('promedio', carrera(), [4]), /^Todavía no puedo sacar tu promedio del 4\.º semestre/);
  assert.equal(dice('avance', carrera(), [2]), 'Aprobaste 0 de las 3 materias obligatorias del 2.º semestre. Además tenés 3 firmadas.');
  assert.match(dice('aplazos', carrera(), [1]), /^Te figura 1 aplazo del 1\.er semestre:\n- Química General: 1/);
  assert.equal(dice('aplazos', carrera(), [4]), 'No te figura ningún aplazo cargado del 4.º semestre.');
  assert.match(dice('recursar', carrera(), [1]), /ninguna materia del 1\.er semestre para volver a cursar/);
  for (const t of ['finales_pendientes', 'materias_pendientes', 'por_firmar', 'puedo_cursar', 'materias_cursando', 'aprobadas', 'firmadas', 'notas', 'promedio', 'avance', 'aplazos', 'recursar'] as const) {
    assert.match(dice(t, carrera(), [2]), /del 2\.º semestre/, t);
    assert.equal(dice(t, carrera(), [9]), 'Tu plan no tiene materias del 9.º semestre.', t);
  }
});

test('el promedio de un semestre es el mismo que el de Estadísticas: sin optativas y sin pesar por créditos', () => {
  const m = (id: string, semestre: number, creditos: number, g: string | null = null): Materia => ({ id, nombre: `Materia ${id}`, semestre, grupoOptativaId: g, creditos });
  const materias = [m('a', 5, 6), m('b', 5, 2), m('o1', 5, 4, 'g'), m('o2', 5, 4, 'g'), m('c', 6, 5)];
  const notas: [string, number][] = [['a', 1], ['a', 1], ['a', 2], ['b', 3], ['o1', 5], ['o2', 4], ['c', 5]];
  const c = carrera({
    materias, prerrequisitos: [], finalesPendientes: [], unidad: 'creditos',
    estados: new Map([['a', est('aprobada', 2)], ['b', est('aprobada', 3)], ['o1', est('aprobada', 5)], ['o2', est('aprobada', 4)], ['c', est('aprobada', 5)]]),
    finalesBrutos: notas.map(([id, n], i) => final(id, n, (i % 3) + 1)), intentos: notas.map(([materiaId, nota], i) => ({ materiaId, nota, llamado: (i % 3) + 1 })),
  });
  const e = calcularEstadisticas(c.materias, c.grupos, c.estados, c.intentos, c.unidad).porNivel.find((n) => n.nivel === 5)!;
  assert.equal(e.promedioConAplazos, 1.75);
  assert.equal(dice('promedio', c, [5]), 'Tu promedio en las materias obligatorias del 5.º semestre es 1,75 contando los aplazos, y 2,5 sin contarlos.');
  assert.match(dice('optativas', c, [5]), /^En toda la carrera, no solo en ese semestre:/);
});

test('un seminario firmado no tiene "el final pendiente"', () => {
  const c = carrera({ estados: new Map([['sem', est('firmada')], ['f1', est('aprobada', 4)]]) });
  for (const t of ['materias_cursando', 'firmadas', 'materias_pendientes'] as const) assert.doesNotMatch(dice(t, c), /final pendiente|te falta el final/, t);
});

test('lo que no se guarda por fecha lo dice y contesta el total', () => {
  assert.match(responderCarrera('aprobadas', carrera(), undefined, true).texto, /^No lo puedo separar por fecha, así que te digo el total\.\n\nAprobaste 2 materias/);
});

test('un seminario cursando o aprobado tampoco promete firma, final ni nota', () => {
  const c = (e: EstadoEstudiante['estado']) => carrera({ estados: new Map([['sem', est(e)], ['f1', est('aprobada', 4)]]) });
  const r = (a: Parameters<typeof responderMateria>[0], e: EstadoEstudiante['estado']) => responderMateria(a, c(e).materias.filter((m) => m.id === 'sem'), c(e)).texto;
  assert.doesNotMatch(r('estado', 'cursando'), /todavía no la firmaste/);
  assert.doesNotMatch(r('nota', 'aprobada'), /no tiene la nota cargada/);
});
