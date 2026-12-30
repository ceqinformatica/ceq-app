/**
 * "Semana 6 de 15" para Inicio. Las semanas salen del calendario de la facultad (categoría "clases"), de lunes a
 * domingo, y son las mismas para todos. El fin de clases que elige cada estudiante en la Agenda no cambia esa
 * cuenta: solo dice cuándo terminan las suyas, y desde el día siguiente la tarjeta no se muestra.
 * Sin las fechas no se inventa nada: null. Sin React Native, para node --test.
 */
import { diasEntre, type EventoCalendario } from './calendario.ts';
import { duraUnSemestre, fechaLarga, tramosDeClases } from './fin-semestre.ts';

export interface AvanceSemestre {
  semana: number;
  total: number;
  /** "1.er semestre", o null si el calendario no dice cuál es. */
  semestre: string | null;
  /** "Faltan 9 semanas para terminar las clases." */
  falta: string;
}

/** El lunes de esa semana como cantidad de días, para contar semanas. */
const lunesDe = (iso: string): string => {
  const f = new Date(`${iso}T00:00:00Z`);
  f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
  return f.toISOString().slice(0, 10);
};

/** En qué semana de clases cae ese día, contando desde la primera (1). */
const semanaDe = (inicio: string, dia: string): number => Math.floor(diasEntre(lunesDe(inicio), dia) / 7) + 1;

const NOMBRE_SEMESTRE: Record<number, string> = { 1: '1.er semestre', 2: '2.º semestre' };

/** `finPropio`: el último día de clases que eligió el estudiante (perfiles.fin_clases), si eligió uno. */
export function avanceSemestre(eventos: readonly EventoCalendario[], hoy: string, finPropio?: string | null): AvanceSemestre | null {
  const tramo = tramosDeClases(eventos).filter((t) => t.desde <= hoy).at(-1);
  if (!tramo) return null;
  // Una fecha de otro semestre (quedó de antes, o demasiado lejos) no cuenta.
  const propio = finPropio && finPropio >= tramo.desde && diasEntre(tramo.desde, finPropio) <= 180 ? finPropio : null;
  if (propio && hoy > propio) return null;
  // Si el calendario trae solo el inicio de clases, el final es el que eligió el estudiante.
  const fin = duraUnSemestre(tramo.desde, tramo.hasta) ? tramo.hasta : propio && duraUnSemestre(tramo.desde, propio) ? propio : null;
  if (!fin || hoy > fin) return null;
  const semana = semanaDe(tramo.desde, hoy);
  const total = semanaDe(tramo.desde, fin);
  const faltan = total - semana;
  const falta = propio && propio !== fin
    ? `Tus clases terminan el ${fechaLarga(propio)}.`
    : faltan === 0 ? 'Es la última semana de clases.'
      : faltan === 1 ? 'Falta 1 semana para terminar las clases.'
        : `Faltan ${faltan} semanas para terminar las clases.`;
  return { semana, total, semestre: tramo.semestre ? NOMBRE_SEMESTRE[tramo.semestre] ?? null : null, falta };
}
