/**
 * Lo que Curie sabe de la charla en curso, para entender "¿y si falto a dos?" y a qué carrera se refiere la persona.
 * Puro: arma textos cortos. Nunca incluye nombre, cédula ni correo; las citas [n] se sacan (no son fuentes de la IA).
 */
export type MensajeCharla = { de: 'yo' | 'bot'; texto: string; aviso?: boolean };
/** Lo que la pantalla guarda de cada mensaje (y recupera al volver): lo necesario para decidir si puede salir del celular. */
export type MensajeGuardadoCharla = MensajeCharla & { automatica?: boolean; conDatos?: boolean; fuentes?: { titulo: string }[] };

export const TITULO_DATOS_PERSONALES = 'Tus datos en la app';

/**
 * Qué mensajes de la charla pueden viajar a la IA: sus respuestas que NO usaron datos académicos, y las preguntas que ella
 * contestó así. Lo que Curie arma en el celular (materias, clases, exámenes) no sale de él, y tampoco la pregunta: "¿qué nota saqué
 * en Física II?" también es de la persona. Los chats guardados antes de la marca `conDatos` se reconocen porque citan "Tus datos en la app".
 */
export function mensajesParaIa<T extends MensajeGuardadoCharla>(mensajes: T[]): T[] {
  const deLaIa = (m: T | undefined) => m?.de === 'bot' && m.automatica === true && m.conDatos !== true && !(m.fuentes ?? []).some((f) => f.titulo === TITULO_DATOS_PERSONALES);
  return mensajes.filter((m, i) => deLaIa(m.de === 'yo' ? mensajes[i + 1] : m));
}
export type TurnoCharla = { de: 'yo' | 'curie'; texto: string };

/** Recorta por letras completas (un emoji no se parte a la mitad). */
const recortar = (t: string, n: number) => Array.from(t).slice(0, n).join('');

export const MAX_TURNOS_CHARLA = 4;
export const MAX_LARGO_TURNO = 300;

const sinCitas = (t: string) => t.replace(/\[\s*\d+(?:\s*[,-]\s*\d+)*\s*\]/g, '').replace(/\s+/g, ' ').trim();

/** "Entendí: …" es para la persona: a la IA le ocuparía el lugar de la respuesta. */
const sinEntendi = (t: string) => t.replace(/^Entendí: "[^\n]*"\n\n/, '');

/** Los últimos mensajes de la charla (antes de la pregunta que se está enviando), sin avisos ni errores. Quien llama decide qué mensajes entran (no entra lo que Curie arma con datos del celular). */
export function historialParaIa(mensajes: MensajeCharla[]): TurnoCharla[] {
  return mensajes
    .filter((m) => !m.aviso)
    .map((m): TurnoCharla => ({ de: m.de === 'yo' ? 'yo' : 'curie', texto: recortar(sinCitas(m.de === 'yo' ? m.texto : sinEntendi(m.texto)), MAX_LARGO_TURNO) }))
    .filter((t) => t.texto.length > 0)
    .slice(-MAX_TURNOS_CHARLA);
}

/** "Carrera: X. Plan: Y." con los nombres que la persona ya eligió en la app; null si falta alguno. */
export function perfilParaIa(carrera: string | null | undefined, plan: string | null | undefined): string | null {
  const c = recortar((carrera ?? '').replace(/\s+/g, ' ').trim(), 120);
  const p = recortar((plan ?? '').replace(/\s+/g, ' ').trim(), 120);
  return c && p ? `Carrera: ${c}. Plan: ${p}.` : null;
}
