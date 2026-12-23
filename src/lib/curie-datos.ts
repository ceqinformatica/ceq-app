/**
 * Lo que Curie sabe de tu carrera. Puro: recibe las materias ya cargadas.
 * El resumen se arma en el celular y, solo cuando la pregunta es sobre tu situación, viaja a la función
 * de Supabase y de ahí al servicio de IA. Nunca incluye nombre, cédula ni correo: solo materias, estados y notas.
 */
export type EstadoResumen = 'pendiente' | 'cursando' | 'firmada' | 'aprobada';
export type MateriaResumen = { nombre: string; semestre: number; estado: EstadoResumen; nota: number | null; optativa: boolean };

/** Largo máximo del resumen (la función de Supabase lo vuelve a controlar). */
export const MAX_CONTEXTO = 3000;

const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** ¿La pregunta es sobre la situación de la persona? Si no, no se manda nada de su carrera. */
export function preguntaPersonal(texto: string): boolean {
  return /\b(mi|mis|me|tengo|llevo|curso|cursando|cursada|aprobe|aprobada|aprobadas|falta|faltan|puedo|debo|rindo|rendir|firme|firmada|firmadas|promedio|nota|notas|situacion|habilita|habilitan|correlativa|correlativas)\b/.test(sinAcentos(texto));
}

const lista = (materias: MateriaResumen[], conNota: boolean) =>
  materias.map((m) => (conNota && m.nota != null ? `${m.nombre} (nota ${m.nota})` : m.nombre));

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

export function resumenAcademico(carrera: string | null, plan: string | null, materias: MateriaResumen[], promedio: number | null): string {
  const por = (e: EstadoResumen) => materias.filter((m) => m.estado === e).sort((a, b) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre));
  const cursando = por('cursando');
  const firmadas = por('firmada');
  const aprobadas = por('aprobada');
  const pendientes = por('pendiente');
  const partes = [
    `Carrera: ${carrera ?? 'sin dato'}. Plan: ${plan ?? 'sin dato'}.`,
    promedio != null ? `Promedio de notas finales: ${promedio.toFixed(2).replace('.', ',')}.` : null,
    `Cursando (${cursando.length}): ${cursando.length ? recortar(lista(cursando, false), 600) : 'ninguna'}.`,
    `Firmadas, falta el final (${firmadas.length}): ${firmadas.length ? recortar(lista(firmadas, false), 500) : 'ninguna'}.`,
    `Aprobadas (${aprobadas.length}): ${aprobadas.length ? recortar(lista(aprobadas, true), 1000) : 'ninguna'}.`,
    `Pendientes, todavía no cursadas (${pendientes.length}): ${pendientes.length ? recortar(lista(pendientes, false), 700) : 'ninguna'}.`,
  ].filter((p): p is string => p !== null);
  return partes.join('\n').slice(0, MAX_CONTEXTO);
}

/** Respuesta local a "¿qué materias llevo?". */
export function textoMateriasCursando(materias: MateriaResumen[]): string {
  const c = materias.filter((m) => m.estado === 'cursando').sort((a, b) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre));
  const f = materias.filter((m) => m.estado === 'firmada').sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (!c.length && !f.length) return 'No tenés materias marcadas como cursando ni firmadas. Marcalas desde Mi carrera o importá tu extracto del EALU.';
  const partes: string[] = [];
  if (c.length) partes.push(`Estás cursando ${c.length === 1 ? '1 materia' : `${c.length} materias`}:\n${c.map((m) => `• ${m.nombre}`).join('\n')}`);
  if (f.length) partes.push(`Firmadas, con el final pendiente:\n${f.map((m) => `• ${m.nombre}`).join('\n')}`);
  return partes.join('\n\n');
}
