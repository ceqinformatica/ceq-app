/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PREGUNTAS_EJEMPLO } from '../asistente.ts';
import { buscarMateria, corregir, entender, entenderEnCharla, entenderRepregunta, errores, rondaLaCarrera, type Intencion } from '../curie-entender.ts';

type Fila = [number, string];
const IQ = JSON.parse(readFileSync(new URL('../../../supabase/datos-fcq/IQ-2018.json', import.meta.url), 'utf8')) as { materias: Fila[]; optativas: { materias: Fila[] } };
/** La malla real de Ingeniería Química 2018. */
const PLAN = [...IQ.materias, ...IQ.optativas.materias].map((m) => ({ nombre: m[1] }));

/** Como lo resuelve la app: una materia que no es del plan no es una pregunta personal. */
function que(frase: string): string {
  const i = entender(frase);
  if (!i) return 'no';
  if (i.tipo !== 'materia') return i.tipo;
  return buscarMateria(i.dicha, PLAN).length ? `materia:${i.accion}` : 'no';
}

/** Formas reales de preguntar: con y sin tildes, con errores de tipeo, cortas y con palabras de acá. */
const FRASES: Record<string, string[]> = {
  finales_pendientes: [
    'que examen me falta rendir', 'que examen me falra rendir o algo ais', 'que examen me falta rendir o algo asi', 'qué exámenes me faltan rendir', 'que examenes me faltan', 'que finales me faltan', 'que final me falta', 'que finales debo', 'cuales son los finales que me faltan', 'cuantos finales me quedan por rendir', 'cuantos finales debo', 'que me falta rendir', 'que me queda por rendir', 'q me falta rendir', 'k finales m faltan', 'que tengo que rendir', 'que materias me faltan rendir', 'que materias debo rendir', 'de que materias debo el final', 'mis finales pendientes', 'tengo finales pendientes?', 'me falta rendir algo?', 'me queda algun final?', 'que finales puedo rendir', 'que materias puedo rendir ahora', 'que examen me toca rendir', 'decime que finales me faltan por favor', 'quiero saber que examenes me faltan rendir', 'a ver que finales me quedan', 'qe finalrs me faltan', 'que exmaen me falta', 'que materias tengo firmadas sin rendir', 'que finales tengo pendientes para rendir', 'que finales arrastro', 'curie que finales me faltan dar', 'che curie que examenes me quedan todavia', 'cuales finales me faltan dar', 'necesito saber que finales me faltan', 'finales que me faltan', 'examenes pendientes', 'que materias tengo para rendir', 'ke me falta x rendir', 'que finaels me qeudan', 'me podes decir que examen me falta?', 'cuantos examenes me faltan rendir', 'que materias firmadas me falta rendir', 'que tengo pendiente de rendir', 'hay algun final que me falte rendir', 'que materia me falta dar el final', 'que finales tengo que dar', 'q examwn me falta rwndir', 'sabes que finales debo todavia?',
  ],
  materias_pendientes: [
    'que materias me faltan', 'que materia me falta', 'q materias me faltan pa recibirme', 'que me falta para recibirme', 'cuanto me falta para recibirme', 'cuantas materias me faltan', 'cuantas materias me quedan para terminar la carrera', 'que me falta cursar', 'que materias me faltan cursar', 'que materias me falta hacer', 'que me falta aprobar', 'que materias debo', 'mis materias pendientes', 'que matreias me faltan', 'que me falta para terminar', 'me falta mucho para recibirme?', 'cuanto me queda de carrera', 'que materias me faltan del tercer semestre', 'que me falta del 5to semestre', 'que materias me kedan', 'cuanto me falta para graduarme', 'que materias todavia no hice', 'que materias me faltan para ser ingeniera', 'cuantas materias me restan', 'que ramos me faltan', 'que me queda para egresar', 'decime las materias que me faltan', 'cuales materias aun no aprobe', 'cuanto falta para que me reciba', 'que materias me faltan de segundo', 'que materias me quedan por cursar', 'materias pendientes', 'cuantas materias debo todavia', 'que me falta para acabar la carrera',
  ],
  por_firmar: [
    'que me falta firmar', 'que materias me faltan firmar', 'que firmas me faltan', 'que materias no tengo firmadas', 'cuantas firmas me faltan', 'cuales me faltan firmar', 'que materias todavia no firme', 'me falta firmar alguna materia?',
  ],
  puedo_cursar: [
    'que materias puedo cursar', 'que puedo cursar el proximo semestre', 'en que materias me puedo matricular', 'que materias tengo habilitadas', 'a que materias me puedo anotar', 'que materias puedo llevar el semestre que viene', 'q materias puedo tomar', 'que materias podria cursar el año que viene', 'que materias me habilitan para cursar', 'cuales materias puedo hacer ahora', 'que materias tengo desbloqueadas', 'que puedo llevar en marzo',
  ],
  proximo_examen: [
    'cuando es mi proximo examen', 'cuando rindo', 'que examenes tengo', 'tengo algun examen esta semana?', 'cuando tengo parcial', 'que parciales tengo', 'cual es mi proximo parcial', 'cuando es mi proximo exmane', 'que dia rindo', 'cuando es mi siguiente parcial', 'tengo examen mañana?', 'cuando me toca rendir', 'que examenes tengo esta semana', 'cuanto falta para mi proximo examen',
  ],
  clases: [
    'que clases tengo hoy', 'que clases tengo mañana', 'que clase me toca hoy', 'tengo clases el lunes?', 'a que hora tengo clase mañana', 'que tengo mañana', 'que materias tengo el martes', 'que clase tengo ahora', 'mi horario de hoy', 'que materias me tocan mañana', 'que tengo el viernes', 'tengo clase hoy?', 'a que hora entro mañana', 'cual es mi horario del miercoles',
  ],
  materias_cursando: [
    'que materias llevo', 'que estoy cursando', 'que materias estoy cursando este semestre', 'que curso ahora', 'que materias estoy haciendo', 'cuantas materias estoy cursando', 'mis materias', 'que mateiras estoy cursnado', 'que materias estoy llevando ahora', 'cuales estoy cursando', 'en que materias estoy',
  ],
  aprobadas: [
    'que materias aprobe', 'cuantas materias aprobe', 'cuantas materias llevo aprobadas', 'que materias ya aprobe', 'que materias pase', 'que materias tengo aprobadas', 'que tengo aprobado', 'cuales son las materias que aprobe',
  ],
  firmadas: [
    'que materias tengo firmadas', 'que materias firme', 'mis firmas', 'cuantas firmas tengo', 'cuales tengo firmadas',
  ],
  notas: [
    'mis notas', 'cuales son mis notas', 'que notas tengo', 'mostrame mis calificaciones', 'que notas saque', 'quiero ver mis notas',
  ],
  promedio: [
    'cual es mi promedio', 'que promedio tengo', 'cuanto tengo de promedio', 'mi promedio general', 'cual es mi promdio', 'como esta mi promedio', 'decime mi promedio', 'cuanto es mi promedio', 'promedio que tengo',
  ],
  avance: [
    'como voy', 'como voy en la carrera', 'cuanto llevo de la carrera', 'que porcentaje de la carrera tengo', 'voy bien?', 'cuanto avance en la carrera', 'cuanto avance de la carrera', 'en que porcentaje voy', 'como estoy en la facu',
  ],
  semestre: [
    'en que semestre estoy', 'en que semestre voy', 'en que año estoy', 'de que semestre soy',
  ],
  optativas: [
    'cuantas optativas me faltan', 'que optativas me faltan', 'que optativas puedo hacer', 'me faltan optativas?',
  ],
  aplazos: [
    'cuantos aplazos tengo', 'en que materias tengo aplazo', 'cuantas veces me aplace', 'tengo aplazos?',
  ],
  recursar: [
    'que materias tengo que recursar',
  ],
  'materia:rendir': [
    'puedo rendir fisica 2', 'puedo rendir el final de calculo 2', 'puedo dar quimica organica 1', 'ya puedo rendir fisica3', 'podre rendir analitica 2?',
  ],
  'materia:cursar': [
    'puedo cursar termodinamica 1', 'me habilitan para cursar fisica 3', 'ya puedo cursar termo 1', 'puedo llevar fisicoquimica 1',
  ],
  'materia:requisitos_rendir': ['que me falta para rendir fisica 3'],
  'materia:requisitos_cursar': ['que me falta para cursar termodinamica 1', 'que necesito para cursar termodinamica 1', 'que materias me faltan para poder cursar termodinamica 2', 'por que no puedo cursar termodinamica 2'],
  'materia:habilita': [
    'que me habilita calculo 2', 'que materias me abre fisica 2', 'si apruebo fisica 3 que puedo cursar', 'que se me desbloquea con fisica 3',
  ],
  'materia:nota': [
    'que nota saque en fisica 1', 'cuanto saque en calculo 1', 'con cuanto aprobe calculo 1', 'cuanto me saque en calculo 2', 'que nota tengo en fisica 2',
  ],
  'materia:estado': [
    'ya aprobe calculo 2?', 'tengo firmada fisica 3?', 'como estoy en fisica 3', 'aprobe fisica 2?',
  ],
  'materia:finales': [
    'cuantos finales me quedan de fisica 3', 'cuantas oportunidades me quedan en fisica 3', 'cuantos intentos me quedan para fisica 3',
  ],
  'materia:cuando': [
    'cuando rindo fisica 3', 'cuando es el final de fisica 3', 'que dia es el final de fisica 3',
  ],
};

/** Preguntas de reglamento, de trámites o de otros: nunca se contestan con las materias de la persona. */
const GENERALES = [
  'que pasa si falto a un final', 'qué pasa si falto a un examen', 'cuántas veces puedo rendir un final', 'cuantas veces puedo faltar a un parcial', 'que necesito para rendir el final', 'como me inscribo a un final', 'cuantas materias puedo cursar por semestre', 'cuanto cuesta rendir un final', 'que documentos me faltan para inscribirme', 'que me falta para inscribirme', 'cuanto falta para las vacaciones', 'cual es la nota minima para aprobar', 'donde veo mis notas', 'como reclamo mis notas', 'quien carga mis notas', 'cuantas faltas puedo tener', 'se puede rendir sin firma', 'que es la firma', 'cuanto dura la firma', 'puedo rendir libre', 'puedo rendir online', 'cuando son los finales', 'cuando empiezan las clases', 'cuando es la matriculacion', 'hasta cuando puedo matricularme', 'como me desmatriculo de una materia', 'que pasa si no apruebo en tres oportunidades', 'puedo homologar fisica 1', 'que materias se pueden homologar', 'para que sirve mi promedio', 'como se calcula el promedio', 'como se calcula mi promedio', 'que promedio necesito para la beca', 'que nota tengo que sacar para aprobar', 'cuantos parciales hay por semestre', 'puedo faltar al proximo parcial', 'que hago si pierdo la firma', 'si me falta un parcial puedo firmar', 'que pasa si me aplazan tres veces', 'puedo cambiar de carrera', 'que materias me convalidan si cambio de plan', 'cuanto tiempo tengo para rendir una materia firmada', 'cuando vence mi firma', 'puedo rendir dos finales el mismo dia', 'que materias son correlativas', 'que es un final extraordinario', 'me falta el carnet', 'cuanto me falta para que venza el carnet', 'quien da fisica 3', 'a que hora abre secretaria', 'contacto del ceq', 'que clases se suspenden hoy', 'que tramite hago para recibirme', 'como tramito mi titulo', 'puedo sacar mi carnet', 'necesito rendir para la beca', 'cuantas asistencias necesito para firmar', 'que porcentaje necesito para firmar', 'puedo cursar trabajando', 'puedo cursar dos carreras', 'cuantos finales puedo rendir por llamado', 'que pasa si no rindo un final', 'puedo rendir si debo la cuota', 'me falta plata para la matricula', 'cuantos dias faltan para el parcial de recuperacion', 'que examen de ingreso hay', 'cuantos examenes son para entrar', 'que materias tiene el primer semestre', 'cuantas materias tiene la carrera', 'que promedio piden para la pasantia', 'cuando salen las notas', 'cuando publican los finales', 'que debo llevar al examen', 'debo llevar calculadora al examen', 'tengo que avisar si falto a un final', 'que hago si me falta un tp', 'puedo recuperar el laboratorio', 'cuantos puntos necesito para el final', 'que notas hay que tener para exonerar', 'mi profe no carga mi nota', 'que pasa con mi firma si recurso', 'hasta cuando vale mi firma', 'cuantos aplazos se permiten', 'puedo cursar sin aprobar la anterior', 'es obligatorio cursar las optativas', 'que son las optativas', 'cuanto dura un final', 'cuando cierran las inscripciones a finales', 'a que hora es el final', 'donde rindo el final', 'que tengo que estudiar para el final', 'me ayudas a estudiar para el final', 'que clases son obligatorias', 'se puede faltar a clases', 'cuantas clases puedo faltar', 'que beca hay por promedio', 'con que promedio se consigue la beca', 'que materias hay en el semestre opuesto', 'que pasa si apruebo todos los finales', 'quien firma las materias', 'como justifico una falta a un examen', 'cuantas materias debo aprobar para pasar de semestre', 'como hago para rendir en el semestre opuesto', 'que necesito para recibirme',
];

/** Otra tanda, escrita después de armar el lexicón para medirlo con frases que no se usaron al ajustarlo. */
const NUEVAS: [string, string][] = [
  ['holaa curie una consulta, q finales m faltan rendir??', 'finales_pendientes'],
  ['necesito que me digas que examenes me faltan', 'finales_pendientes'],
  ['que me faltaria rendir', 'finales_pendientes'],
  ['que finales no rendi todavia', 'finales_pendientes'],
  ['que materias me quedan para dar final', 'finales_pendientes'],
  ['kiero saber q finales me quedan', 'finales_pendientes'],
  ['que examenss me flatan rendir', 'finales_pendientes'],
  ['cuales son mis finales pendientes', 'finales_pendientes'],
  ['me falta algun examen por rendir?', 'finales_pendientes'],
  ['cuantos finales tengo pendientes', 'finales_pendientes'],
  ['que finales tengo que rendir en febrero', 'finales_pendientes'],
  ['finales q debo', 'finales_pendientes'],
  ['que examnes finales me faltan', 'finales_pendientes'],
  ['en que materias debo final', 'finales_pendientes'],
  ['que materias firmadas tengo sin final', 'finales_pendientes'],
  ['que materias me faltan para terminar', 'materias_pendientes'],
  ['kuantas materias me faltan', 'materias_pendientes'],
  ['cuantas me faltan para recibirme', 'materias_pendientes'],
  ['que materias no aprobe', 'materias_pendientes'],
  ['decime que me falta de la carrera', 'materias_pendientes'],
  ['que materias me faltan aprobar para recibirme', 'materias_pendientes'],
  ['q me falta x cursar', 'materias_pendientes'],
  ['me faltan muchas materias?', 'materias_pendientes'],
  ['que materias tengo pendientes', 'materias_pendientes'],
  ['lista de materias que me faltan', 'materias_pendientes'],
  ['que materias me faltan del 4 semestre', 'materias_pendientes'],
  ['cuanto me falta para ser ingeniero', 'materias_pendientes'],
  ['que materias me falta la firma', 'por_firmar'],
  ['que firmas debo', 'por_firmar'],
  ['que materias tengo sin firmar', 'por_firmar'],
  ['que materias puedo llevar ahora', 'puedo_cursar'],
  ['cuales materias tengo habilitadas para cursar', 'puedo_cursar'],
  ['en que materias me puedo inscribir', 'puedo_cursar'],
  ['que materias puedo hacer el proximo semestre', 'puedo_cursar'],
  ['que puedo cursar ahora', 'puedo_cursar'],
  ['cuando tengo examen', 'proximo_examen'],
  ['cuando es mi prox examen', 'proximo_examen'],
  ['tengo parcial esta semana?', 'proximo_examen'],
  ['que examenes tengo la semana que viene', 'proximo_examen'],
  ['cuando tengo el proximo final', 'proximo_examen'],
  ['que clases tengo el lunes', 'clases'],
  ['hoy tengo clases?', 'clases'],
  ['a que hora tengo clases hoy', 'clases'],
  ['que me toca mañana', 'clases'],
  ['mis clases del jueves', 'clases'],
  ['cuales son las materias que estoy cursando', 'materias_cursando'],
  ['que ando cursando', 'materias_cursando'],
  ['que materias llevo este semestre', 'materias_cursando'],
  ['cuantas aprobe', 'aprobadas'],
  ['cuantas materias tengo aprobadas hasta ahora', 'aprobadas'],
  ['que finales aprobe', 'aprobadas'],
  ['mis materias aprobadas', 'aprobadas'],
  ['tengo materias firmadas?', 'firmadas'],
  ['mis calificaciones', 'notas'],
  ['con que nota aprobe mis materias', 'notas'],
  ['cual es mi promedio general', 'promedio'],
  ['como ando de promedio', 'promedio'],
  ['cuanto me da el promedio', 'promedio'],
  ['que tan avanzada estoy en la carrera', 'avance'],
  ['como vengo con la carrera', 'avance'],
  ['que porcentaje llevo', 'avance'],
  ['en que nivel estoy', 'semestre'],
  ['cuantas optativas me quedan', 'optativas'],
  ['cuantos aplazos llevo', 'aplazos'],
  ['tengo que recursar algo?', 'recursar'],
  ['puedo rendir ya quimica analitica 2', 'materia:rendir'],
  ['estoy habilitada para rendir termo 1', 'materia:rendir'],
  ['me falta rendir calculo numerico?', 'materia:rendir'],
  ['puedo hacer operaciones unitarias 1', 'materia:cursar'],
  ['estoy habilitada para cursar fenomenos de transporte 1', 'materia:cursar'],
  ['que me falta para hacer reactores', 'materia:requisitos_cursar'],
  ['que materias necesito aprobar para cursar simulacion', 'materia:requisitos_cursar'],
  ['que materias se abren si apruebo termodinamica 1', 'materia:habilita'],
  ['que me destraba fisicoquimica', 'materia:habilita'],
  ['mi nota de estadistica', 'materia:nota'],
  ['cuanto me saque en algebra lineal', 'materia:nota'],
  ['ya firme termo 1?', 'materia:estado'],
  ['cuantos finales me quedan de fisica 3', 'materia:finales'],
  ['cuando es el examen de fisica 3', 'materia:cuando'],
];
const GENERALES_NUEVAS = [
  'que pasa si no firmo', 'que se necesita para firmar una materia', 'cuantos finales hay por año', 'que examenes se toman en febrero', 'cuando arrancan los finales', 'puedo rendir un final sin haber firmado', 'cuantas materias se pueden llevar', 'puedo faltar si tengo fiebre', 'como se saca la nota final', 'que hago si no me aparece una nota', 'donde me anoto para rendir', 'como me anoto a los finales', 'cuando me puedo inscribir a las materias', 'cuanto tiempo dura la carrera', 'que es una materia optativa', 'cuantos aplazos puedo tener', 'puedo pedir revision de examen', 'que pasa si me enfermo el dia del final', 'en cuantos llamados se rinde', 'cual es la nota maxima', 'que promedio hay que tener para ser auxiliar', 'que materias da el profe benitez', 'cuando es la recuperacion del laboratorio', 'tengo que ir a todas las clases', 'que tengo que presentar para el titulo', 'puedo rendir en otra facultad', 'como apelo una nota', 'cuantas horas de extension me faltan', 'me falta pagar la cuota social', 'puedo cursar dos materias a la misma hora', 'quien es la presidenta del ceq', 'cuando es la gala', 'como cambio mi foto', 'que documentos tengo que llevar para matricularme', 'que hago si choca el horario de dos materias', 'el final de fisica es escrito u oral', 'que temas entran en el final de termo 1', 'como estudio para fisica 3', 'es dificil termo 1', 'quien es el profe de calculo 2',
];

for (const [esperado, frases] of Object.entries(FRASES)) {
  test(`entiende: ${esperado}`, () => {
    for (const f of frases) assert.equal(que(f), esperado, f);
  });
}

test('entiende la tanda nueva', () => {
  for (const [f, esperado] of NUEVAS) assert.equal(que(f), esperado, f);
});

test('una pregunta de reglamento no se toma como personal', () => {
  for (const f of [...GENERALES, ...GENERALES_NUEVAS, ...PREGUNTAS_EJEMPLO]) assert.equal(que(f), 'no', f);
  // Parecidas a una personal, pero con algo que la cambia.
  for (const f of ['si falto al próximo parcial qué pasa', 'qué necesito para el próximo final', 'cómo me inscribo al próximo final', 'cuándo es el final extraordinario', 'cuándo es el examen recuperatorio', 'qué tengo hoy que hacer para inscribirme', 'qué materias llevo si repruebo Física', 'quiero ver si puedo homologar Física I', '¿Qué materias tengo que aprobar para la beca?', 'qué me falta para la beca', 'me falta plata', 'mi mamá me pregunta qué me falta']) assert.equal(que(f), 'no', f);
});

test('mayúsculas, tildes y signos no cambian nada', () => {
  for (const f of ['QUE EXAMEN ME FALTA RENDIR', '¿¿Qué examen me falta rendir??', 'que   examen me falta rendir...', 'Qué exámen me falta rendirrr']) assert.equal(que(f), 'finales_pendientes', f);
});

test('los errores de tipeo se corrigen sin confundir una palabra con otra', () => {
  for (const [mal, bien] of [['falra', 'falta'], ['finalrs', 'finales'], ['exmaen', 'examen'], ['mateiras', 'materia'], ['rwndir', 'rendir'], ['promdio', 'promedio']] as const) assert.ok(corregir(mal)?.startsWith(bien.slice(0, 6)), `${mal} -> ${corregir(mal)}`);
  // Palabras de verdad que se parecen a una idea.
  for (const p of ['forma', 'padre', 'cuento', 'fisica', 'calculo', 'promesa', 'proximidad', 'sol', 'iva']) assert.equal(corregir(p), null, p);
  assert.ok(errores('falra', 'falta', 2) < errores('falda', 'falta', 2));
  assert.equal(errores('a', 'abcdef', 2), 3);
});

test('"del tercer semestre", "de segundo año" y los días pedidos', () => {
  const niveles = (f: string) => { const i = entender(f); return i && i.tipo !== 'materia' ? i.niveles : 'no'; };
  assert.deepEqual(niveles('qué materias me faltan del tercer semestre'), [3]);
  assert.deepEqual(niveles('que finales me faltan del 5to semestre'), [5]);
  assert.deepEqual(niveles('que materias me faltan de segundo año'), [3, 4]);
  assert.equal(niveles('que materias me faltan'), undefined);
  assert.deepEqual(entender('qué clases tengo hoy y mañana'), { tipo: 'clases', dias: [{ en: 0 }, { en: 1 }] });
  assert.deepEqual(entender('qué tengo el miércoles'), { tipo: 'clases', dias: [{ semana: 3 }] });
});

test('una repregunta sigue con lo mismo', () => {
  const rendir = entender('qué me falta rendir');
  assert.equal(entenderRepregunta(rendir, '¿y para cursar?')?.tipo, 'materias_pendientes');
  assert.equal(entenderRepregunta(rendir, 'y firmar?')?.tipo, 'por_firmar');
  assert.deepEqual(entenderRepregunta(rendir, 'y del tercer semestre?'), { tipo: 'finales_pendientes', niveles: [3] });
  const fisica = entender('puedo rendir física 1');
  assert.deepEqual(entenderRepregunta(fisica, '¿y física 2?'), { tipo: 'materia', accion: 'rendir', dicha: 'fisica 2' });
  assert.deepEqual(entenderRepregunta(fisica, 'física 3'), { tipo: 'materia', accion: 'rendir', dicha: 'fisica 3' });
  for (const f of ['¿y si falto?', 'y si no apruebo', 'y cómo me inscribo', 'y qué pasa', 'gracias', 'y?', 'cuándo es la matriculación']) {
    assert.equal(entenderRepregunta(rendir, f), null, f);
    assert.equal(entenderRepregunta(fisica, f), null, f);
  }
  assert.equal(entenderRepregunta(null, 'y para cursar'), null);
});

test('una materia se reconoce como la escribe un estudiante', () => {
  const nombres = (d: string) => buscarMateria(d, PLAN).map((m) => m.nombre);
  for (const [dicha, esperado] of [
    ['fisica 2', 'Física II'], ['Física II', 'Física II'], ['fisica2', 'Física II'], ['termo 1', 'Termodinámica I'], ['calculo dos', null], ['analitica 2', 'Química Analítica II'],
    ['quimica organica', 'Química Orgánica'], ['quimica inorganica', 'Química Inorgánica'], ['organica 1', 'Química Orgánica'], ['feno 2', 'Fenómenos de Transporte II'], ['balance de masa y energia', 'Balances de Masa y Energía'],
    ['ecuaciones', 'Ecuaciones Diferenciales'], ['bioquimica', 'Bioquímica'], ['tesis', 'Trabajo de Grado'], ['resistencia de los materiales', 'Ciencia y Resistencia de los Materiales'], ['reactores', 'Diseño de Reactores'], ['fisicoquimica', 'Fisicoquímica'], ['termodinamca 2', 'Termodinámica II'],
  ] as const) assert.deepEqual(nombres(dicha), esperado ? [esperado] : [], dicha);
  assert.deepEqual(nombres('fenomenos de transporte'), ['Fenómenos de Transporte I', 'Fenómenos de Transporte II', 'Fenómenos de Transporte III']);
  for (const d of ['libre', 'online', 'trabajando', 'la pileta', '2', 'i', '', 'industrial', 'fisica 7']) assert.deepEqual(nombres(d), [], d);
});

test('cada materia de los 14 planes se reconoce por su nombre', () => {
  const carpeta = new URL('../../../supabase/datos-fcq/', import.meta.url);
  const planes = readdirSync(carpeta).filter((f) => /^[A-Z]+-20\d\d\.json$/.test(f));
  assert.equal(planes.length, 14);
  for (const f of planes) {
    const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8')) as { materias: Fila[]; optativas?: { materias?: Fila[] } };
    const plan = [...new Set([...p.materias, ...(p.optativas?.materias ?? [])].map((m) => m[1]))].map((nombre) => ({ nombre }));
    for (const { nombre } of plan) {
      // "Plan de Negocios": "plan" es casi siempre el plan de estudios, así que esa pregunta va a los textos.
      if (/Plan de Negocios/.test(nombre)) continue;
      for (const pregunta of ['puedo cursar', '¿Puedo rendir', 'cuándo rindo', 'ya aprobé']) {
        const i = entender(`${pregunta} ${nombre}?`);
        assert.ok(i?.tipo === 'materia', `${f}: ${pregunta} ${nombre}`);
        assert.deepEqual(buscarMateria(i.dicha, plan).map((m) => m.nombre), [nombre], `${f}: ${pregunta} ${nombre}`);
      }
    }
  }
});

test('lo que ronda la carrera sin entenderse del todo recibe una ayuda, lo demás no', () => {
  for (const f of ['qué onda mis materias trabadas', 'necesito rendir para la beca', 'cómo hago con mis finales atrasadísimos']) assert.equal(rondaLaCarrera(f), true, f);
  for (const f of ['dónde queda la biblioteca', 'cuánto cuesta el carnet', 'teléfono del CEQ']) assert.equal(rondaLaCarrera(f), false, f);
});

test('nada de lo que se escriba rompe ni tarda', () => {
  const raras: (Intencion | null)[] = ['', '   ', '???', '😀😀', 'a'.repeat(500), 'falta '.repeat(80), '1 2 3', '\n\t', "'; drop table"].map((f) => entender(f));
  assert.ok(raras.every((r) => r === null));
  const t = performance.now();
  for (let i = 0; i < 50; i++) entender('xq no me dejam rendr la matreia q firmwe el semeztre pasadp cn el profw nuevp');
  assert.ok(performance.now() - t < 2000);
});

test('lo que antes viajaba a la IA con un resumen de las notas se contesta en el celular', () => {
  const casos: [string, unknown][] = [
    ['cuál es mi promedio académico', { tipo: 'promedio' }], ['Hola Curie, mostrame mi promedio académico', { tipo: 'promedio' }],
    ['mi situación académica', { tipo: 'avance' }], ['quiero ver mi situación académica', { tipo: 'avance' }], ['mi progreso académico', { tipo: 'avance' }],
    ['qué optativas tengo que cursar', { tipo: 'optativas' }], ['qué optativas me faltan para terminar la carrera', { tipo: 'optativas' }],
    ['qué finales tengo que cursar', { tipo: 'finales_pendientes' }], ['qué materias tengo que rendir para recibirme', { tipo: 'materias_pendientes' }],
    ['¿Cuándo puedo rendir Física II?', { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'fisica ii' }], ['debo rendir Física II', { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'fisica ii' }],
    ['debo cursar Física II', { tipo: 'materia', accion: 'requisitos_cursar', dicha: 'fisica ii' }], ['cuándo puedo rendir Física II en febrero', { tipo: 'materia', accion: 'cuando', dicha: 'fisica ii' }], ['puedo firmar Física II', { tipo: 'materia', accion: 'estado', dicha: 'fisica ii' }],
    ['debo cursar Física II en agosto', { tipo: 'materia', accion: 'requisitos_cursar', dicha: 'fisica ii' }], ['puedo firmar Física II en julio', { tipo: 'materia', accion: 'estado', dicha: 'fisica ii' }],
  ];
  for (const [p, que] of casos) assert.deepEqual(entenderEnCharla(null, p), que, p);
  for (const p of ['cuándo puedo rendir finales', 'debo rendir libre', 'debo firmar la tesis', 'puedo firmar la pasantía', 'puedo firmar Cálculo II con 60% de asistencia', 'puedo firmar sin asistencia', 'debo rendir para cursar la siguiente', 'para qué sirve mi promedio académico', 'mi promedio académico alcanza para la beca']) assert.equal(entenderEnCharla(null, p), null, p);
});

test('"mis finales son en julio" y "los finales de este semestre me faltan" siguen siendo de la persona', () => {
  assert.deepEqual(entender('que finales de este semestre me faltan'), { tipo: 'finales_pendientes' });
  assert.deepEqual(entender('mis finales son en julio'), { tipo: 'proximo_examen' });
  assert.deepEqual(entender('puedo ver mis parciales de esta semana'), { tipo: 'proximo_examen' });
});
