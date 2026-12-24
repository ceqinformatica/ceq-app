import { haceCuanto } from './hace-cuanto.ts';
import { esRecuperatorio, esRegularizacion } from './reglamento-fcq.ts';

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

type EvaluacionLista = { id: string; nombre: string; componente: string; rendida: boolean; falto?: boolean | null };

/** Días hacia atrás en que un examen de la agenda cuenta como el de esta cursada (un semestre, no el anterior). */
export const DIAS_EXAMEN_DE_LA_CURSADA = 120;

const limpiar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const ORDINALES: readonly RegExp[] = [
  /\b(primer|primero|1er|1ro)\b|\b(1|i) parcial\b|\bparcial (1|i)\b/,
  /\b(segundo|2do)\b|\b(2|ii) parcial\b|\bparcial (2|ii)\b/,
  /\b(tercer|tercero|3er|3ro)\b|\b(3|iii) parcial\b|\bparcial (3|iii)\b/,
  /\b(cuarto|4to)\b|\b(4|iv) parcial\b|\bparcial (4|iv)\b/,
];
/** 1 para "Primer parcial", 2 para "2.º parcial"… El número suelto no cuenta: "Parcial de Física 1" habla de la materia. */
const ordinal = (limpio: string): number | null => {
  const i = ORDINALES.findIndex((r) => r.test(limpio));
  return i === -1 ? null : i + 1;
};

/**
 * La evaluación sin nota a la que corresponde un examen de la agenda, por su
 * título ("Segundo parcial", "2do parcial de Orgánica", "Laboratorio"). null si
 * no se puede saber, si ya tiene nota o si es un final: ante la duda no se elige
 * ninguna, para no cargar la nota en el parcial equivocado.
 */
export function pendienteDelExamen<T extends EvaluacionLista>(titulo: string, evaluaciones: readonly T[]): T | null {
  const t = limpiar(titulo);
  if (/\bfinal(es)?\b/.test(t)) return null;
  const sinNota = (e: T | undefined): T | null => (e && !e.rendida && !e.falto ? e : null);
  const mismoNombre = evaluaciones.find((e) => limpiar(e.nombre) !== '' && ` ${t} `.includes(` ${limpiar(e.nombre)} `));
  if (mismoNombre) return sinNota(mismoNombre);
  if (/\brecu/.test(t)) return sinNota(evaluaciones.find((e) => esRecuperatorio(e)));
  if (/\bregu/.test(t)) return sinNota(evaluaciones.find((e) => esRegularizacion(e)));
  if (/\blab/.test(t)) return sinNota(evaluaciones.find((e) => e.componente === 'laboratorio' && !e.rendida));
  const parciales = evaluaciones.filter((e) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e));
  const n = ordinal(t);
  if (n != null) return sinNota(parciales.find((e) => ordinal(limpiar(e.nombre)) === n));
  const pendientes = parciales.filter((e) => sinNota(e));
  // "Parcial" a secas es el próximo sin nota; con otro nombre, solo si queda uno.
  return pendientes.length === 1 || /\bparcial\b/.test(t) ? pendientes[0] ?? null : null;
}

/** Guarda los ids ya respondidos, sin crecer para siempre. */
export function agregarVisto(vistos: readonly string[], id: string, tope = 60): string[] {
  return [...vistos.filter((v) => v !== id), id].slice(-tope);
}
