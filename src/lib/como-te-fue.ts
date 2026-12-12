import { haceCuanto } from './hace-cuanto.ts';

/**
 * "¿Cómo te fue?": un examen de la agenda que ya pasó, de una materia que
 * estás cursando, todavía puede no tener su nota en Firma. Inicio pregunta
 * por cada examen hasta que tocás "Ya la cargué" o la materia queda con todas
 * sus notas cargadas.
 */

/** Días hacia atrás en los que se pregunta por un examen. */
export const DIAS_PREGUNTA = 10;

export type ExamenPasado = { id: string; materia_id: string; titulo: string; fecha: string };
/** Cómo están las notas de una materia que cursás (evaluaciones guardadas). */
export type NotasMateria = { nombre: string; pendientes: number; rendidas: number };
export type PreguntaNota = { eventoId: string; materiaId: string; materia: string; titulo: string; fecha: string; hace: string };

export function preguntasDeNota(
  examenes: ExamenPasado[],
  materias: Map<string, NotasMateria>,
  vistos: ReadonlySet<string>,
  ahora: Date = new Date(),
  max = 2,
): PreguntaNota[] {
  const limite = ahora.getTime() - DIAS_PREGUNTA * 86_400_000;
  return examenes
    .filter((e) => {
      const t = new Date(e.fecha).getTime();
      if (!Number.isFinite(t) || t >= ahora.getTime() || t < limite) return false;
      if (vistos.has(e.id)) return false;
      const m = materias.get(e.materia_id);
      // Sin la materia en curso (aprobada, firmada, de otra carrera) no se pregunta.
      if (!m) return false;
      // Todo cargado: hay notas y ninguna evaluación esperando la suya.
      return !(m.pendientes === 0 && m.rendidas > 0);
    })
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
    .slice(0, max)
    .map((e) => ({
      eventoId: e.id,
      materiaId: e.materia_id,
      materia: materias.get(e.materia_id)!.nombre,
      titulo: e.titulo.trim() || 'Examen',
      fecha: e.fecha,
      hace: textoHace(e.fecha, ahora),
    }));
}

/** "hoy", "ayer", "hace 3 días" o "el 3/12" (para "Fue …"). */
function textoHace(fecha: string, ahora: Date): string {
  const h = haceCuanto(fecha, ahora);
  return /^\d/.test(h) ? `el ${h.split('/').slice(0, 2).join('/')}` : h.toLowerCase();
}

/** Guarda los ids ya respondidos, sin crecer para siempre. */
export function agregarVisto(vistos: readonly string[], id: string, tope = 60): string[] {
  return [...vistos.filter((v) => v !== id), id].slice(-tope);
}
