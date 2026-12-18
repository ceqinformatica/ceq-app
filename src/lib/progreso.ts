/**
 * Progreso de carrera, desbloqueo por prerrequisitos y promedio.
 * Funciones puras para poder probarlas con `npm test`.
 */

export type EstadoMateria = 'pendiente' | 'cursando' | 'firmada' | 'aprobada';

/** Los seminarios no llevan nota: se aprueban o no, sin firma ni final. */
export const esSeminario = (nombre: string) => /^\s*seminario/i.test(nombre);

export interface Materia {
  id: string;
  nombre: string;
  semestre: number;
  horas?: number | null;
  creditos?: number | null;
  grupoOptativaId?: string | null;
}

export interface GrupoOptativas {
  id: string;
  nombre: string;
  cantidadExigida: number;
}

export interface Prerrequisito {
  materiaId: string;
  requiereId: string;
  tipo: 'firmada' | 'aprobada';
}

export interface EstadoEstudiante {
  estado: EstadoMateria;
  notaFinal?: number | null;
  /** Promedio con el que firmó (0 a 100), si lo guardó desde la calculadora. */
  promedioFirma?: number | null;
  /** Volvió a cursar la materia y todavía puede deshacerlo. */
  puedeDeshacerRecursada?: boolean;
  /** Semestre en que quedó firmada o aprobada ("2026-1"), si se sabe. */
  periodo?: string | null;
  /** Vuelve a cursarla en el semestre opuesto: solo parciales y finales, sin recuperatorio. */
  semestreOpuesto?: boolean;
  /** Estaba guardada como firmada pero las notas no lo respaldan: se muestra como cursando y esto dice por qué. */
  avisoFirmaSinRespaldo?: string | null;
  /** Lo que realmente está guardado cuando se muestra otra cosa (para que Deshacer no lo pierda). */
  estadoGuardado?: EstadoMateria;
  /** El promedio de firma guardado cuando se muestra como cursando por falta de respaldo (para Actualizar y Deshacer). */
  promedioFirmaGuardado?: number | null;
}

export type UnidadAvance = 'materias' | 'creditos' | 'horas';

const NIVEL: Record<EstadoMateria, number> = { pendiente: 0, cursando: 1, firmada: 2, aprobada: 3 };

/** ¿El estado cumple lo que exige el prerrequisito? Aprobada cumple también "firmada". */
export function cumpleRequisito(estado: EstadoMateria | undefined, exige: 'firmada' | 'aprobada'): boolean {
  return NIVEL[estado ?? 'pendiente'] >= NIVEL[exige];
}

/** Prerrequisitos que le faltan a una materia. Vacío = se puede cursar. */
export function requisitosFaltantes(
  materiaId: string,
  prerrequisitos: Prerrequisito[],
  estados: Map<string, EstadoEstudiante>,
): Prerrequisito[] {
  return prerrequisitos.filter(
    (p) => p.materiaId === materiaId && !cumpleRequisito(estados.get(p.requiereId)?.estado, p.tipo),
  );
}

/**
 * Todavía no cargó nada: ninguna materia aprobada, firmada ni cursando.
 * Inicio muestra entonces cómo empezar (extracto del EALU o marcar a mano).
 */
export function sinHistorial(estados: Iterable<{ estado: string }>): boolean {
  for (const e of estados) if (e.estado !== 'pendiente') return false;
  return true;
}

/**
 * Materias que se pueden marcar como "Cursando" de una vez: sin estado todavía
 * (ni cursando, ni firmada, ni aprobada) y con todas sus correlativas cumplidas.
 */
export function elegiblesParaCursar(
  materiaIds: string[],
  prerrequisitos: Prerrequisito[],
  estados: Map<string, EstadoEstudiante>,
): string[] {
  return materiaIds.filter((id) => (estados.get(id)?.estado ?? 'pendiente') === 'pendiente' && requisitosFaltantes(id, prerrequisitos, estados).length === 0);
}

export function estaDesbloqueada(
  materiaId: string,
  prerrequisitos: Prerrequisito[],
  estados: Map<string, EstadoEstudiante>,
): boolean {
  return requisitosFaltantes(materiaId, prerrequisitos, estados).length === 0;
}

function peso(m: Materia, unidad: UnidadAvance): number {
  if (unidad === 'creditos') return m.creditos ?? 0;
  if (unidad === 'horas') return m.horas ?? 0;
  return 1;
}

export interface Progreso {
  /** 0 a 100. */
  porcentaje: number;
  aprobado: number;
  total: number;
  unidad: UnidadAvance;
  obligatoriasAprobadas: number;
  obligatoriasTotales: number;
  optativas: { grupo: GrupoOptativas; aprobadas: number; exigidas: number }[];
}

/**
 * Avance de carrera: obligatorias aprobadas + optativas aprobadas (hasta lo que
 * exige cada grupo), sobre obligatorias + optativas exigidas.
 * Para optativas medidas en créditos u horas se toma el peso promedio del grupo.
 */
export function calcularProgreso(
  materias: Materia[],
  grupos: GrupoOptativas[],
  estados: Map<string, EstadoEstudiante>,
  unidad: UnidadAvance = 'materias',
): Progreso {
  const aprobada = (m: Materia) => estados.get(m.id)?.estado === 'aprobada';
  const obligatorias = materias.filter((m) => !m.grupoOptativaId);

  let total = 0;
  let hecho = 0;
  for (const m of obligatorias) {
    total += peso(m, unidad);
    if (aprobada(m)) hecho += peso(m, unidad);
  }

  const optativas = grupos.map((g) => {
    const delGrupo = materias.filter((m) => m.grupoOptativaId === g.id);
    const aprobadasG = delGrupo.filter(aprobada);
    const pesoPromedio = delGrupo.length ? delGrupo.reduce((s, m) => s + peso(m, unidad), 0) / delGrupo.length : 0;
    total += g.cantidadExigida * pesoPromedio;
    const contadas = aprobadasG
      .map((m) => peso(m, unidad))
      .sort((a, b) => b - a)
      .slice(0, g.cantidadExigida);
    hecho += contadas.reduce((s, x) => s + x, 0);
    return { grupo: g, aprobadas: aprobadasG.length, exigidas: g.cantidadExigida };
  });

  const porcentaje = total > 0 ? Math.min(100, Math.round((hecho / total) * 1000) / 10) : 0;
  return {
    porcentaje,
    aprobado: hecho,
    total,
    unidad,
    obligatoriasAprobadas: obligatorias.filter(aprobada).length,
    obligatoriasTotales: obligatorias.length,
    optativas,
  };
}

/**
 * Promedio general de las materias aprobadas con nota.
 * Si `ponderarPor` es 'horas' o 'creditos', pondera por eso.
 */
export function promedioGeneral(
  materias: Materia[],
  estados: Map<string, EstadoEstudiante>,
  ponderarPor: 'ninguno' | 'horas' | 'creditos' = 'ninguno',
): number | null {
  let suma = 0;
  let pesos = 0;
  for (const m of materias) {
    const e = estados.get(m.id);
    if (e?.estado !== 'aprobada' || e.notaFinal == null || esSeminario(m.nombre)) continue;
    const w = ponderarPor === 'ninguno' ? 1 : peso(m, ponderarPor) || 0;
    if (w <= 0) continue;
    suma += e.notaFinal * w;
    pesos += w;
  }
  return pesos > 0 ? Math.round((suma / pesos) * 100) / 100 : null;
}

/** Materias que se desbloquean al aprobar/firmar `materiaId` (útil para mostrar "ahora podés cursar..."). */
export function seDesbloquean(
  materiaId: string,
  nuevoEstado: EstadoMateria,
  prerrequisitos: Prerrequisito[],
  estados: Map<string, EstadoEstudiante>,
): string[] {
  const despues = new Map(estados);
  despues.set(materiaId, { ...(estados.get(materiaId) ?? {}), estado: nuevoEstado });
  const candidatas = new Set(prerrequisitos.filter((p) => p.requiereId === materiaId).map((p) => p.materiaId));
  return [...candidatas].filter(
    (id) => !estaDesbloqueada(id, prerrequisitos, estados) && estaDesbloqueada(id, prerrequisitos, despues),
  );
}

/**
 * Materias que cuentan para recibirse: obligatorias + las optativas exigidas
 * (las aprobadas de más no suman). Así el texto coincide con el porcentaje.
 */
export function materiasContadas(p: Pick<Progreso, 'obligatoriasAprobadas' | 'obligatoriasTotales' | 'optativas'>) {
  const exigidas = p.optativas.reduce((s, o) => s + o.exigidas, 0);
  const aprobadasOpt = p.optativas.reduce((s, o) => s + Math.min(o.aprobadas, o.exigidas), 0);
  return { aprobadas: p.obligatoriasAprobadas + aprobadasOpt, total: p.obligatoriasTotales + exigidas };
}

/**
 * Qué abre una materia, separado de la cadena entera (auditoría externa del
 * 16/12). De las que la piden directamente:
 * - `ya`: ya se pueden cursar hoy (no esperan nada de esta materia);
 * - `alFirmar`: se habilitan apenas esta materia se firma (piden la firma);
 * - `alAprobar`: se habilitan recién al aprobarla;
 * - `faltanOtras`: aun aprobándola esperan otras materias (con cuáles).
 * Lo que viene más adelante en la cadena no está acá.
 */
export function efectoDeAprobar(
  materiaId: string,
  prerrequisitos: Prerrequisito[],
  estados: Map<string, EstadoEstudiante>,
): { ya: string[]; alFirmar: string[]; alAprobar: string[]; faltanOtras: { id: string; faltan: string[] }[] } {
  const con = (estado: EstadoMateria) => {
    const m = new Map(estados);
    m.set(materiaId, { ...(estados.get(materiaId) ?? {}), estado });
    return m;
  };
  const firmada = con('firmada');
  const aprobada = con('aprobada');
  const directas = [...new Set(prerrequisitos.filter((p) => p.requiereId === materiaId).map((p) => p.materiaId))];
  const r = { ya: [] as string[], alFirmar: [] as string[], alAprobar: [] as string[], faltanOtras: [] as { id: string; faltan: string[] }[] };
  for (const id of directas) {
    if (estaDesbloqueada(id, prerrequisitos, estados)) r.ya.push(id);
    else if (estaDesbloqueada(id, prerrequisitos, firmada)) r.alFirmar.push(id);
    else if (estaDesbloqueada(id, prerrequisitos, aprobada)) r.alAprobar.push(id);
    else r.faltanOtras.push({ id, faltan: [...new Set(requisitosFaltantes(id, prerrequisitos, aprobada).map((p) => p.requiereId))] });
  }
  return r;
}

/**
 * De las materias que se acaban de marcar aprobadas (en lote o desde el extracto
 * del EALU), las que tienen correlativas que no figuran cumplidas. No bloquea
 * nada: el EALU manda y quizá falte marcar alguna anterior; solo se avisa.
 * `estadoDe` da el estado de cada materia ya con el cambio aplicado.
 */
export function aprobadasConCorrelativasPendientes(
  ids: Iterable<string>,
  prerrequisitos: Prerrequisito[],
  estadoDe: (id: string) => EstadoMateria | undefined,
): string[] {
  const vistas = new Set<string>();
  const res: string[] = [];
  for (const id of ids) {
    if (vistas.has(id)) continue;
    vistas.add(id);
    if (prerrequisitos.some((p) => p.materiaId === id && !cumpleRequisito(estadoDe(p.requiereId), p.tipo))) res.push(id);
  }
  return res;
}

/** El aviso para esas materias, nombrando hasta tres. null si no hay ninguna. */
export function textoCorrelativasPendientes(nombres: string[]): string | null {
  const n = nombres.length;
  if (!n) return null;
  const mostrados = n > 3 ? nombres.slice(0, 2) : nombres;
  const resto = n - mostrados.length;
  const lista = resto
    ? `${mostrados.join(', ')} y ${resto} más`
    : mostrados.length === 1 ? mostrados[0] : `${mostrados.slice(0, -1).join(', ')} y ${mostrados[mostrados.length - 1]}`;
  return `${lista} ${n === 1 ? 'tiene' : 'tienen'} correlativas que no figuran aprobadas. Quedó guardado igual; si te falta marcar alguna anterior, marcala.`;
}
