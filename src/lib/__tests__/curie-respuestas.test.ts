/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esNoEncontrado } from '../asistente.ts';
import { responderCarrera, responderMateria, SIN_MATERIAS, textoFechasDeMateria, type CarreraPropia, type TipoDeCarrera } from '../curie-respuestas.ts';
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
  assert.equal(r.texto, 'Te falta aprobar el final de 2 materias:\n- Cálculo II: rendiste y esperás la nota\n- Física II: te quedan 2 de 3 finales\n\nEsta ya no la podés rendir sin volver a cursarla, porque usaste los 3 finales:\n- Equilibrio\n\nAdemás estás cursando 1 materia: el final lo rendís cuando la firmes.');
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
  assert.match(t, /te falta el final de 3:\n- Cálculo II\n- Equilibrio \(hay que volver a cursarla\)\n- Física II/);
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
  assert.match(dice('recursar'), /volver a cursar 1 materia, porque usaste los 3 finales:\n- Equilibrio/);
  assert.match(dice('optativas'), /^Optativas: aprobaste 0 de las 1 que pide el plan\.\n\nPor las correlativas, hoy podés cursar:\n- Portugués\n- Inglés/);
  assert.match(dice('semestre'), /cursando materias del 3\.er semestre de la malla\. Lo primero que te queda por aprobar es del 1\.er semestre/);
  assert.match(dice('por_firmar'), /^Te falta firmar 1 materia que estás cursando:\n- Química Orgánica/);
  assert.match(dice('materias_cursando'), /^Estás cursando 1 materia:\n- Química Orgánica\n\nFirmadas, con el final pendiente:/);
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
  assert.match(r('requisitos_rendir', 'f2'), /^Nada más: ya podés rendir Física II/);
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
