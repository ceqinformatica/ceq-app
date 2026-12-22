/**
 * Cálculo de "si me cambio de plan": con las materias que el estudiante marca como aprobadas en el plan viejo,
 * qué le reconoce la tabla oficial de homologaciones, qué materias del plan nuevo quedan habilitadas por correlativas
 * y qué materias suyas no figuran en la tabla (esas se consultan en Secretaría Académica).
 * Lógica pura: no inventa equivalencias, solo usa las filas publicadas.
 */
import { normalizar } from './tramites.ts';
import type { HomologacionDb } from './homologaciones.ts';

export interface MateriaPlanNuevo { id: string; nombre: string; semestre: number; optativa?: boolean }
export interface PrerrequisitoPlanNuevo { materiaId: string; requiereId: string }

export interface Reconocida { origen: string; destino: string; nivelDestino: string | null; nota: string | null }
export interface MateriaHabilitada { id: string; nombre: string; semestre: number; optativa: boolean }
export interface ResultadoCambioPlan {
  reconocidas: Reconocida[];
  /** Materias que el estudiante escribió y no se encontraron en la tabla oficial. */
  sinEquivalencia: string[];
  /** Escritas a mano que aparecen en la tabla solo junto con otra materia (o con una aclaración): no se reconocen solas. */
  enFilaCompuesta: { escrita: string; fila: string }[];
  /** Materias del plan nuevo con correlativas, todas cubiertas por lo reconocido, y que no están reconocidas. */
  habilitadas: MateriaHabilitada[];
  /** Materias del plan nuevo que quedan reconocidas (las que se pudieron emparejar por nombre). */
  materiasReconocidasIds: string[];
  /** Hay materias reconocidas que no se pudieron emparejar con el plan nuevo cargado en la app. */
  sinEmparejar: string[];
  /** Materias del plan nuevo sin correlativas: se pueden cursar sin esto y no figuran en "habilitadas". */
  sinCorrelativas: MateriaHabilitada[];
}

const limpiar = (t: string) => t.trim().replace(/\s+/g, ' ');
const sinParentesis = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '');

/** Qué es lo que escribió el estudiante respecto de la tabla: una fila exacta, parte de una fila compuesta, o nada. */
export function buscarEnTabla(texto: string, filas: HomologacionDb[]): { tipo: 'exacta'; fila: string } | { tipo: 'compuesta'; fila: string } | { tipo: 'ninguna' } {
  const q = normalizar(limpiar(texto));
  if (!q) return { tipo: 'ninguna' };
  const origenes = [...new Set(filas.map((f) => f.materia_origen))];
  const exacta = origenes.find((o) => normalizar(o) === q);
  if (exacta) return { tipo: 'exacta', fila: exacta };
  const compuesta = origenes.find((o) => normalizar(sinParentesis(o)) === q || partes(o).some((p) => normalizar(p) === q || normalizar(sinParentesis(p)) === q));
  return compuesta ? { tipo: 'compuesta', fila: compuesta } : { tipo: 'ninguna' };
}

/** Partes de un nombre de materia que la tabla une con "y" (por ejemplo "Física I y Física II"). */
function partes(nombre: string): string[] {
  return nombre.split(/\s+y\s+/i).map((p) => p.trim()).filter(Boolean);
}

/** Empareja el nombre que figura en la tabla con materias del plan nuevo: primero entero, si no por partes. */
function emparejar(nombre: string, plan: MateriaPlanNuevo[]): { ids: string[]; sobran: string[] } {
  const clave = (s: string) => normalizar(s);
  const porNombre = new Map<string, MateriaPlanNuevo>();
  for (const m of plan) if (!porNombre.has(clave(m.nombre))) porNombre.set(clave(m.nombre), m);
  const entera = porNombre.get(clave(nombre));
  if (entera) return { ids: [entera.id], sobran: [] };
  // Por partes solo si coinciden todas: una coincidencia parcial no habilita nada.
  const ps = partes(nombre);
  const encontradas = ps.map((p) => porNombre.get(clave(p)));
  if (ps.length > 1 && encontradas.every(Boolean)) return { ids: encontradas.map((m) => m!.id), sobran: [] };
  return { ids: [], sobran: [nombre] };
}

/**
 * @param filas homologaciones publicadas de una carrera para un par de planes
 * @param aprobadas materias_origen que el estudiante marcó (texto tal cual figura en la tabla)
 * @param propias materias que el estudiante escribió a mano (no figuran en la tabla)
 */
export function calcularCambioPlan(
  filas: HomologacionDb[],
  aprobadas: string[],
  propias: string[],
  planNuevo: { materias: MateriaPlanNuevo[]; prerrequisitos: PrerrequisitoPlanNuevo[] },
): ResultadoCambioPlan {
  // Lo escrito a mano que coincide con una fila de la tabla cuenta como marcado.
  const escritasExactas = propias.map((p) => buscarEnTabla(p, filas)).flatMap((b) => (b.tipo === 'exacta' ? [b.fila] : []));
  const marcadas = new Set([...aprobadas, ...escritasExactas].map(normalizar));
  const reconocidas: Reconocida[] = [];
  const vistas = new Set<string>();
  const ids = new Set<string>();
  const sinEmparejar: string[] = [];
  for (const f of filas) {
    if (!marcadas.has(normalizar(f.materia_origen))) continue;
    const clave = normalizar(f.materia_origen) + '>' + normalizar(f.materia_destino);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    reconocidas.push({ origen: f.materia_origen, destino: f.materia_destino, nivelDestino: f.nivel_destino, nota: f.nota });
    const { ids: encontrados, sobran } = emparejar(f.materia_destino, planNuevo.materias);
    for (const id of encontrados) ids.add(id);
    for (const s of sobran) if (!sinEmparejar.includes(s)) sinEmparejar.push(s);
  }
  const sinEquivalencia: string[] = [];
  const enFilaCompuesta: { escrita: string; fila: string }[] = [];
  for (const p of [...new Set(propias.map(limpiar).filter(Boolean))]) {
    const b = buscarEnTabla(p, filas);
    if (b.tipo === 'ninguna') sinEquivalencia.push(p);
    else if (b.tipo === 'compuesta') enFilaCompuesta.push({ escrita: p, fila: b.fila });
  }

  const requisitos = new Map<string, string[]>();
  for (const p of planNuevo.prerrequisitos) requisitos.set(p.materiaId, [...(requisitos.get(p.materiaId) ?? []), p.requiereId]);
  const habilitadas = planNuevo.materias
    .filter((m) => !ids.has(m.id) && (requisitos.get(m.id)?.length ?? 0) > 0 && requisitos.get(m.id)!.every((r) => ids.has(r)))
    .sort((a, b) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre, 'es'))
    .map((m) => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, optativa: !!m.optativa }));
  const sinCorrelativas = planNuevo.materias
    .filter((m) => (requisitos.get(m.id)?.length ?? 0) === 0 && !ids.has(m.id))
    .sort((a, b) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre, 'es'))
    .map((m) => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, optativa: !!m.optativa }));

  return { reconocidas, sinEquivalencia, enFilaCompuesta, sinCorrelativas, habilitadas, materiasReconocidasIds: [...ids], sinEmparejar };
}

/** Pares de planes con tabla oficial publicada para una carrera, por ejemplo "2008>2018". */
export function paresDisponibles(filas: HomologacionDb[], carrera: string): { origen: string; destino: string }[] {
  const vistos = new Map<string, { origen: string; destino: string }>();
  for (const f of filas) if (f.carrera === carrera) vistos.set(`${f.plan_origen}>${f.plan_destino}`, { origen: f.plan_origen, destino: f.plan_destino });
  return [...vistos.values()].sort((a, b) => a.origen.localeCompare(b.origen) || a.destino.localeCompare(b.destino));
}
