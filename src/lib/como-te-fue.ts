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

/** Minúsculas, sin tildes ni signos. "2.º", "2°", "2do" y "2da" quedan como "2do", para no confundirlos con un 2 suelto. */
const limpiar = (t: string) => t
  .replace(/(\d)\s*\.?\s*[º°ª]/g, '$1do ')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\b(\d)\.?(er|ero|era|ro|ra|do|da|to|ta)\b/g, '$1do')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const ORDINAL = '(primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|[1-4]do)';
const NUMERO = '([1-4]|i|ii|iii|iv)';
const VALOR: Readonly<Record<string, number>> = { pri: 1, seg: 2, ter: 3, cua: 4, i: 1, ii: 2, iii: 3, iv: 4 };
const valor = (x: string): number => VALOR[x] ?? VALOR[x.slice(0, 3)] ?? Number(x[0]);

/** "1er semestre", "2do llamado", "segundo año": el ordinal no es del parcial. */
const DE_OTRA_COSA = new RegExp(`\\b${ORDINAL} (semestre|cuatrimestre|llamado|periodo|ano|nivel|turno|curso|fecha|grupo|comision|unidad|tema)\\b`, 'g');
/** Lo que sigue a "parcial 1" y muestra que no es su número: otro número, una fecha o una hora. */
const NO_ES_NUMERO = '(?! (?:\\d|i+\\b|iv\\b|y\\b|e\\b|o\\b|a\\b|al\\b|am\\b|pm\\b|hs?\\b|horas?\\b|(?:de )?(?:ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)[a-z]*\\b))';

/**
 * El número del parcial que nombra un título ya limpio: 2 para "segundo parcial",
 * "2do examen parcial" o "parcial ii". null si no lo dice o si hay más de uno
 * ("parcial 1 y 2", "primer y segundo parcial"). Un número suelto delante solo
 * vale al principio: en "Física 2 - Parcial" es el de la materia.
 */
function numeroDeParcial(limpio: string): number | null {
  const t = limpio.replace(DE_OTRA_COSA, ' ').replace(/ +/g, ' ').trim();
  // "1 y 2do parcial": el primero va sin ordinal, pero son dos.
  if (new RegExp(`\\b${NUMERO} [yeoa] ${ORDINAL}\\b`).test(t)) return null;
  const sueltos = [...t.matchAll(new RegExp(`\\b${ORDINAL}\\b|\\bparcial ${NUMERO}\\b`, 'g'))].map((m) => valor(m[1] ?? m[2]));
  const pegados = [
    ...[...t.matchAll(new RegExp(`\\b${ORDINAL} (?:examen |prueba |evaluacion )?parcial\\b`, 'g'))].map((m) => valor(m[1])),
    ...[...t.matchAll(new RegExp(`^${NUMERO} parcial\\b`, 'g'))].map((m) => valor(m[1])),
    ...[...t.matchAll(new RegExp(`\\bparcial (?:n |nro |numero )?${NUMERO}\\b${NO_ES_NUMERO}`, 'g'))].map((m) => valor(m[1])),
    ...[...t.matchAll(new RegExp(`\\bparcial ${ORDINAL}\\b${NO_ES_NUMERO}`, 'g'))].map((m) => valor(m[1])),
  ];
  // Todo número que se nombre cuenta: "primer y segundo parcial" o "parcial 1 y parcial 2" son dos.
  return pegados.length > 0 && new Set([...sueltos, ...pegados]).size === 1 ? pegados[0] : null;
}

const unico = <T,>(lista: readonly T[]): T | null => (lista.length === 1 ? lista[0] : null);
/** Queda algún número en el título: puede ser de otra evaluación o de la materia. */
const conNumeros = (t: string) => new RegExp(`\\d|\\b(i|ii|iii|iv|${ORDINAL.slice(1, -1)})\\b`).test(t);

/**
 * La evaluación sin nota a la que corresponde un examen de la agenda, por su
 * título ("Segundo parcial", "2do parcial de Orgánica", "Laboratorio"). Primero se
 * decide el tipo (Recu, Regu, laboratorio o parcial) y se busca solo ahí. Tiene que
 * quedar una sola candidata, contando también las que ya tienen nota: ante la duda
 * devuelve null, para no cargar la nota en el parcial equivocado. Por eso "Parcial"
 * a secas no elige ninguno: puede ser uno que ya se cargó.
 */
export function pendienteDelExamen<T extends EvaluacionLista>(titulo: string, evaluaciones: readonly T[]): T | null {
  const t = limpiar(titulo);
  const sinNota = (e: T | null): T | null => (e && !e.rendida && !e.falto ? e : null);
  if (!t || /\bfinal(es)?\b/.test(t)) return null;

  const recu = /\brecu(p[a-z]*)?\b/.test(t);
  const regu = /\bregu(lariz[a-z]*)?\b/.test(t);
  const lab = /\blab(s|oratorios?)?\b/.test(t);
  if (Number(recu) + Number(regu) + Number(lab) > 1) return null;
  const delTipo = evaluaciones.filter((e) =>
    recu ? esRecuperatorio(e) : regu ? esRegularizacion(e) : lab ? e.componente === 'laboratorio' : e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e));

  // Se llama igual.
  const iguales = delTipo.filter((e) => limpiar(e.nombre) === t);
  if (iguales.length) return sinNota(unico(iguales));
  // De Recu o Regu hay uno solo por cursada, aunque el título diga de qué parcial es.
  if (recu || regu) return sinNota(unico(delTipo));

  const parcial = /\bparcial(es)?\b/.test(t);
  if (parcial && !lab) {
    const n = numeroDeParcial(t);
    return n == null ? null : sinNota(unico(delTipo.filter((e) => numeroDeParcial(limpiar(e.nombre)) === n)));
  }
  // El nombre está dentro del título ("Seminario 2 de Bioquímica") y no queda otro número suelto.
  const nombradas = delTipo.filter((e) => {
    const n = limpiar(e.nombre);
    return n !== '' && ` ${t} `.includes(` ${n} `) && !conNumeros(` ${t} `.replace(` ${n} `, ' '));
  });
  if (nombradas.length) return sinNota(unico(nombradas));
  return lab && !conNumeros(t) ? sinNota(unico(delTipo)) : null;
}

/** Guarda los ids ya respondidos, sin crecer para siempre. */
export function agregarVisto(vistos: readonly string[], id: string, tope = 60): string[] {
  return [...vistos.filter((v) => v !== id), id].slice(-tope);
}
