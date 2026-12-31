import { SIN_AVISOS_ACA } from './navegador.ts';
import { momento, rango, type EventoCalendario } from './calendario.ts';

/**
 * "Recordame" en el calendario académico: guarda una fecha de la facultad en
 * tu agenda (sin hora, con aviso un día antes). Un período (inscripción,
 * aranceles) se puede recordar cuando empieza o antes de que cierre.
 */

export type ClaveRecordatorio = 'dia' | 'inicio' | 'cierre';
export type OpcionRecordatorio = { clave: ClaveRecordatorio; texto: string; dia: string; titulo: string };

/** Aviso de un recordatorio del calendario: un día antes. */
export const AVISO_RECORDATORIO = 1440;
const LARGO_TITULO = 120;

const recortar = (t: string) => (t.length > LARGO_TITULO ? `${t.slice(0, LARGO_TITULO - 1).trimEnd()}…` : t);

export function opcionesRecordatorio(e: Pick<EventoCalendario, 'desde' | 'hasta' | 'titulo'>, hoy: string): OpcionRecordatorio[] {
  const titulo = e.titulo.trim();
  if (!titulo) return [];
  const m = momento(e, hoy);
  if (m === 'pasado') return [];
  if (e.desde === e.hasta) {
    // Un día que ya es hoy no tiene "un día antes".
    return e.desde > hoy ? [{ clave: 'dia', texto: `Recordame el ${rango(e.desde, e.desde)}`, dia: e.desde, titulo: recortar(titulo) }] : [];
  }
  const res: OpcionRecordatorio[] = [];
  if (m === 'proximo') res.push({ clave: 'inicio', texto: `Cuando empieza (${rango(e.desde, e.desde)})`, dia: e.desde, titulo: recortar(`Empieza: ${titulo}`) });
  if (e.hasta > hoy) res.push({ clave: 'cierre', texto: `Antes de que cierre (${rango(e.hasta, e.hasta)})`, dia: e.hasta, titulo: recortar(`Cierra: ${titulo}`) });
  return res;
}

/** El día a las 12:00:01 (hora del celular): así la agenda lo muestra "sin hora". */
export function fechaRecordatorio(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a, m - 1, d, 12, 0, 1);
}

/** Para no guardar dos veces el mismo recordatorio. */
export const claveRecordatorio = (titulo: string, fechaIso: string) => `${titulo}|${new Date(fechaIso).toISOString().slice(0, 16)}`;

/**
 * Qué decir al guardar: el aviso llega un día antes solo si los recordatorios
 * están prendidos y todavía falta más de un día (si falta menos, el servidor
 * lo manda en la próxima vuelta, cada minuto).
 */
export function textoGuardado(fechaIso: string, recordatoriosActivos: boolean, ahora: number = Date.now(), celularBloquea: boolean | 'web' = false): string {
  if (celularBloquea === 'web') return `Listo: quedó en tu Agenda. ${SIN_AVISOS_ACA}`;
  if (celularBloquea) return 'Listo: quedó en tu Agenda. Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar aviso hasta que las actives en los ajustes del teléfono.';
  if (!recordatoriosActivos) return 'Listo: quedó en tu Agenda. Tenés los recordatorios apagados en Perfil, así que no te va a llegar aviso.';
  const momento = new Date(fechaIso).getTime() - AVISO_RECORDATORIO * 60_000;
  if (momento <= ahora) return 'Listo: quedó en tu Agenda. Como falta menos de un día, te avisamos en unos minutos.';
  return 'Listo: quedó en tu Agenda y te avisamos un día antes.';
}
