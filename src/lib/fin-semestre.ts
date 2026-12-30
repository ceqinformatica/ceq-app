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
/** Un semestre cargado en tramos (por un receso, por ejemplo) sigue siendo uno si entre ellos no pasan más días que estos. */
const RECESO_MAXIMO = 21;

/** Los períodos de clases del calendario de la facultad, en orden: los tramos de un mismo semestre van juntos. */
export function tramosDeClases(eventos: readonly EventoCalendario[]): { desde: string; hasta: string; semestre: number | null }[] {
  const tramos: { desde: string; hasta: string; semestre: number | null }[] = [];
  for (const e of eventos.filter((x) => x.categoria === 'clases' && !NO_ES_DEL_SEMESTRE.test(x.titulo)).sort((a, b) => a.desde.localeCompare(b.desde))) {
    const t = tramos.at(-1);
    if (t && diasEntre(t.hasta, e.desde) <= RECESO_MAXIMO) {
      if (e.hasta > t.hasta) t.hasta = e.hasta;
      t.semestre ??= e.semestre;
    } else tramos.push({ desde: e.desde, hasta: e.hasta, semestre: e.semestre });
  }
  return tramos;
}

/** Un semestre dura entre 60 y 180 días: una semana suelta o una fecha mal cargada no cuentan. */
export const duraUnSemestre = (desde: string, hasta: string): boolean => {
  const dias = diasEntre(desde, hasta);
  return dias >= 60 && dias <= 180;
};

/**
 * Último día de clases (AAAA-MM-DD) del semestre que ya terminó según el calendario de la facultad, o
 * null si hay clases, si ya empezaron las del siguiente o si el calendario no lo dice. Sirve para
 * preguntar en Inicio si se vacía el horario: nunca se vacía solo por esto.
 */
export function clasesTerminadas(eventos: readonly EventoCalendario[], hoy: string): string | null {
  const tramos = tramosDeClases(eventos);
  const fin = tramos.filter((t) => t.hasta < hoy && duraUnSemestre(t.desde, t.hasta)).at(-1)?.hasta;
  if (!fin || tramos.some((t) => t.desde <= hoy && hoy <= t.hasta)) return null;
  // Desde que empiezan las que siguen, el horario puede ser el nuevo. Si ese inicio no está cargado (o el que
  // hay es de otro año), se toma lo más temprano que acepta el vencimiento del carnet: 15 de febrero o 15 de julio.
  const [anio, mes] = fin.split('-').map(Number);
  const siguiente = tramos.find((t) => t.desde > fin && diasEntre(fin, t.desde) <= 120)?.desde
    ?? (mes <= 7 ? `${anio}-07-15` : `${anio + 1}-02-15`);
  return hoy < siguiente ? fin : null;
}

/** El primer momento después de ese día, en hora de Paraguay: lo cargado desde ahí ya es del horario nuevo. */
export const desdeElDiaSiguiente = (dia: string): string => new Date(Date.parse(`${dia}T00:00:00-03:00`) + 86_400_000).toISOString();

/**
 * true si se sabe que todas esas clases son del semestre que terminó en `fin`. Con una sola cargada o cambiada
 * después, o sin el dato (copia vieja, o falta la migración), false: ante la duda no se ofrece vaciar el horario.
 */
export function horarioDelSemestreTerminado(horario: readonly { cambiada_el?: string | null }[], fin: string): boolean {
  const nuevas = Date.parse(desdeElDiaSiguiente(fin));
  return horario.length > 0 && horario.every((h) => h.cambiada_el === null || (h.cambiada_el !== undefined && Date.parse(h.cambiada_el) < nuevas));
}
