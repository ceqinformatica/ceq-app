/**
 * Compara lo cargado con el PDF original, para encontrar errores más rápido
 * (pedido de Josie, 30/12/2026). Solo con PDF que traen texto: en uno
 * escaneado el OCR se equivoca y acusaría errores que no hay, así que ahí la
 * comparación la hace la persona, mirando las dos cosas juntas.
 *
 * Lo que dice es para mirar: nada se corrige ni se agrega solo.
 */
import { clave, isoATexto, leerHorarioFinales, type FichaMateria, type FilaFinal } from './horario-finales.ts';
import { leerHorarioClases, NOMBRE_DIA, type ClaseLeida } from './horario-clases.ts';
import type { FilaDoc } from './ocr/documento.ts';
import type { TipoClase } from './tipo-clase.ts';

interface FinalCargado { clave: string; materia: string | null; fecha: string; hora: string | null; planes?: number[] }
interface ClaseCargada { clave: string; materia: string | null; dia_semana: number; hora_inicio: string; hora_fin: string }

export interface FinalDelPdf { materia: string; fecha: string; hora: string | null; llamado: number; llamadoEscrito: boolean; planes: number[]; opuesto: boolean; origen: string }
export interface ClaseDelPdf { materia: string; dia: number; inicio: string; fin: string; nivel: number | null; seccion: string | null; tipo: TipoClase | null; aula: string | null; origen: string }

export interface Comparacion<F> {
  /**
   * 'ok': se pudo comparar. 'otro': casi nada coincide, parece el PDF de otro
   * horario. 'no': la app no entendió el PDF y no puede decir nada.
   */
  estado: 'ok' | 'otro' | 'no';
  /** Filas cargadas que en el PDF no están así: clave de la fila → qué dice el PDF. */
  distintas: Map<string, string>;
  /** Lo que está en el PDF y no se cargó. */
  faltan: F[];
  /** Filas que coinciden. */
  iguales: number;
}

/** Con menos de esto igual, el problema es el PDF entero y no cada fila. */
const MINIMO = 0.3;

function concluir<F>(total: number, leidas: number, r: Comparacion<F>): Comparacion<F> {
  if (!total || leidas < Math.min(3, total)) return { estado: 'no', distintas: new Map(), faltan: [], iguales: 0 };
  if (r.iguales < total * MINIMO) return { estado: 'otro', distintas: new Map(), faltan: [], iguales: r.iguales };
  return r;
}

const seCruzan = (a: number[] | undefined, b: number[] | undefined) => !a?.length || !b?.length || a.some((x) => b.includes(x));
const lista = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);

/** Las fechas que la app saca del texto del PDF, con la materia segura. Aparte de comparar, para no releer el PDF con cada cambio. */
export function finalesDelPdf(texto: string, ctx: { fichas: FichaMateria[]; planes?: number[]; hoy?: Date }): FilaFinal[] {
  return leerHorarioFinales(texto, [...new Set(ctx.fichas.map((f) => f.nombre))], ctx.hoy ?? new Date(), { fichas: ctx.fichas, planes: ctx.planes }).filas.filter((f) => f.materia && !f.deducida);
}

export function compararFinales(filas: FinalCargado[], pdf: FilaFinal[]): Comparacion<FinalDelPdf> {
  const con = filas.filter((f) => f.materia);
  const distintas = new Map<string, string>();
  let iguales = 0;
  for (const f of con) {
    const suyas = pdf.filter((p) => clave(p.materia!) === clave(f.materia!) && seCruzan(p.planes, f.planes));
    const ese = suyas.filter((p) => p.fecha === f.fecha);
    if (!suyas.length) distintas.set(f.clave, `No encontramos ${f.materia} en el PDF.`);
    else if (!ese.length) distintas.set(f.clave, `${f.materia}: cargado el ${isoATexto(f.fecha)}, y en el PDF figura el ${lista([...new Set(suyas.map((p) => isoATexto(p.fecha)))])}.`);
    else if (f.hora && ese.every((p) => p.hora && p.hora !== f.hora)) distintas.set(f.clave, `${f.materia}, ${isoATexto(f.fecha)}: cargado a las ${f.hora}, y en el PDF figura a las ${lista([...new Set(ese.map((p) => p.hora!))])}.`);
    else iguales++;
  }
  const faltan = pdf
    .filter((p) => !con.some((f) => clave(f.materia!) === clave(p.materia!) && f.fecha === p.fecha && seCruzan(p.planes, f.planes)))
    .map((p) => ({ materia: p.materia!, fecha: p.fecha, hora: p.hora, llamado: p.llamado, llamadoEscrito: Boolean(p.llamadoEscrito), planes: p.planes ?? [], opuesto: Boolean(p.opuesto), origen: p.origen }));
  return concluir(con.length, pdf.length, { estado: 'ok', distintas, faltan, iguales });
}

/** Una fecha que falta, lista para agregarla. Si el PDF dice el llamado, se queda con ese; si no, lo numera la app con las demás. */
export function filaQueFalta(f: FinalDelPdf) {
  return { materia: f.materia, llamado: f.llamado, auto: !f.llamadoEscrito, fecha: f.fecha, hora: f.hora, aula: null, planes: f.planes, opuesto: f.opuesto, origen: f.origen };
}

export function clasesDelPdf(doc: FilaDoc[], ctx: { fichas: FichaMateria[]; plan: number | null }): ClaseLeida[] {
  const nombres = [...new Set(ctx.fichas.filter((f) => ctx.plan == null || f.plan === ctx.plan).map((f) => f.nombre))];
  return leerHorarioClases(doc, nombres, ctx.plan, ctx.fichas).clases.filter((c) => c.materia && nombres.includes(c.materia));
}

export function compararClases(filas: ClaseCargada[], pdf: ClaseLeida[]): Comparacion<ClaseDelPdf> {
  const con = filas.filter((f) => f.materia);
  const distintas = new Map<string, string>();
  let iguales = 0;
  for (const f of con) {
    const suyas = pdf.filter((p) => clave(p.materia!) === clave(f.materia!));
    const esas = suyas.filter((p) => p.dia === f.dia_semana);
    // El lector une dos bloques seguidos (07:00 a 08:30 y 08:30 a 10:00): alcanza con que la clase esté adentro.
    if (esas.some((p) => p.inicio <= f.hora_inicio && f.hora_fin <= p.fin)) iguales++;
    else if (!suyas.length) distintas.set(f.clave, `No encontramos ${f.materia} en el PDF.`);
    else {
      const cuales = (esas.length ? esas : suyas).map((p) => `${NOMBRE_DIA[p.dia].toLowerCase()} de ${p.inicio} a ${p.fin}`);
      distintas.set(f.clave, `${f.materia}: cargada el ${NOMBRE_DIA[f.dia_semana].toLowerCase()} de ${f.hora_inicio} a ${f.hora_fin}, y en el PDF figura ${lista([...new Set(cuales)])}.`);
    }
  }
  const faltan = pdf
    .filter((p) => {
      const suyas = con.filter((f) => clave(f.materia!) === clave(p.materia!) && f.dia_semana === p.dia);
      return !(suyas.some((f) => f.hora_inicio === p.inicio) && suyas.some((f) => f.hora_fin === p.fin));
    })
    // Si esa clase ya figura como distinta (otra hora el mismo día), no se cuenta dos veces.
    .filter((p) => !con.some((f) => distintas.has(f.clave) && clave(f.materia!) === clave(p.materia!) && f.dia_semana === p.dia))
    .map((p) => ({ materia: p.materia!, dia: p.dia, inicio: p.inicio, fin: p.fin, nivel: p.nivel, seccion: p.seccion, tipo: p.tipo, aula: p.aula, origen: p.origen }));
  return concluir(con.length, pdf.length, { estado: 'ok', distintas, faltan, iguales });
}
