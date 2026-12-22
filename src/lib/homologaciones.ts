/**
 * Homologación de materias: qué se reconoce de un plan en otro.
 * Los datos viven en la tabla `homologaciones` y se editan desde el panel del CEQ.
 * Este archivo solo tiene lógica pura (agrupar, buscar, validar el formulario).
 */
import { normalizar } from './tramites.ts';

export type HomologacionNueva = {
  carrera: string;
  plan_origen: string;
  plan_destino: string;
  materia_origen: string;
  materia_destino: string;
  nivel_origen: string | null;
  nivel_destino: string | null;
  nota: string | null;
  fuente: string;
};
export type HomologacionDb = HomologacionNueva & { id: string; clave: string | null; publicado: boolean; orden: number; updated_at: string };

/** Carreras de la FCQ-UNA, por sigla. Una sigla que no esté acá se muestra tal cual. */
export const CARRERAS_FCQ: Record<string, string> = {
  F: 'Farmacia',
  B: 'Bioquímica',
  IQ: 'Ingeniería Química',
  QI: 'Química Industrial',
  CTA: 'Ciencia y Tecnología de Alimentos',
  N: 'Nutrición',
  IA: 'Ingeniería de Alimentos',
};
export const nombreCarrera = (sigla: string) => CARRERAS_FCQ[sigla] ?? sigla;

export const FUENTE_OFICIAL_2008_2018 = 'Res. CSU N.º 0506-00-2019, Anexo A';
export const LIMITE_MATERIA_HOMOLOGACION = 200;
export const LIMITE_NOTA_HOMOLOGACION = 400;

export interface GrupoHomologacion { clave: string; origen: string; destino: string; filas: HomologacionDb[]; fuentes: string[] }

const porOrden = (a: HomologacionDb, b: HomologacionDb) => a.orden - b.orden || a.materia_destino.localeCompare(b.materia_destino, 'es');

/** Siglas con al menos una fila, en el orden de CARRERAS_FCQ y después las demás. */
export function carrerasConDatos(filas: HomologacionDb[]): string[] {
  const hay = new Set(filas.map((f) => f.carrera));
  const conocidas = Object.keys(CARRERAS_FCQ).filter((s) => hay.has(s));
  const otras = [...hay].filter((s) => !(s in CARRERAS_FCQ)).sort();
  return [...conocidas, ...otras];
}

/** Filas de una carrera (y búsqueda opcional), agrupadas por par de planes. */
export function agruparHomologaciones(filas: HomologacionDb[], carrera: string, busqueda = ''): GrupoHomologacion[] {
  const q = normalizar(busqueda);
  const grupos = new Map<string, GrupoHomologacion>();
  for (const f of [...filas].filter((x) => x.carrera === carrera).sort(porOrden)) {
    if (q && !normalizar(`${f.materia_origen} ${f.materia_destino} ${f.nota ?? ''}`).includes(q)) continue;
    const clave = `${f.plan_origen}>${f.plan_destino}`;
    let g = grupos.get(clave);
    if (!g) grupos.set(clave, (g = { clave, origen: f.plan_origen, destino: f.plan_destino, filas: [], fuentes: [] }));
    g.filas.push(f);
    if (f.fuente && !g.fuentes.includes(f.fuente)) g.fuentes.push(f.fuente);
  }
  return [...grupos.values()].sort((a, b) => a.origen.localeCompare(b.origen) || a.destino.localeCompare(b.destino));
}

/** Nivel para mostrar: "3" pasa a "Nivel 3"; un texto libre ("curso de ingreso y 1") solo lleva mayúscula inicial. */
export function etiquetaNivel(n: string | null | undefined): string | null {
  const t = (n ?? '').trim();
  if (!t) return null;
  return /^\d+$/.test(t) ? `Nivel ${t}` : t.charAt(0).toUpperCase() + t.slice(1);
}

export interface FormularioHomologacion {
  carrera: string; plan_origen: string; plan_destino: string; materia_origen: string; materia_destino: string;
  nivel_origen: string; nivel_destino: string; nota: string; fuente: string;
}

const recortar = (s: string) => s.trim().replace(/\s+/g, ' ');

export function aFormulario(h: HomologacionDb): FormularioHomologacion {
  return {
    carrera: h.carrera, plan_origen: h.plan_origen, plan_destino: h.plan_destino, materia_origen: h.materia_origen, materia_destino: h.materia_destino,
    nivel_origen: h.nivel_origen ?? '', nivel_destino: h.nivel_destino ?? '', nota: h.nota ?? '', fuente: h.fuente,
  };
}

export function validarHomologacion(f: FormularioHomologacion): { fila: HomologacionNueva } | { error: string } {
  const carrera = recortar(f.carrera).toUpperCase();
  const origen = recortar(f.plan_origen);
  const destino = recortar(f.plan_destino);
  const mo = recortar(f.materia_origen);
  const md = recortar(f.materia_destino);
  const fuente = recortar(f.fuente);
  const nota = f.nota.trim();
  if (!carrera || carrera.length > 12) return { error: 'Elegí la carrera.' };
  if (!origen || !destino) return { error: 'Escribí los dos planes (por ejemplo 2018 y 2026).' };
  if (origen.length > 20 || destino.length > 20) return { error: 'El nombre del plan es demasiado largo.' };
  if (normalizar(origen) === normalizar(destino)) return { error: 'Los dos planes tienen que ser distintos.' };
  if (!mo) return { error: 'Escribí la materia del plan de origen.' };
  if (!md) return { error: 'Escribí la materia que se reconoce en el plan de destino.' };
  if (mo.length > LIMITE_MATERIA_HOMOLOGACION || md.length > LIMITE_MATERIA_HOMOLOGACION) return { error: 'El nombre de la materia es demasiado largo.' };
  if (nota.length > LIMITE_NOTA_HOMOLOGACION) return { error: `La aclaración admite hasta ${LIMITE_NOTA_HOMOLOGACION} letras.` };
  if (!fuente) return { error: 'Indicá de dónde sale (resolución o nota de Secretaría Académica).' };
  if (fuente.length > 200) return { error: 'La fuente es demasiado larga.' };
  const niv = (v: string) => recortar(v).slice(0, 40) || null;
  return { fila: { carrera, plan_origen: origen, plan_destino: destino, materia_origen: mo, materia_destino: md, nivel_origen: niv(f.nivel_origen), nivel_destino: niv(f.nivel_destino), nota: nota || null, fuente } };
}
