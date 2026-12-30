/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoDeMateria, clasesDeMisMaterias, clasesParaAgregar, conAvisoDeMateria, conAvisoGeneral, elegirHorarioPublicado, seccionSugerida, SIN_AVISOS, textoAvisoDeMateria, type ClaseOficial } from '../clases-oficiales.ts';

const c = (materia: string, dia: number, inicio: string, seccion: string | null = null): ClaseOficial => ({
  materia, nivel: 3, seccion, dia_semana: dia, hora_inicio: inicio, hora_fin: '23:00', aula: null, tipo_clase: null,
});

test('agrupa por materia y sección, y marca lo que ya está en la agenda', () => {
  const oficiales = [
    c('QUÍMICA ANALÍTICA I', 1, '07:30', 'A'), c('Química Analítica I', 3, '13:30', 'A'),
    c('Química Analítica I', 2, '07:30', 'B'), c('Fisicoquímica I', 1, '10:00'), c('Bioquímica', 2, '08:00'),
  ];
  const mias = [{ id: 'qa1', nombre: 'Química Analítica I' }, { id: 'fq1', nombre: 'Fisicoquímica I' }, { id: 'mic', nombre: 'Microbiología' }];
  const agenda = [{ materia_id: 'fq1', dia_semana: 1, hora_inicio: '10:00:00' }];
  const r = clasesDeMisMaterias(oficiales, mias, agenda);
  assert.deepEqual(r.faltan, ['Microbiología']);
  assert.equal(r.materias.length, 2);
  const qa = r.materias[0];
  assert.deepEqual(qa.secciones.map((s) => [s.seccion, s.clases.length]), [['A', 2], ['B', 1]]);
  assert.equal(seccionSugerida(qa), 'A');
  const fq = r.materias[1];
  assert.equal(fq.secciones[0].seccion, null);
  assert.equal(fq.secciones[0].clases[0].yaEsta, true);
});

test('sugiere la sección que ya tenés cargada', () => {
  const r = clasesDeMisMaterias([c('Física II', 1, '07:00', 'A'), c('Física II', 2, '09:00', 'B')], [{ id: 'f2', nombre: 'Física II' }], [{ materia_id: 'f2', dia_semana: 2, hora_inicio: '09:00' }]);
  assert.equal(seccionSugerida(r.materias[0]), 'B');
});

test('horario publicado: el del plan del estudiante, o uno general, nunca el de otro plan', () => {
  const h2018 = { id: 'a', plan_anio: 2018, publicado_en: '2026-08-01' };
  const h2026 = { id: 'b', plan_anio: 2026, publicado_en: '2026-08-10' };
  const general = { id: 'c', plan_anio: null, publicado_en: '2026-07-01' };
  assert.deepEqual(elegirHorarioPublicado([h2018, h2026], 2018), { horario: h2018, general: false });
  assert.deepEqual(elegirHorarioPublicado([h2018, h2026, general], 2018), { horario: h2018, general: false });
  assert.deepEqual(elegirHorarioPublicado([h2026, general], 2018), { horario: general, general: true });
  assert.equal(elegirHorarioPublicado([h2026], 2018), null);
  assert.equal(elegirHorarioPublicado([h2018, h2026], null), null);
  assert.deepEqual(elegirHorarioPublicado([h2026, general], null), { horario: general, general: true });
});

test('horario publicado: uno general más nuevo reemplaza al viejo del plan', () => {
  const marzo2018 = { id: 'a', plan_anio: 2018, publicado_en: '2026-03-01' };
  const agostoGeneral = { id: 'c', plan_anio: null, publicado_en: '2026-08-01' };
  assert.deepEqual(elegirHorarioPublicado([marzo2018, agostoGeneral], 2018), { horario: agostoGeneral, general: true });
});

test('la materia común ya cargada desde tu otra carrera no se ofrece como nueva', () => {
  const oficiales = [c('QUÍMICA GENERAL I', 1, '08:00', 'A'), c('Química General I', 3, '08:00', 'A'), c('Química General I', 2, '10:00', 'B')];
  const mias = [{ id: 'qg-farmacia', nombre: 'Química General I' }];
  const agenda = [{ materia_id: 'qg-quimica', dia_semana: 1, hora_inicio: '08:00:00' }, { materia_id: 'qg-quimica', dia_semana: 2, hora_inicio: '08:00:00' }, { materia_id: null, dia_semana: 3, hora_inicio: '08:00:00' }];
  const ya = (otras?: Map<string, string>) => clasesDeMisMaterias(oficiales, mias, agenda, otras).materias[0].secciones.map((x) => x.clases.map((k) => k.yaEsta));
  // Solo la del mismo día y la misma hora; la del miércoles sigue siendo nueva.
  assert.deepEqual(ya(new Map([['qg-quimica', 'Química General I']])), [[true, false], [false]]);
  // Otra materia a la misma hora no es la misma clase, y sin saber el nombre tampoco se da por cargada.
  assert.deepEqual(ya(new Map([['qg-quimica', 'Física I']])), [[false, false], [false]]);
  assert.deepEqual(ya(), [[false, false], [false]]);
});

const paraAvisos = () => clasesDeMisMaterias(
  [c('Física II', 1, '07:00', 'A'), c('Física II', 3, '07:00', 'A'), c('Física II', 2, '09:00', 'B'), c('Bioquímica', 4, '08:00'), c('Cálculo II', 5, '10:00')],
  [{ id: 'f2', nombre: 'Física II' }, { id: 'bq', nombre: 'Bioquímica' }, { id: 'c2', nombre: 'Cálculo II' }],
  [{ materia_id: 'f2', dia_semana: 1, hora_inicio: '07:00:00' }],
).materias;
const resumen = (r: ReturnType<typeof clasesParaAgregar>) => r.map((x) => [x.materiaId, x.clase.dia_semana, x.aviso]);

test('sin elegir aviso, las clases se agregan sin aviso, como antes', () => {
  const eleccion = new Map<string, string | null>([['f2', 'A'], ['bq', ''], ['c2', null]]);
  // La del lunes de Física ya está en la agenda y Cálculo está destildada: no van.
  assert.deepEqual(resumen(clasesParaAgregar(paraAvisos(), eleccion, SIN_AVISOS)), [['f2', 3, null], ['bq', 4, null]]);
});

test('el aviso de todas llega a cada clase nueva y el de una materia lo cambia solo ahí', () => {
  const eleccion = new Map<string, string | null>([['f2', 'A'], ['bq', ''], ['c2', '']]);
  let avisos = conAvisoGeneral(SIN_AVISOS, 15);
  assert.deepEqual(resumen(clasesParaAgregar(paraAvisos(), eleccion, avisos)), [['f2', 3, 15], ['bq', 4, 15], ['c2', 5, 15]]);
  avisos = conAvisoDeMateria(avisos, 'bq', 60);
  avisos = conAvisoDeMateria(avisos, 'c2', null); // "No" en una materia también es una elección
  assert.deepEqual(resumen(clasesParaAgregar(paraAvisos(), eleccion, avisos)), [['f2', 3, 15], ['bq', 4, 60], ['c2', 5, null]]);
  // El aviso propio sigue a la materia aunque cambie la sección.
  avisos = conAvisoDeMateria(avisos, 'f2', 10);
  assert.deepEqual(resumen(clasesParaAgregar(paraAvisos(), new Map([['f2', 'B']]), avisos)), [['f2', 2, 10]]);
});

test('cambiar el aviso de todas no pisa el propio; igualarlo al de todas lo vuelve a seguir', () => {
  let avisos = conAvisoDeMateria(conAvisoGeneral(SIN_AVISOS, 15), 'bq', null);
  avisos = conAvisoGeneral(avisos, 30);
  assert.equal(avisoDeMateria(avisos, 'bq'), null);
  assert.equal(avisoDeMateria(avisos, 'f2'), 30);
  avisos = conAvisoGeneral(conAvisoDeMateria(avisos, 'bq', 30), 60);
  assert.equal(avisoDeMateria(avisos, 'bq'), 60);
  assert.equal(SIN_AVISOS.propios.size, 0); // no se modifica el de partida
});

test('la tarjeta no promete aviso para una clase que ya estaba en la agenda', () => {
  const nueva = { yaEsta: false }, estaba = { yaEsta: true };
  assert.deepEqual(textoAvisoDeMateria([nueva, nueva], 15), { texto: 'Te avisamos 15 min antes', nota: null });
  assert.deepEqual(textoAvisoDeMateria([nueva], null), { texto: 'Sin aviso', nota: null });
  assert.deepEqual(textoAvisoDeMateria([estaba, nueva], 15), { texto: 'La nueva: 15 min antes', nota: 'La que ya estaba no cambia' });
  assert.deepEqual(textoAvisoDeMateria([estaba, estaba, nueva, nueva], 60), { texto: 'Las nuevas: 1 hora antes', nota: 'Las que ya estaban no cambian' });
  assert.deepEqual(textoAvisoDeMateria([estaba, nueva], null), { texto: 'La nueva: sin aviso', nota: 'La que ya estaba no cambia' });
  assert.equal(textoAvisoDeMateria([estaba], 15), null);
});
