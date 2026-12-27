/**
 * Fin del semestre que elige cada estudiante (perfiles.fin_clases, AAAA-MM-DD):
 * es el último día de clases. Desde el día siguiente el horario queda vacío
 * (la base lo borra una vez por día) y no llegan más avisos de clase.
 */
import { diasEntre, type EventoCalendario } from './calendario.ts';

/** true desde el día siguiente al último día de clases. */
export function semestreTerminado(fin: string | null | undefined, hoy: string): boolean {
  return !!fin && hoy > fin;
}

/** "12/07/2027" → "2027-07-12", o null si no es una fecha válida. */
export function isoDesdeTexto(t: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "2027-07-12" → "12/07/2027" (el formato del selector de fecha). */
export function textoDesdeIso(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2027-07-12" → "12 de julio". */
export function fechaLarga(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}

/** Detalle de la opción "Fin del semestre" en la agenda. */
export function detalleFinSemestre(fin: string | null | undefined, hoy: string): string {
  if (!fin) return 'Elegí tu último día de clases: después tu horario queda vacío y dejan de llegarte avisos.';
  if (semestreTerminado(fin, hoy)) return `Terminó el ${fechaLarga(fin)}. Tu horario quedó vacío para el próximo semestre.`;
  return `Último día de clases: ${fechaLarga(fin)}. Al día siguiente se vacía tu horario.`;
}

/** Cursos que no son del semestre (los mismos que ignora el vencimiento del carnet). */
const NO_ES_DEL_SEMESTRE = /nivelaci|ingresante|admisi|probatori|cursillo/i;

/**
 * Último día de clases (AAAA-MM-DD) del semestre que ya terminó según el calendario de la facultad, o
 * null si hay clases, si ya empezaron las del siguiente o si el calendario no lo dice. Sirve para
 * preguntar en Inicio si se vacía el horario: nunca se vacía solo por esto.
 */
export function clasesTerminadas(eventos: readonly EventoCalendario[], hoy: string): string | null {
  const clases = eventos.filter((e) => e.categoria === 'clases' && !NO_ES_DEL_SEMESTRE.test(e.titulo));
  // Un semestre dura entre 60 y 180 días: una semana suelta o una fecha mal cargada no cuentan.
  const fines = clases.filter((e) => e.hasta < hoy && diasEntre(e.desde, e.hasta) >= 60 && diasEntre(e.desde, e.hasta) <= 180).map((e) => e.hasta).sort();
  const fin = fines.at(-1);
  if (!fin) return null;
  if (clases.some((e) => e.desde <= hoy && hoy <= e.hasta)) return null;
  // Desde que empiezan las que siguen, el horario puede ser el nuevo. Si ese inicio no está cargado (o el que
  // hay es de otro año), se toma el 1 de marzo o el 1 de agosto, como el vencimiento del carnet.
  const [anio, mes] = fin.split('-').map(Number);
  const siguiente = clases.map((e) => e.desde).sort().find((d) => d > fin && diasEntre(fin, d) <= 120)
    ?? (mes <= 7 ? `${anio}-08-01` : `${anio + 1}-03-01`);
  return hoy < siguiente ? fin : null;
}
