/**
 * Respuestas de Curie sobre la agenda propia: qué clases hay un día y cuál es el próximo examen.
 * Puro: recibe los datos ya cargados y devuelve el texto.
 */
import type { DiaPedido } from './curie-entender.ts';

export type ClaseHoy = { titulo: string; hora_inicio: string; hora_fin: string; aula: string | null; dia_semana: number };
export type EventoAgenda = { titulo: string; tipo: string; fecha: string; materia?: string | null };

const hora = (t: string) => t.slice(0, 5);

/** `cuando`: "Hoy", "Mañana", "El lunes"… `libre`: el feriado o asueto de ese día ("Feriado: Navidad"): el horario semanal no cuenta. `sinCalendario`: no hay feriados cargados de ese año. */
export function textoClases(clases: ClaseHoy[], cuando = 'Hoy', libre: string | null = null, sinCalendario = false): string {
  if (libre) return `${cuando} no hay clases. ${libre}.`;
  if (clases.length === 0) return `${cuando} no tenés clases cargadas en tu agenda. Si te falta alguna, agregala desde la Agenda.`;
  const ordenadas = [...clases].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  const filas = ordenadas.map((c) => `- ${hora(c.hora_inicio)} a ${hora(c.hora_fin)}: ${c.titulo}${c.aula ? ` (${c.aula})` : ''}`);
  const aviso = sinCalendario ? '\n\nEs según tu horario de siempre: no tengo los feriados de ese año, así que confirmá si ese día hay clases.' : '';
  return `${cuando} ${sinCalendario ? 'tendrías' : 'tenés'} ${clases.length === 1 ? '1 clase' : `${clases.length} clases`}:\n${filas.join('\n')}${aviso}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** El día de la semana (1 lunes a 7 domingo), a cuántos días está y cómo se nombra, contando desde `hoy` (también 1 a 7). */
export function diaPedido(d: DiaPedido, hoy: number): { dia: number; en: number; cuando: string } {
  if ('semana' in d) return { dia: d.semana, en: (d.semana - hoy + 7) % 7, cuando: d.semana === hoy ? 'Hoy' : `El ${DIAS[d.semana % 7]}` };
  return { dia: ((hoy - 1 + d.en) % 7) + 1, en: d.en, cuando: ['Hoy', 'Mañana', 'Pasado mañana'][d.en] ?? 'Ese día' };
}

/** "lunes 8 de febrero a las 08:00". */
export const fechaLarga = (f: Date, sinHora: boolean) =>
  `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}${sinHora ? '' : ` a las ${horaDe(f)}`}`;

/** Los exámenes de la agenda que caen ese día, para sumarlos a las clases. Null si no hay. */
export function textoExamenesDelDia(eventos: EventoAgenda[], fecha: Date, sinHora: (iso: string) => boolean, cuando = 'Ese día'): string | null {
  const ese = eventos.filter((e) => e.tipo === 'examen' && new Date(e.fecha).toDateString() === fecha.toDateString()).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!ese.length) return null;
  return `${cuando} tenés ${ese.length === 1 ? 'un examen' : `${ese.length} exámenes`}:\n${ese.map((e) => `- ${sinHora(e.fecha) ? '' : `${horaDe(new Date(e.fecha))}: `}${nombreExamen(e)}`).join('\n')}`;
}
const horaDe = (f: Date) => `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
const nombreExamen = (e: EventoAgenda) => (e.materia && !e.titulo.toLowerCase().includes(e.materia.toLowerCase()) ? `${e.titulo} de ${e.materia}` : e.titulo);

/** Cuántos exámenes más se nombran después del próximo. */
const MAX_DESPUES = 4;

/** `sinHora`: la fecha se cargó sin hora (la app la guarda a las 12:00:01). */
export function textoProximoExamen(eventos: EventoAgenda[], ahora: Date, sinHora: (iso: string) => boolean): string {
  const inicioDeHoy = new Date(ahora);
  inicioDeHoy.setHours(0, 0, 0, 0);
  const examenes = eventos
    .filter((e) => e.tipo === 'examen' && !Number.isNaN(new Date(e.fecha).getTime()) && new Date(e.fecha) >= (sinHora(e.fecha) ? inicioDeHoy : ahora))
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
  if (examenes.length === 0) return 'No tenés exámenes cargados en tu agenda de hoy en adelante. Cargalos desde la Agenda o mirá las fechas de finales del CEQ.';
  const describir = (e: EventoAgenda) => describirExamen(e, inicioDeHoy, sinHora);
  const resto = examenes.slice(1);
  const despues = resto.length ? `\n\nDespués tenés:\n${resto.slice(0, MAX_DESPUES).map((e) => `- ${describir(e)}`).join('\n')}${resto.length > MAX_DESPUES ? `\n- y ${resto.length - MAX_DESPUES} más en tu agenda` : ''}` : '';
  return `Tu próximo examen es ${describir(examenes[0])}.${despues}`;
}

function describirExamen(e: EventoAgenda, inicioDeHoy: Date, sinHora: (iso: string) => boolean): string {
  const f = new Date(e.fecha);
  const dias = Math.round((new Date(f).setHours(0, 0, 0, 0) - inicioDeHoy.getTime()) / 86_400_000);
  const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
  return `${nombreExamen(e)}: ${fechaLarga(f, sinHora(e.fecha))} (${cuando})`;
}
