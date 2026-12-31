/**
 * Homologación de materias: qué se reconoce de un plan en otro.
 * Los datos viven en la tabla `homologaciones` y se editan desde el panel del CEQ.
 * Este archivo solo tiene lógica pura (agrupar, buscar, validar el formulario).
 */
import { normalizar } from './tramites.ts';

/** Son trámites distintos de la FCQ, cada uno con su formulario: ver TIPOS_HOMOLOGACION. */
export type TipoHomologacion = 'homologacion' | 'convalidacion';

export type HomologacionNueva = {
  tipo: TipoHomologacion;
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

/**
 * Qué es cada trámite, con la fuente de donde sale la diferencia.
 * El Régimen Académico vigente (Res. CSU 0108-00-2024) solo define "asignatura equivalente" en el Art. 2
 * (70 % o más de similitud en los programas; homologables dentro de la misma carrera entre planes).
 * No tiene un artículo que defina la convalidación: la separación sale de los dos formularios de la FCQ
 * (Solicitud de Homologación y Solicitud de Convalidación) y de las resoluciones del Consejo Directivo que
 * "recomiendan al Rectorado de la UNA la convalidación de asignaturas".
 */
export const TIPOS_HOMOLOGACION: Record<TipoHomologacion, {
  titulo: string; plural: string; icono: 'swap-horizontal-outline' | 'git-compare-outline'; quees: string; comoSeResuelve: string; fuente: string; tramite: string; vacio: string; vacioTexto?: string;
  origenEtiqueta: string; origenEjemplo: string;
}> = {
  homologacion: {
    titulo: 'Homologación',
    plural: 'Homologaciones',
    icono: 'swap-horizontal-outline',
    quees: 'Una materia que aprobaste en otro plan de tu carrera, o en otra carrera de la FCQ, se reconoce como su equivalente en tu plan actual.',
    comoSeResuelve: 'Entre planes de la misma carrera, dos materias son equivalentes cuando sus programas se parecen en un 70 % o más. Si tu materia figura en la lista oficial, el reconocimiento está previsto. Se pide con la Solicitud de Homologación.',
    fuente: 'el 70 % y los planes de una misma carrera, Art. 2 del Régimen Académico (Res. CSU 0108-00-2024); otras carreras, la Solicitud de Homologación de la FCQ; lista 2008 a 2018, Res. CSU 0506-00-2019',
    tramite: 'homologacion',
    vacio: 'Todavía no hay homologaciones cargadas para esta carrera.',
    origenEtiqueta: 'Plan de origen (el viejo)',
    origenEjemplo: 'Ej.: 2018',
  },
  convalidacion: {
    titulo: 'Convalidación',
    plural: 'Convalidaciones',
    icono: 'git-compare-outline',
    quees: 'Materias que aprobaste en otra facultad o universidad y querés que te cuenten en tu carrera de la FCQ.',
    comoSeResuelve: 'No hay una lista oficial: la Facultad lo estudia caso por caso con los programas de la otra institución, y el Consejo Directivo lo recomienda al Rectorado de la UNA (por ejemplo, la Res. 8847-00-2025). Se pide con la Solicitud de Convalidación. Acá figuran los casos ya resueltos que el CEQ cargó, como referencia.',
    fuente: 'Formularios de la FCQ (Solicitud de Convalidación) y resoluciones del Consejo Directivo. El Régimen Académico vigente no tiene un artículo propio',
    tramite: 'convalidacion',
    vacio: 'Todavía no hay casos cargados',
    vacioTexto: 'Cada pedido de convalidación se resuelve por separado.',
    origenEtiqueta: 'Facultad o carrera de origen',
    origenEjemplo: 'Ej.: Facultad Politécnica, Ing. Electrónica',
  },
};
export const TIPOS: TipoHomologacion[] = ['homologacion', 'convalidacion'];
/** Filas viejas (antes de la migración de tipos) no traen el campo: son homologaciones. */
export const tipoDe = (h: { tipo?: TipoHomologacion | null }): TipoHomologacion => (h.tipo === 'convalidacion' ? 'convalidacion' : 'homologacion');
export const soloHomologaciones = (filas: HomologacionDb[]) => filas.filter((h) => tipoDe(h) === 'homologacion');
export const soloTipo = (filas: HomologacionDb[], tipo: TipoHomologacion) => filas.filter((h) => tipoDe(h) === tipo);
/** Encabezado de un grupo: "Plan 2008 a plan 2018" o "Facultad Politécnica a plan 2018". */
export const tituloGrupo = (tipo: TipoHomologacion, origen: string, destino: string) =>
  tipo === 'convalidacion' ? `${origen} a plan ${destino}` : `Plan ${origen} a plan ${destino}`;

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
export const LIMITE_ORIGEN = 80;

export interface GrupoHomologacion { clave: string; tipo: TipoHomologacion; origen: string; destino: string; filas: HomologacionDb[]; fuentes: string[] }

const porOrden = (a: HomologacionDb, b: HomologacionDb) => a.orden - b.orden || a.materia_destino.localeCompare(b.materia_destino, 'es');

/** Siglas con al menos una fila, en el orden de CARRERAS_FCQ y después las demás. */
export function carrerasConDatos(filas: HomologacionDb[], tipo?: TipoHomologacion): string[] {
  if (tipo) filas = soloTipo(filas, tipo);
  const hay = new Set(filas.map((f) => f.carrera));
  const conocidas = Object.keys(CARRERAS_FCQ).filter((s) => hay.has(s));
  const otras = [...hay].filter((s) => !(s in CARRERAS_FCQ)).sort();
  return [...conocidas, ...otras];
}

/** Filas de una carrera (y búsqueda opcional), agrupadas por par de planes. */
export function agruparHomologaciones(filas: HomologacionDb[], carrera: string, busqueda = '', tipo: TipoHomologacion = 'homologacion'): GrupoHomologacion[] {
  const q = normalizar(busqueda);
  const grupos = new Map<string, GrupoHomologacion>();
  for (const f of soloTipo(filas, tipo).filter((x) => x.carrera === carrera).sort(porOrden)) {
    if (q && !normalizar(`${f.materia_origen} ${f.materia_destino} ${f.nota ?? ''}`).includes(q)) continue;
    const clave = `${f.plan_origen}>${f.plan_destino}`;
    let g = grupos.get(clave);
    if (!g) grupos.set(clave, (g = { clave, tipo, origen: f.plan_origen, destino: f.plan_destino, filas: [], fuentes: [] }));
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
  tipo: TipoHomologacion; carrera: string; plan_origen: string; plan_destino: string; materia_origen: string; materia_destino: string;
  nivel_origen: string; nivel_destino: string; nota: string; fuente: string;
}

const recortar = (s: string) => s.trim().replace(/\s+/g, ' ');

export function aFormulario(h: HomologacionDb): FormularioHomologacion {
  return {
    tipo: tipoDe(h), carrera: h.carrera, plan_origen: h.plan_origen, plan_destino: h.plan_destino, materia_origen: h.materia_origen, materia_destino: h.materia_destino,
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
  const tipo = tipoDe(f);
  if (!origen) return { error: tipo === 'convalidacion' ? 'Escribí de qué facultad o carrera viene la materia.' : 'Escribí el plan de origen (por ejemplo 2018).' };
  if (!destino) return { error: 'Escribí el plan de destino (por ejemplo 2026).' };
  if (origen.length > LIMITE_ORIGEN || (tipo === 'homologacion' && origen.length > 20)) return { error: 'El texto del origen es demasiado largo.' };
  if (destino.length > 20) return { error: 'El nombre del plan es demasiado largo.' };
  if (tipo === 'homologacion' && normalizar(origen) === normalizar(destino)) return { error: 'Los dos planes tienen que ser distintos.' };
  if (!mo) return { error: tipo === 'convalidacion' ? 'Escribí la materia que aprobaste en la otra institución.' : 'Escribí la materia del plan de origen.' };
  if (!md) return { error: 'Escribí la materia que se reconoce en el plan de destino.' };
  if (mo.length > LIMITE_MATERIA_HOMOLOGACION || md.length > LIMITE_MATERIA_HOMOLOGACION) return { error: 'El nombre de la materia es demasiado largo.' };
  if (nota.length > LIMITE_NOTA_HOMOLOGACION) return { error: `La aclaración admite hasta ${LIMITE_NOTA_HOMOLOGACION} letras.` };
  if (!fuente) return { error: 'Indicá de dónde sale (resolución o carta de Secretaría Académica).' };
  if (fuente.length > 200) return { error: 'La fuente es demasiado larga.' };
  const niv = (v: string) => recortar(v).slice(0, 40) || null;
  return { fila: { tipo, carrera, plan_origen: origen, plan_destino: destino, materia_origen: mo, materia_destino: md, nivel_origen: niv(f.nivel_origen), nivel_destino: niv(f.nivel_destino), nota: nota || null, fuente } };
}
