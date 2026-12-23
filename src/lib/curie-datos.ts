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

/** Frases que hablan de la situación propia: "mis notas", "qué me falta", "puedo rendir Física"… Una palabra suelta como "me" o "nota" no alcanza. */
const PERSONAL = [
  /\bmis (notas?|materias?|finales?|parciales?|firmas?|correlativas?|aprobadas?)\b/,
  /\bmi (promedio|avance|carrera|situacion|plan|progreso)\b/,
  /\b(aprobe|firme|regularice|cursé|curse|llevo|estoy cursando|estoy llevando|ya pase|ya aprobe|ya firme|ya curse)\b/,
  /\bque me (falta|faltan|queda|quedan|habilita|habilitan|conviene)\b/,
  /\bcuanto(s)? (me )?(falta|faltan|queda|quedan)\b/,
  /\bme (falta|faltan|queda|quedan)\b/,
  /\b(puedo|podria|debo|tengo que|me conviene) (rendir|cursar|firmar|anotarme|inscribirme|tomar|hacer|llevar)\b(?! (por|en un|en el mismo|al mismo|a la vez|mas de|cuantas|cuantos|sin|si))/,
  /\b(voy bien|voy atrasad[oa]|estoy atrasad[oa]|en que semestre estoy|que semestre estoy|materias pendientes|me recibo|recibirme)\b/,
  /\bpara (rendir|cursar) (el|la|los|las)? ?[a-z0-9 ]{3,40} (que|me) (necesito|falta|tengo)\b/,
];

/** ¿La pregunta es sobre la situación propia? Si no, no se manda nada de su carrera. */
export function preguntaPersonal(texto: string): boolean {
  const t = sinAcentos(texto);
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
