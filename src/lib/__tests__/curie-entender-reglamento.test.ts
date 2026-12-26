/// <reference types="node" />
/**
 * Preguntas de reglamento que se parecen a una personal ("cuántas oportunidades tengo para rendir", "puedo cursar y
 * trabajar"). Salieron de la auditoría: se escribieron para medir el entendedor, no para ajustarlo. Una respuesta
 * personal equivocada es peor que un "no encontré", así que ninguna puede salir como personal en ninguno de los 14 planes.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buscarMateria, entender, entenderRepregunta, type Intencion } from '../curie-entender.ts';

type Fila = [number, string];
const carpeta = new URL('../../../supabase/datos-fcq/', import.meta.url);
const PLANES = readdirSync(carpeta).filter((f) => /^[A-Z]+-20\d\d\.json$/.test(f)).map((f) => {
  const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8')) as { materias: Fila[]; optativas?: { materias?: Fila[] } };
  return { plan: f, materias: [...new Set([...p.materias, ...(p.optativas?.materias ?? [])].map((m) => m[1]))].map((nombre) => ({ nombre })) };
});
const IQ = PLANES.find((p) => p.plan === 'IQ-2018.json')!.materias;
const nombres = (d: string, plan = IQ) => buscarMateria(d, plan).map((m) => m.nombre);
/** Lo que haría la app con esa pregunta en ese plan. */
const que = (i: Intencion | null, plan = IQ) => (!i ? 'no' : i.tipo !== 'materia' ? i.tipo : nombres(i.dicha, plan).length ? `materia:${i.accion.replace(/_.*/, '')}` : 'no');

const REGLAMENTO = [
  'cuantos intentos tengo por materia', 'cuantas chances tengo de aprobar', 'cuantos finales tengo derecho a rendir', 'que tengo que hacer para firmar', 'que tengo que hacer para aprobar un final', 'que tengo que hacer para cursar', 'que debo hacer para rendir', 'que debo hacer para recibirme',
  'que debo aprobar para firmar', 'cuanto debo sacar en el final', 'cuanto tengo que sacar en el final', 'cuanto tengo que tener para firmar', 'cuanto tengo que tener de promedio', 'que promedio tengo que tener', 'que nota tengo que tener para aprobar', 'que nota debo tener',
  'con que nota apruebo', 'con cuanto se aprueba', 'con que promedio firmo', 'cuando firmo una materia', 'como firmo una materia', 'como apruebo una materia', 'cuando apruebo una materia', 'cuando puedo rendir',
  'cuantos finales puedo rendir', 'cuantas materias puedo cursar', 'cuantas materias puedo llevar juntas', 'cuantas optativas puedo cursar', 'cuantas optativas tengo que hacer', 'cuantas optativas debo cursar', 'tengo que cursar las optativas', 'debo hacer optativas',
  'puedo rendir sin firma', 'puedo rendir sin firmar', 'puedo cursar sin firmar la anterior', 'que finales puedo rendir sin firma', 'puedo rendir un final sin cursar', 'puedo aprobar sin rendir final', 'puedo firmar sin rendir parcial', 'puedo firmar con un parcial',
  'puedo recursar una materia', 'cuantas veces puedo recursar', 'tengo que recursar si me aplazan', 'cuando tengo que recursar', 'si tengo tres aplazos que hago', 'que pasa con mis aplazos', 'mis aplazos cuentan para el promedio', 'mi promedio cuenta los aplazos',
  'mi promedio incluye optativas', 'mi firma vence', 'mis firmas vencen', 'cuanto dura mi firma', 'mi final es oral', 'mi examen es escrito', 'mi parcial vale para la firma', 'mis parciales cuentan para el final',
  'mi nota de parcial cuenta para el final', 'mi nota final como se saca', 'tengo derecho a revision', 'tengo derecho a ver mi examen', 'tengo que avisar que rindo', 'tengo que anotarme para rendir', 'debo anotarme al final', 'debo inscribirme a cada final',
  'tengo que matricularme cada semestre', 'puedo matricularme en marzo', 'puedo anotarme tarde', 'puedo rendir dos materias el mismo dia', 'puedo rendir en febrero', 'puedo rendir de vuelta', 'puedo rendir el final otra vez', 'puedo dar el final en el primer llamado',
  'puedo dar final sin parciales', 'puedo elegir el llamado', 'en que llamado puedo rendir', 'en cual llamado debo rendir', 'que llamado me conviene', 'hasta que nota tengo aplazo', 'cuando tengo aplazo', 'con que nota tengo aplazo',
  'que es tener aplazo', 'que gano si apruebo todo', 'cuanto tengo para rendir el final', 'cuantos años tengo para recibirme', 'cuantos semestres tengo para terminar la carrera', 'cuantos dias tengo para reclamar una nota', 'cuanto tiempo tengo para terminar', 'que tengo que rendir para entrar',
  'que examenes tengo que rendir para ingresar', 'que tengo que llevar al final', 'que debo llevar para rendir', 'que tengo que tener para rendir', 'que tengo que presentar para rendir', 'que materias tengo que tener para la pasantia', 'que materias tengo que aprobar para pasar de año', 'cuantas materias tengo que aprobar por año',
  'cuantas materias tengo que aprobar para seguir', 'cuantas materias debo tener firmadas para el tfg', 'cuantas clases tengo que ir', 'a cuantas clases puedo faltar', 'tengo que ir a clase los sabados', 'tengo clases en semana santa', 'tengo clases en feriado', 'hay clase mañana',
  'puedo ir a otra clase', 'puedo cambiar de horario', 'puedo hacer dos carreras', 'puedo hacer la carrera en menos tiempo', 'puedo terminar la carrera antes', 'cuando me recibo que necesito', 'cuando termino la carrera que titulo tengo', 'que titulo tengo al terminar',
  'que hago cuando apruebo todo', 'que hago despues de aprobar todo', 'puedo rendir con otra carrera', 'puedo cursar en otra sede', 'puedo cursar de oyente', 'puedo ser ayudante', 'puedo pedir mis notas', 'puedo ver mi parcial',
  'puedo ver mis notas en la web', 'puedo mejorar mi nota', 'puedo subir mi promedio', 'como subo mi promedio', 'como mejoro mi nota', 'cual es el promedio de la carrera', 'cual es el horario de clases', 'cual es el horario de examenes',
  'que dia son los finales', 'cuando son mis vacaciones', 'cuando me dan la nota', 'cuando me dan mi titulo', 'quien me firma la materia', 'quien me toma el final', 'donde tengo clase', 'donde rindo',
  'me pueden aplazar por copiar', 'me pueden sacar la firma', 'me dejan rendir con el carnet vencido', 'me sirve la firma del año pasado', 'me vale la firma si me cambio', 'me conviene rendir ahora', 'que materia me conviene cursar', 'que materias son dificiles',
  'que optativa es mas facil', 'cual es la materia mas dificil', 'cuantos creditos tiene mi carrera', 'cuantos años dura mi carrera', 'cuantas materias tiene mi carrera', 'que materias tiene mi carrera', 'que materias hay en mi carrera', 'cuantas optativas pide mi carrera',
  'que examen final es mas dificil', 'cuando rindo que me piden', 'cuando rindo que llevo', 'que llevo al examen', 'que llevo cuando rindo', 'si rindo mal pierdo la firma', 'si no rindo pierdo la firma', 'si debo una materia puedo cursar',
  'debo rendir para cursar la siguiente', 'debo tener firma para rendir', 'debo aprobar todo para recibirme', 'tengo que aprobar todos los finales', 'tengo que rendir todos los finales', 'tengo que tener todas las materias para recibirme', 'puedo cursar y trabajar', 'puedo cursar con trabajo',
  'puedo rendir con el celular', 'puedo rendir oral', 'puedo rendir escrito', 'puedo rendir en ingles', 'puedo rendir en guarani', 'puedo cursar en portugues', 'puedo rendir con ayuda', 'puedo rendir con calculadora',
  'puedo rendir la practica', 'puedo cursar la practica en otra empresa', 'puedo cursar en la industria', 'puedo rendir en el laboratorio', 'puedo cursar solo el laboratorio', 'puedo hacer el proyecto con un amigo', 'puedo hacer un proyecto propio', 'puedo hacer el trabajo en grupo',
  'puedo cursar de noche por salud', 'puedo rendir por salud', 'puedo cursar con mi hijo por salud', 'puedo cursar por mi trabajo', 'puedo rendir en otra fecha por trabajo', 'puedo cursar una materia de alimentos', 'puedo cursar una de farmacia', 'puedo cursar materias de nutricion',
  'puedo rendir materias generales', 'puedo cursar lo basico primero', 'que necesito para rendir la oral', 'que necesito para la practica', 'que necesito para cursar la especialidad', 'ya aprobe la parte oral', 'ya aprobe el ingreso', 'ya aprobe la practica del laboratorio',
  'ya firme el control', 'ya firme el proyecto', 'ya firme la planilla de datos', 'cuando es el examen de ingles para la beca', 'cuando es la evaluacion oral', 'cuando es el examen de salud', 'cuando rindo la practica', 'puedo cursar por internet datos',
  'que nota tengo en el trabajo practico', 'que nota saque en la practica', 'como estoy en el sistema', 'como estoy de salud', 'me falta rendir la parte escrita', 'me falta rendir la parte general', 'me falta firmar la planilla', 'puedo rendir tecnico',
  'puedo cursar gestion de la empresa', 'puedo cursar calidad de vida', 'cuantas chances tengo si me aplazo', 'tengo chance de rendir si no firme', 'con que nota paso', 'con cuanto porcentaje firmo una materia', 'debo presentar cedula para rendir', 'tengo que pagar para rendir el final',
  'puedo rendir el final si tengo una sola falta', 'puedo rendir despues de la fecha', 'puedo rendir en grupo', 'puedo rendir de noche', 'puedo rendir con otro profesor', 'puedo rendir por escrito', 'puedo cursar de noche', 'puedo cursar en verano',
  'puedo cursar con trabajo de noche', 'puedo cursar como oyente', 'puedo cursar materias de otra carrera', 'puedo cursar por mi cuenta', 'puedo cursar embarazada', 'que materias puedo cursar si no apruebo', 'que materias puedo rendir en el semestre opuesto', 'cuantas materias puedo rendir en un llamado',
  'cuantas optativas puedo cursar por semestre', 'tengo que hacer todas las optativas', 'tengo que aprobar todo para recibirme', 'tengo que firmar para rendir', 'debo firmar el laboratorio para rendir', 'debo aprobar el laboratorio para firmar', 'que nota debo sacar para firmar', 'que debo hacer si me aplazan',
  'que tengo que hacer si no firmo', 'que tengo que llevar el dia del final', 'cuando tengo que recursar una materia', 'cuando debo recursar', 'tengo que recursar si me aplazan tres veces', 'si me aplazan tengo que recursar', 'cuando puedo rendir un final', 'cuando puedo volver a rendir',
  'cada cuanto puedo rendir', 'en que llamado me conviene rendir', 'en que fecha puedo rendir', 'a donde voy para rendir', 'mi firma sirve para el otro semestre', 'mi firma vale para el opuesto', 'mi nota de laboratorio vale para el final', 'como se promedian mis parciales',
  'puedo ver mi examen corregido', 'puedo pedir mi examen', 'me pueden aplazar por faltar', 'me dan la firma si falto', 'me dejan rendir sin cedula', 'puedo rendir con carnet vencido', 'que materias se rinden oral', 'que finales son escritos',
  'cuantos finales por dia puedo rendir', 'cuantas horas tengo para hacer el examen', 'cuantos ejercicios tiene el final', 'que porcentaje vale mi firma en el final', 'que promedio tengo que tener para ayudante de catedra', 'mi promedio influye en la beca', 'puedo subir mi promedio rindiendo de nuevo', 'puedo renunciar a mi nota',
  'puedo rendir para subir nota', 'puedo dejar una materia', 'que pasa si dejo de cursar', 'puedo congelar la carrera', 'puedo retomar la carrera', 'puedo hacer el trabajo en casa', 'puedo hacer practica en una empresa', 'puedo hacer la pasantia afuera',
  'tengo proyecto que presentar para rendir', 'puedo rendir con salud delicada', 'puedo cursar gestion ambiental en otra universidad', 'puedo rendir temas de calidad', 'puedo rendir con seguridad que apruebo', 'puedo hacer control de asistencia', 'puedo rendir sin recursos', 'puedo rendir por sistema',
  'puedo cursar segun el plan nuevo', 'necesito tener todo firmado para rendir', 'necesito las correlativas para rendir', 'cuantas correlativas tengo que tener', 'cuantas materias tengo que tener aprobadas para la pasantia', 'cuantas materias necesito para egresar', 'cuantos creditos tengo que hacer', 'que semestre tengo que terminar para la pasantia',
  'el que debe finales puede cursar', 'mi amigo rinde el lunes fisica 1', 'mi hermana me pregunta que materias puede cursar', 'que pasa el lunes si es feriado', 'hay examen el viernes santo', 'que clases hay los sabados', 'rinde igual si llega tarde',
];

const PERSONALES: Record<string, string[]> = {
  'finales_pendientes': [
    'q finales m quedan', 'me faltan finales?', 'que finales tengo que rendir', 'cuales finales debo', 'cuantos examenes me quedan para rendir', 'que me queda x rendir', 'que materias me falta rendir el final', 'mis finales',
    'mis finales que faltan', 'que tengo pendiente para rendir', 'que finales puedo rendir ahora', 'que me toca rendir', 'que finales me estan faltando', 'decime los finales que tengo que rendir', 'me quedo algun final sin rendir?', 'que examenes debo todavia',
    'qe materias me falta rendir el final',
  ],
  'materias_pendientes': [
    'que materias tengo que cursar', 'que me falta para recibirme de ingeniera', 'cuantas materias tengo pendientes', 'que materias debo todavia', 'cuales materias me faltan aprobar', 'cuanto me falta para terminar la carrera', 'que materias me quedan del 6to semestre', 'que me esta faltando para recibirme',
    'cuantas materias me faltan para ser ingeniera quimica', 'que materias me faltan para completar la carrera', 'cuantas me faltan',
  ],
  'por_firmar': [
    'que materias me quedan por firmar', 'que materias no firme',
  ],
  'puedo_cursar': [
    'que materias puedo cursar el semestre que viene', 'cuales materias puedo cursar', 'a que materias me puedo inscribir', 'que materias tengo para cursar', 'a cuales materias me puedo anotar', 'que materias se me habilitan',
  ],
  'proximo_examen': [
    'cuando tengo el proximo parcial', 'que dia tengo examen', 'mis proximos examenes', 'cuando me toca el proximo parcial',
  ],
  'clases': [
    'que clases tengo el jueves', 'tengo clases mañana?', 'tengo algo el jueves?', 'que hay mañana en mi horario',
  ],
  'materias_cursando': [
    'que materias estoy cursando ahora', 'cuantas materias curso', 'que materias estoy llevando',
  ],
  'aprobadas': [
    'cuantas materias tengo aprobadas', 'cuales aprobe', 'que materias ya tengo aprobadas', 'cuantos finales aprobe',
  ],
  'firmadas': [
    'cuantas tengo firmadas', 'cuales son mis materias firmadas', 'cuales son mis materias firmadas',
  ],
  'notas': [
    'que notas tengo en mis materias', 'quiero ver las notas que tengo',
  ],
  'promedio': [
    'que promedio llevo', 'cual es mi promedio actual', 'cuanto es mi promedio general',
  ],
  'avance': [
    'cuanto llevo de carrera', 'cuanto avance llevo', 'cuanto llevo hecho de la carrera',
  ],
  'aplazos': [
    'cuantos aplazos tengo en total', 'cuantas veces me aplazaron',
  ],
  'recursar': [
    'que tengo que recursar', 'que materias me toca recursar',
  ],
  'materia:rendir': [
    'puedo rendir balance de masa', 'puedo rendir microbiologia', 'puedo rendir el final de quimica organica', 'ya puedo dar fisica 2', 'puedo rendir el final de reactores', 'estoy habilitada para rendir quimica organica 1',
  ],
  'materia:cursar': [
    'puedo cursar simulacion y optimizacion de procesos', 'puedo cursar electrotecnia', 'puedo cursar trabajo de grado',
  ],
  'materia:requisitos': [
    'que me falta para cursar diseño de reactores', 'que me falta para rendir termodinamica 1', 'que necesito para cursar la tesis', 'que me falta para rendir termo 2',
  ],
  'materia:habilita': [
    'que me habilita fisicoquimica', 'que me abre termodinamica 2', 'que materias me habilita fisica 2',
  ],
  'materia:nota': [
    'cuanto saque en ecuaciones diferenciales', 'que nota saque en guarani', 'cuanto me saque en fisica 1',
  ],
  'materia:estado': [
    'ya aprobe estadistica', 'firme fisica 3?', 'ya firme calculo 2?',
  ],
  'materia:finales': [
    'cuantas chances me quedan en fisica 3', 'cuantas chances me quedan en termo 1',
  ],
  'materia:cuando': [
    'cuando rindo termodinamica 1', 'cuando rindo termo 1',
  ],
  'optativas': [
    'que optativas me quedan por hacer',
  ],
};

test('ninguna pregunta de reglamento se contesta con las materias de la persona, en ninguno de los planes', () => {
  assert.equal(PLANES.length, 14);
  for (const f of REGLAMENTO) for (const p of PLANES) assert.equal(que(entender(f), p.materias), 'no', `${p.plan}: ${f}`);
});

test('las que sí son personales se siguen entendiendo', () => {
  for (const [esperado, frases] of Object.entries(PERSONALES)) for (const f of frases) assert.equal(que(entender(f)), esperado, f);
});

test('una palabra de todos los días no nombra una materia', () => {
  for (const { materias } of PLANES) for (const d of ['trabajar', 'trabajo', 'celular', 'oral', 'escrita', 'salud', 'calidad', 'control', 'proyecto', 'seguridad', 'practica']) {
    const n = nombres(d, materias);
    // Solo si la palabra es el nombre completo de la materia.
    assert.ok(n.every((x) => !x.includes(' ')), `${d} → ${n.join(', ')}`);
  }
  assert.deepEqual(nombres('trabajo de grado'), ['Trabajo de Grado']);
  assert.deepEqual(nombres('reactores'), ['Diseño de Reactores']);
});

test('si nombra varias materias se contesta por todas, o por ninguna si una no se reconoce', () => {
  assert.deepEqual(nombres('fisica 1 y 2'), ['Física I', 'Física II']);
  assert.deepEqual(nombres('fisica 1 2 y 3'), ['Física I', 'Física II', 'Física III']);
  assert.deepEqual(nombres('fisica 1 y calculo 2').sort(), ['Cálculo II', 'Física I']);
  assert.deepEqual(nombres('balances de masa y energia'), ['Balances de Masa y Energía']);
  assert.deepEqual(nombres('fisica 1 y basket'), []);
  assert.deepEqual(nombres('fisica 1 y 9'), []);
  assert.equal(que(entender('puedo rendir física 1 y 2')), 'materia:rendir');
  assert.equal(que(entender('puedo cursar física 1 o 2')), 'materia:cursar');
});

test('una repregunta con otra acción cambia la acción', () => {
  const fisica = entender('¿puedo rendir física 1?');
  assert.deepEqual(entenderRepregunta(fisica, '¿y para cursar física 2?'), { tipo: 'materia', accion: 'cursar', dicha: 'fisica 2' });
  assert.deepEqual(entenderRepregunta(fisica, '¿y cursarla?'), { tipo: 'materia', accion: 'cursar', dicha: 'fisica 1' });
  assert.deepEqual(entenderRepregunta(fisica, '¿y cuándo la rindo?'), { tipo: 'materia', accion: 'cuando', dicha: 'fisica 1' });
  assert.deepEqual(entenderRepregunta(entender('qué me falta para cursar termo 2'), '¿y para rendirla?'), { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'termo 2' });
  assert.deepEqual(entenderRepregunta(entender('qué me falta para cursar termo 2'), '¿y para rendir física 2?'), { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'fisica 2' });
});

test('"¿y las aprobadas?" son las que ya hizo, no las que faltan', () => {
  for (const previa of ['qué finales me faltan', 'qué materias me faltan', 'qué me falta firmar']) {
    assert.equal(entenderRepregunta(entender(previa), '¿y las aprobadas?')?.tipo, 'aprobadas', previa);
    assert.equal(entenderRepregunta(entender(previa), '¿y las firmadas?')?.tipo, 'firmadas', previa);
    assert.equal(entenderRepregunta(entender(previa), '¿y firmar?')?.tipo, 'por_firmar', previa);
  }
});

test('cambiar la última vocal cambia de quién se habla: no es un error de tipeo', () => {
  for (const f of ['dejo el final de física 1', 'si dejo física 1 puedo volver', 'cuándo rinde física 1', 'qué rinde primero', 'mi amigo rinde física 1']) assert.equal(que(entender(f)), 'no', f);
});
