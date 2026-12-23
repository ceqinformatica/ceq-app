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

/**
 * ¿La pregunta es sobre la situación propia? Lista POSITIVA de frases enteras: ante la duda no se manda nada
 * (un falso negativo solo da una respuesta general; un falso positivo enviaría las notas sin motivo).
 */
const FRASES_PERSONALES = [
  /^(cual es |mostrame |decime |quiero ver |ver )?mi (promedio|avance|progreso|situacion)( actual| academico| academica)?$/,
  /^(cuales son |mostrame |decime |quiero ver |ver )?mis (notas|finales|materias aprobadas|materias firmadas|aprobadas|firmadas)( actuales)?$/,
  /^que (notas|materias) (tengo|aprobe|firme)( aprobadas| firmadas)?$/,
  /^que (finales|materias|optativas) (me faltan|me quedan|debo|tengo pendientes|tengo que rendir|tengo que cursar)( para recibirme| para terminar la carrera)?$/,
  /^que (finales|materias) pendientes tengo$/,
  /^que me (falta|queda)( para recibirme| para terminar| para terminar la carrera)?$/,
  /^cuantas? (materias|finales|optativas|creditos) me (faltan|quedan|falta|queda)( para recibirme| para terminar la carrera)?$/,
  /^(voy bien|como voy)( con la carrera| en la carrera)?$/,
  /^en que semestre (estoy|voy)$/,
  /^cuantas optativas (hice|aprobe|llevo)$/,
];

/** Frases que hablan de una materia concreta: el último grupo capturado debe ser EXACTAMENTE el nombre de una materia del plan. */
const FRASES_DE_MATERIA = [
  /^(?:puedo|podria|debo) (?:rendir|cursar|firmar) (.+)$/,
  /^(?:me habilitan?|estoy habilitad[oa]) para (?:cursar|rendir) (.+)$/,
  /^que me habilita (.+)$/,
  /^(?:ya )?(?:tengo|aprobe|firme) (?:aprobada|firmada) (.+)$/,
  /^(?:ya )?(?:aprobe|firme) (.+)$/,
  /^cuando puedo rendir (.+)$/,
  /^que nota saque en (.+)$/,
];

const normalizar = (texto: string) =>
  sinAcentos(texto)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const limpiar = (texto: string) =>
  normalizar(texto.replace(/[¿?¡!.,;:]/g, ' '))
    .replace(/^((hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|che|curie|pasteur|por favor|disculpa|una consulta|una pregunta)\b ?)+/, '')
    .trim();

/** Lo que la frase dice que es la materia (sin confirmar), o null si no es una frase sobre una materia. */
function materiaDeLaFrase(texto: string): string | null {
  const t = limpiar(texto);
  for (const r of FRASES_DE_MATERIA) {
    const m = r.exec(t);
    if (m) return m[1].trim();
  }
  return null;
}

/** ¿Es una frase sobre una materia concreta? Entonces hace falta mirar los nombres de las materias del plan. */
export function frasePorMateria(texto: string): boolean {
  return materiaDeLaFrase(texto) != null;
}

/** `nombresMaterias`: materias del plan (opcional); solo hace falta para las frases que nombran una materia. */
export function preguntaPersonal(texto: string, nombresMaterias: string[] = []): boolean {
  if (FRASES_PERSONALES.some((r) => r.test(limpiar(texto)))) return true;
  const dicha = materiaDeLaFrase(texto);
  if (!dicha || !nombresMaterias.length) return false;
  return nombresMaterias.some((n) => {
    const nombre = normalizar(n);
    return nombre.length >= 4 && nombre === dicha;
  });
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
