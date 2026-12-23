/**
 * Lo que Curie sabe de tu carrera. Puro: recibe las materias ya cargadas.
 * El resumen se arma en el celular y, solo cuando la pregunta es sobre tu situación, viaja a la función
 * de Supabase y de ahí al servicio de IA. Nunca incluye nombre, cédula ni correo: solo carrera, plan,
 * materias, estados y notas.
 */
export type EstadoResumen = 'pendiente' | 'cursando' | 'firmada' | 'aprobada';
export type MateriaResumen = { nombre: string; semestre: number; estado: EstadoResumen; nota: number | null; optativa: boolean };
/** Un grupo de optativas: cuántas hay que aprobar y cuántas aprobó. */
export type GrupoResumen = { nombre: string; exigidas: number; aprobadas: number };

/** Largo máximo del resumen (la función de Supabase lo vuelve a controlar). */
export const MAX_CONTEXTO = 3000;

const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Preguntas que arrancan pidiendo un dato general (cómo, cuándo, dónde…): nunca llevan el resumen. */
const GENERICA = /^(donde|como|cuando|por que|cuantas veces|cuantos dias|que documentos|que tramite|que tengo que hacer|que debo hacer|que hay que hacer|cuanto falta para|cuanto tiempo)\b/;

/** Palabras que, tras "puedo rendir/cursar…", indican una pregunta general y no una materia concreta. */
const NO_MATERIA = '(un|una|unos|unas|el|la|los|las|lo|mi|mis|si|sin|por|en|con|a|al|mas|menos|dos|tres|otra|otro|esta|este|que|cuando|como|donde|finales?|parciales?|examen|examenes|materias?|calculadora|cuantas|cuantos|todas?|todos?)';

/**
 * Frases que hablan de la situación propia. Se prefiere no mandar ante la duda: un falso negativo solo da una
 * respuesta general, un falso positivo envía notas sin motivo.
 */
const PERSONAL = [
  /\bmis (notas?|materias?|finales?|parciales?|firmas?|aprobadas?|correlativas?)\b/,
  /\bmi (promedio|avance|situacion|progreso)\b/,
  /\b(aprobe|regularice|ya pase|ya curse|ya rendi|ya firme)\b/,
  /\b(llevo|estoy cursando|estoy llevando|tengo aprobad[oa]s?|tengo firmad[oa]s?|estoy habilitad[oa]|me habilitan?|que me habilita)\b/,
  /\bque (notas?|materias|finales|optativas) (tengo|debo|saque|me quedan?|me faltan?)\b/,
  /\b(materias|finales|optativas) (tengo|debo) (pendientes?|aprobadas?|firmadas?)\b/,
  /\bque nota saque\b/,
  /\bque (materias|finales|optativas) (pendientes|me quedan|me faltan)\b/,
  /\b(materias|finales) pendientes (tengo|debo)\b/,
  /\bque me (falta|faltan|queda|quedan)\b/,
  /\bcuantas? (materias|finales|optativas|creditos) me (falta|faltan|queda|quedan)\b/,
  /\bme (falta|faltan) (rendir|aprobar|cursar|firmar)\b/,
  new RegExp(`\\b(puedo|podria|debo) (rendir|cursar|firmar) (?!${NO_MATERIA}\\b)[a-z0-9]`),
  /\b(voy bien|voy atrasad[oa]|estoy atrasad[oa]|en que semestre (estoy|voy)|me recibo|recibirme|cuantas optativas hice)\b/,
];

/** ¿La pregunta es sobre la situación propia? Si no, no se manda nada de su carrera. */
export function preguntaPersonal(texto: string): boolean {
  const t = sinAcentos(texto).replace(/^[^a-z0-9]+/, '');
  if (GENERICA.test(t)) return false;
  return PERSONAL.some((r) => r.test(t));
}

/** Recorta una lista de nombres para que entre en `presupuesto` letras, avisando cuántas quedan afuera. */
function recortar(items: string[], presupuesto: number): string {
  let usado = 0;
  const dentro: string[] = [];
  for (const it of items) {
    if (usado + it.length + 2 > presupuesto) break;
    dentro.push(it);
    usado += it.length + 2;
  }
  const afuera = items.length - dentro.length;
  return dentro.join('; ') + (afuera > 0 ? `; y ${afuera} más` : '');
}

const ordenar = (l: MateriaResumen[]) => [...l].sort((a, b) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre));

/**
 * `materias`: todas las del plan. Las optativas no se listan como pendientes (hay que aprobar solo
 * una cantidad de cada grupo): se cuentan por grupo en `grupos`.
 */
export function resumenAcademico(carrera: string | null, plan: string | null, materias: MateriaResumen[], grupos: GrupoResumen[]): string {
  const obligatorias = materias.filter((m) => !m.optativa);
  const por = (e: EstadoResumen, l = materias) => ordenar(l.filter((m) => m.estado === e));
  const cursando = por('cursando');
  const firmadas = por('firmada');
  const aprobadas = por('aprobada');
  const pendientes = por('pendiente', obligatorias);
  const nombres = (l: MateriaResumen[], conNota: boolean) => l.map((m) => (conNota && m.nota != null ? `${m.nombre} (nota ${m.nota})` : m.nombre));
  const partes = [
    `Carrera: ${carrera ?? 'sin dato'}. Plan: ${plan ?? 'sin dato'}.`,
    `Cursando (${cursando.length}): ${cursando.length ? recortar(nombres(cursando, false), 600) : 'ninguna'}.`,
    `Firmadas, falta el final (${firmadas.length}): ${firmadas.length ? recortar(nombres(firmadas, false), 500) : 'ninguna'}.`,
    `Aprobadas (${aprobadas.length}): ${aprobadas.length ? recortar(nombres(aprobadas, true), 1000) : 'ninguna'}.`,
    `Obligatorias pendientes, todavía no cursadas (${pendientes.length}): ${pendientes.length ? recortar(nombres(pendientes, false), 700) : 'ninguna'}.`,
    grupos.length ? `Optativas: ${grupos.map((g) => `${g.nombre}, aprobó ${g.aprobadas} de ${g.exigidas} exigidas`).join('; ')}.` : null,
  ].filter((p): p is string => p !== null);
  return partes.join('\n').slice(0, MAX_CONTEXTO);
}

/** Respuesta local a "¿qué materias llevo?". */
export function textoMateriasCursando(materias: MateriaResumen[]): string {
  const c = ordenar(materias.filter((m) => m.estado === 'cursando'));
  const f = ordenar(materias.filter((m) => m.estado === 'firmada'));
  if (!c.length && !f.length) return 'No tenés materias marcadas como cursando ni firmadas. Marcalas desde Mi carrera o importá tu extracto del EALU.';
  const partes: string[] = [];
  if (c.length) partes.push(`Estás cursando ${c.length === 1 ? '1 materia' : `${c.length} materias`}:\n${c.map((m) => `• ${m.nombre}`).join('\n')}`);
  if (f.length) partes.push(`Firmadas, con el final pendiente:\n${f.map((m) => `• ${m.nombre}`).join('\n')}`);
  return partes.join('\n\n');
}
