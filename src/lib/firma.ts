/**
 * Cálculo de firma de una materia.
 *
 * Funciones puras, sin dependencias de React ni de Supabase, para poder
 * probarlas con `npm test`. Todos los porcentajes van de 0 a 100.
 */

import { ajustes } from './ajustes-reglamento.ts';

export type Componente = 'teoria' | 'laboratorio';

export interface Evaluacion {
  nombre: string;
  componente: Componente;
  /** Peso de la evaluación dentro de su componente (ej. 30 para 30 %). */
  ponderacion: number;
  /** Porcentaje cargado directo. Tiene prioridad sobre el puntaje. */
  porcentaje?: number | null;
  puntajeObtenido?: number | null;
  puntajeTotal?: number | null;
  /** false = todavía no se rindió (cuenta para "cuánto me falta"). */
  rendida: boolean;
}

export interface Asistencia {
  clasesDictadas: number;
  clasesAsistidas: number;
  /** Total previsto del semestre, si se conoce. Permite saber cuántas faltas quedan. */
  clasesTotales?: number | null;
}

export interface ReglaFirma {
  minimoTeoria: number;
  minimoLaboratorio?: number | null;
  minimoAsistencia: number;
  minimoAsistenciaLab?: number | null;
  /** 'separado': cada componente con su mínimo. 'combinado': una sola nota con el lab pesando pesoLaboratorio %. */
  modoLaboratorio: 'separado' | 'combinado';
  pesoLaboratorio?: number | null;
  /** Peso del laboratorio en el promedio de firma, en % (null = 50: (teoría + lab) / 2). */
  pesoLabPromedio?: number | null;
}

export type Semaforo = 'verde' | 'amarillo' | 'rojo' | 'sin_datos';

export interface ResultadoComponente {
  /** Promedio ponderado de lo rendido, o null si no hay nada rendido. */
  actual: number | null;
  minimo: number;
  /**
   * Mínimo del reglamento que se le muestra a la persona. Distinto de `minimo`
   * solo tras el recuperatorio (Art. 46): ahí el cálculo no exige el mínimo
   * teórico (`minimo` = 0) sino PG ≥ 50 %, pero mostrar "Mínimo 0 %" confunde.
   */
  minimoReglamento?: number;
  /** Promedio que necesita en lo que falta rendir para llegar al mínimo. null si no queda nada por rendir. */
  necesario: number | null;
  /** Ya alcanzó el mínimo pase lo que pase en lo que falta. */
  asegurado: boolean;
  /** Ya no alcanza aunque saque 100 en lo que falta. */
  imposible: boolean;
  semaforo: Semaforo;
  /**
   * La materia no tiene teoría (solo laboratorio, Art. 35: no se toman
   * parciales teóricos): el componente no se exige ni se muestra.
   */
  noAplica?: boolean;
}

export interface ResultadoAsistencia {
  porcentaje: number | null;
  minimo: number;
  /** Faltas que todavía puede tener sin perder la firma (si se conoce el total de clases). */
  faltasDisponibles: number | null;
  semaforo: Semaforo;
  /** Materia solo de laboratorio: no hay clases de teoría, así que no se exige su asistencia. */
  noAplica?: boolean;
}

export interface ResultadoFirma {
  teoria: ResultadoComponente;
  laboratorio: ResultadoComponente | null;
  asistencia: ResultadoAsistencia;
  asistenciaLab: ResultadoAsistencia | null;
  semaforo: Semaforo;
  firma: boolean;
  /** La materia tiene laboratorio y todavía no se cargó ninguna nota de laboratorio. */
  faltaNotaLab?: boolean;
  /** Los parciales de teoría ya están todos cargados (o la materia no lleva). */
  teoriaCompleta?: boolean;
  /** Se aplicó el Recu y el promedio general no llega al mínimo (Art. 46). */
  pgInsuficiente?: boolean;
}

/** PG mínimo después del examen de recuperación (Art. 46). */
export const PG_MINIMO_RECUPERADO = 50;

/** Margen en puntos sobre el mínimo para considerar "en riesgo" (amarillo). */
export const MARGEN_RIESGO = 5;

/** Tolerancia de coma flotante: 27/45 debe ser exactamente 60 %. */
const EPS = 1e-9;
const redondear = (n: number, dec = 2) => Math.round(n * 10 ** dec) / 10 ** dec;

/** Porcentaje de una evaluación: directo, o puntaje obtenido / total × 100. */
export function porcentajeEvaluacion(e: Pick<Evaluacion, 'porcentaje' | 'puntajeObtenido' | 'puntajeTotal'>): number | null {
  if (esNumero(e.porcentaje)) return clamp(e.porcentaje);
  if (esNumero(e.puntajeObtenido) && esNumero(e.puntajeTotal) && e.puntajeTotal > 0) {
    return clamp((e.puntajeObtenido / e.puntajeTotal) * 100);
  }
  return null;
}

/** Descarta null, undefined, NaN e Infinity (ej. un campo mal tipeado convertido con Number()). */
function esNumero(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/** Peso válido: número finito y mayor que cero. */
const pesoValido = (w: number) => esNumero(w) && w > 0;

function clamp(n: number) {
  return Math.min(100, Math.max(0, n));
}

/** Promedio ponderado: Σ(p × w) / Σw. Las evaluaciones sin porcentaje no cuentan. */
export function promedioPonderado(evals: Evaluacion[]): number | null {
  let suma = 0;
  let pesos = 0;
  for (const e of evals) {
    const p = porcentajeEvaluacion(e);
    if (!e.rendida || p == null || !pesoValido(e.ponderacion)) continue;
    suma += p * e.ponderacion;
    pesos += e.ponderacion;
  }
  return pesos > 0 ? redondear(suma / pesos) : null;
}

/**
 * Evalúa un componente (teoría o laboratorio).
 *
 * "Necesario" = (M × Σw_todas − Σ p × w_rendidas) / Σw_pendientes
 */
export function evaluarComponente(evals: Evaluacion[], minimo: number): ResultadoComponente {
  let sumaRendida = 0;
  let pesoRendido = 0;
  let pesoPendiente = 0;
  for (const e of evals) {
    if (!pesoValido(e.ponderacion)) continue;
    const p = porcentajeEvaluacion(e);
    if (e.rendida && p != null) {
      sumaRendida += p * e.ponderacion;
      pesoRendido += e.ponderacion;
    } else {
      pesoPendiente += e.ponderacion;
    }
  }
  const pesoTotal = pesoRendido + pesoPendiente;
  const bruto = pesoRendido > 0 ? sumaRendida / pesoRendido : null;
  // El redondeo a 2 decimales no puede hacer llegar al mínimo a quien no llegó (59,996 % no es 60,00 %).
  const actual = bruto == null ? null : bruto < minimo - EPS && redondear(bruto) >= minimo ? Math.floor(bruto * 100) / 100 : redondear(bruto);

  if (pesoTotal === 0) {
    return { actual: null, minimo, necesario: null, asegurado: false, imposible: false, semaforo: 'sin_datos' };
  }

  const necesarioBruto = pesoPendiente > 0 ? (minimo * pesoTotal - sumaRendida) / pesoPendiente : null;
  const necesario = necesarioBruto == null ? null : redondear(Math.max(0, necesarioBruto));
  // Asegurado: aun sacando 0 en lo pendiente llega al mínimo.
  const asegurado = sumaRendida >= minimo * pesoTotal - EPS * pesoTotal;
  // Imposible: aun sacando 100 en lo pendiente no llega.
  const imposible = sumaRendida + 100 * pesoPendiente < minimo * pesoTotal - EPS * pesoTotal;

  let semaforo: Semaforo;
  if (asegurado) semaforo = 'verde';
  else if (imposible) semaforo = 'rojo';
  else if (pesoPendiente === 0) semaforo = actual != null && actual >= minimo ? 'verde' : 'rojo';
  else if (necesario != null && necesario > 100 - MARGEN_RIESGO) semaforo = 'amarillo';
  else if (actual == null) semaforo = 'sin_datos';
  else semaforo = actual >= minimo + MARGEN_RIESGO ? 'verde' : 'amarillo';

  return { actual, minimo, necesario, asegurado, imposible, semaforo };
}

export function evaluarAsistencia(a: Asistencia | null | undefined, minimo: number): ResultadoAsistencia {
  if (!a || a.clasesDictadas <= 0) {
    return { porcentaje: null, minimo, faltasDisponibles: null, semaforo: 'sin_datos' };
  }
  const porcentaje = redondear((a.clasesAsistidas / a.clasesDictadas) * 100);
  let faltasDisponibles: number | null = null;
  if (a.clasesTotales != null && a.clasesTotales >= a.clasesDictadas) {
    const minimasAsistidas = Math.ceil((minimo / 100) * a.clasesTotales - 1e-9);
    const faltasPermitidas = a.clasesTotales - minimasAsistidas;
    const faltasActuales = a.clasesDictadas - a.clasesAsistidas;
    faltasDisponibles = faltasPermitidas - faltasActuales;
  }
  let semaforo: Semaforo;
  // Sin ninguna falta va bien, aunque el mínimo sea 100 % (laboratorio) y no quede margen.
  if (a.clasesAsistidas >= a.clasesDictadas) {
    semaforo = 'verde';
  } else if (faltasDisponibles != null) {
    semaforo = faltasDisponibles < 0 ? 'rojo' : faltasDisponibles <= 1 ? 'amarillo' : 'verde';
  } else {
    semaforo = porcentaje < minimo ? 'rojo' : porcentaje < minimo + MARGEN_RIESGO ? 'amarillo' : 'verde';
  }
  return { porcentaje, minimo, faltasDisponibles, semaforo };
}

/** Llega al mínimo de asistencia, o todavía puede llegar con las clases que quedan. */
export const asistenciaPosible = (a: ResultadoAsistencia | null): boolean =>
  a == null || !!a.noAplica || a.porcentaje == null || a.porcentaje >= a.minimo || (a.faltasDisponibles != null && a.faltasDisponibles >= 0);

const ORDEN: Semaforo[] = ['rojo', 'amarillo', 'sin_datos', 'verde'];
function peor(...s: Semaforo[]): Semaforo {
  return s.reduce((a, b) => (ORDEN.indexOf(b) < ORDEN.indexOf(a) ? b : a), 'verde' as Semaforo);
}

/** Resultado completo de firma de una materia. */
export function evaluarFirma(params: {
  regla: ReglaFirma;
  tieneLaboratorio: boolean;
  evaluaciones: Evaluacion[];
  asistencia?: Asistencia | null;
  asistenciaLab?: Asistencia | null;
  /**
   * Se aplicó el examen de recuperación (Art. 46): ya no se exige el mínimo
   * teórico, sino PG = (teoría + laboratorio) / 2 ≥ 50 %.
   */
  recuperado?: boolean;
  /**
   * Materia solo de laboratorio (sin horas de teoría): el Art. 35 la exceptúa
   * de los parciales teóricos, así que la firma depende solo del laboratorio.
   * Si igual se cargaron notas de teoría, se tienen en cuenta como siempre.
   */
  soloLaboratorio?: boolean;
}): ResultadoFirma {
  const { tieneLaboratorio, evaluaciones, recuperado } = params;
  const regla = recuperado ? { ...params.regla, minimoTeoria: 0 } : params.regla;
  const teoriaEvals = evaluaciones.filter((e) => e.componente === 'teoria');
  const labEvals = evaluaciones.filter((e) => e.componente === 'laboratorio');
  const sinTeoria = !!params.soloLaboratorio && tieneLaboratorio && !teoriaEvals.some((e) => pesoValido(e.ponderacion));

  let teoria: ResultadoComponente;
  let laboratorio: ResultadoComponente | null = null;

  if (sinTeoria) {
    teoria = { actual: null, minimo: regla.minimoTeoria, necesario: null, asegurado: true, imposible: false, semaforo: 'verde', noAplica: true };
    laboratorio = evaluarComponente(labEvals, regla.minimoLaboratorio ?? regla.minimoTeoria);
  } else if (tieneLaboratorio && regla.modoLaboratorio === 'combinado') {
    // Una sola nota: el laboratorio pesa pesoLaboratorio % del total.
    const pesoLab = clamp(regla.pesoLaboratorio ?? 0);
    const escalar = (evs: Evaluacion[], peso: number, nombre: string): Evaluacion[] => {
      if (peso <= 0) return [];
      const validas = evs.filter((e) => pesoValido(e.ponderacion));
      const total = validas.reduce((s, e) => s + e.ponderacion, 0);
      // Sin evaluaciones cargadas, el componente sigue pesando: cuenta como pendiente
      // para que no se dé por firmada la materia solo con la otra parte.
      if (total <= 0) return [{ nombre, componente: 'teoria', ponderacion: peso, rendida: false }];
      return validas.map((e) => ({ ...e, ponderacion: (e.ponderacion / total) * peso }));
    };
    const combinadas = [...escalar(teoriaEvals, 100 - pesoLab, 'Teoría'), ...escalar(labEvals, pesoLab, 'Laboratorio')];
    teoria = evaluarComponente(combinadas, regla.minimoTeoria);
  } else {
    teoria = evaluarComponente(teoriaEvals, regla.minimoTeoria);
    if (tieneLaboratorio) {
      laboratorio = evaluarComponente(labEvals, regla.minimoLaboratorio ?? regla.minimoTeoria);
    }
  }

  // Sin teoría (Art. 35) tampoco hay asistencia a teoría que cumplir: aunque se
  // haya contado alguna, no baja la firma.
  const asistencia: ResultadoAsistencia = sinTeoria
    ? { porcentaje: null, minimo: regla.minimoAsistencia, faltasDisponibles: null, semaforo: 'verde', noAplica: true }
    : evaluarAsistencia(params.asistencia, regla.minimoAsistencia);
  const asistenciaLab =
    tieneLaboratorio && regla.minimoAsistenciaLab != null
      ? evaluarAsistencia(params.asistenciaLab, regla.minimoAsistenciaLab)
      : null;

  const partes = [teoria.semaforo, asistencia.semaforo];
  if (laboratorio) partes.push(laboratorio.semaforo);
  if (asistenciaLab) partes.push(asistenciaLab.semaforo);
  const semaforo = peor(...partes);

  const cumple = (c: ResultadoComponente | null) =>
    c == null || c.asegurado || (c.necesario == null && c.actual != null && c.actual >= c.minimo);
  const cumpleAsis = (a: ResultadoAsistencia | null) => a == null || !!a.noAplica || (a.porcentaje != null && a.porcentaje >= a.minimo);
  let firma = cumple(teoria) && cumple(laboratorio) && cumpleAsis(asistencia) && cumpleAsis(asistenciaLab);
  let sem = semaforo;
  let pgInsuficiente = false;
  if (recuperado) {
    const t = teoria.actual;
    const l = laboratorio?.actual ?? null;
    const wl = pesoLab(params.regla.pesoLabPromedio);
    const pg = teoria.noAplica ? l : t == null ? null : laboratorio ? (l == null ? null : t * (1 - wl) + l * wl) : t;
    if (pg == null || pg < ajustes().pgMinimoRecuperado) {
      firma = false;
      pgInsuficiente = pg != null;
      sem = pg == null ? peor(sem, 'amarillo') : 'rojo';
    }
  }

  // Art. 43: con laboratorio, sin su nota cargada no se llega a la firma (aunque la teoría sola alcance).
  const faltaNotaLab = tieneLaboratorio && !labEvals.some((e) => e.rendida);
  if (faltaNotaLab) {
    firma = false;
    // Falta un dato: no es un riesgo.
    sem = peor(sem, 'sin_datos');
  }

  const teoriaCompleta = sinTeoria || (teoriaEvals.length > 0 && teoriaEvals.every((e) => e.rendida && porcentajeEvaluacion(e) != null));
  if (recuperado) teoria = { ...teoria, minimoReglamento: params.regla.minimoTeoria };
  return { teoria, laboratorio, asistencia, asistenciaLab, semaforo: sem, firma, faltaNotaLab, teoriaCompleta, pgInsuficiente };
}

/**
 * Lo único que falta para saber si firma es la nota de laboratorio: los
 * parciales ya están todos y nada va mal. No es "En riesgo": falta el dato.
 */
export function soloFaltaLaboratorio(r: ResultadoFirma): boolean {
  if (r.firma || !r.faltaNotaLab || !r.teoriaCompleta) return false;
  return [r.teoria, r.asistencia, r.asistenciaLab].every((x) => x == null || x.semaforo === 'verde' || x.semaforo === 'sin_datos');
}

/**
 * Semáforo para mostrar: el peor de los componentes que ya tienen datos.
 * (Un componente sin cargar no debería tapar que el resto va bien.)
 */
export function semaforoVisible(r: ResultadoFirma): Semaforo {
  if (r.firma) return 'verde';
  const partes = [r.teoria.semaforo, r.laboratorio?.semaforo, r.asistencia.semaforo, r.asistenciaLab?.semaforo].filter(
    (x): x is Semaforo => x != null && x !== 'sin_datos',
  );
  if (partes.includes('rojo')) return 'rojo';
  if (partes.includes('amarillo')) return 'amarillo';
  if (!partes.length || soloFaltaLaboratorio(r)) return 'sin_datos';
  return 'verde';
}

/**
 * Pesos automáticos: todas las evaluaciones de un mismo componente pesan
 * lo mismo (tres parciales → 33,3 % cada uno). Así el estudiante no tiene
 * que cargar ponderaciones.
 */
export function pesosIguales(evals: Evaluacion[]): Evaluacion[] {
  return evals.map((e) => ({ ...e, ponderacion: 1 }));
}

/**
 * Promedio de firma: con todas las notas cargadas, si teoría y laboratorio
 * llegan a su mínimo, el promedio de los dos (o solo teoría si no hay laboratorio). null mientras
 * no se cumpla.
 */
/** Peso (0 a 1) del laboratorio en el promedio de firma; null = 50 % (Art. 44). */
export const pesoLab = (pct: number | null | undefined): number => (pct == null || !Number.isFinite(pct) ? 0.5 : Math.min(100, Math.max(0, pct)) / 100);

export function promedioFirma(r: Pick<ResultadoFirma, 'teoria' | 'laboratorio'>, opciones: { recuperado?: boolean; pesoLabPromedio?: number | null } = {}): number | null {
  // Solo con todas las notas cargadas: si queda algo pendiente, el promedio
  // todavía puede cambiar (aunque la firma ya esté asegurada).
  const llega = (c: ResultadoComponente | null) => c == null || (c.actual != null && c.actual >= c.minimo && c.necesario == null);
  const lab = r.laboratorio?.actual ?? null;
  // Solo laboratorio: la firma es la nota del laboratorio.
  if (r.teoria.noAplica) {
    if (!llega(r.laboratorio) || lab == null) return null;
    return Math.round(lab + 1e-9);
  }
  if (!llega(r.teoria) || !llega(r.laboratorio) || r.teoria.actual == null) return null;
  const wl = pesoLab(opciones.pesoLabPromedio);
  const crudo = lab == null ? r.teoria.actual : r.teoria.actual * (1 - wl) + lab * wl;
  // Tras el examen de recuperación (Art. 46) se exige PG ≥ 50 %, sin redondear
  // (igual que evaluarFirma).
  if (opciones.recuperado && crudo < ajustes().pgMinimoRecuperado) return null;
  // La firma se redondea a un número entero desde 0,5 hacia arriba
  // (90,5 → 91). El 1e-9 cubre lo que pierde el punto flotante.
  return Math.round(crudo + 1e-9);
}

/**
 * Aviso cuando la materia figura como firmada pero las notas cargadas no la
 * respaldan todavía (falta un parcial o el laboratorio). null si no falta nada.
 */
/** La materia tiene laboratorio y todavía no cargó esa nota: la firma no se puede dar por hecha. */
export function faltaLaboratorio(evals: { componente: string; rendida: boolean }[], tieneLaboratorio: boolean): boolean {
  return tieneLaboratorio && !evals.some((e) => e.componente === 'laboratorio' && e.rendida);
}

export function avisoFirmaSinRespaldo<E extends { componente: string; rendida: boolean; falto?: boolean | null }>(
  evals: E[],
  tieneLaboratorio: boolean,
  esParcial: (e: E) => boolean,
  /** true: el texto es para cuando se intenta marcarla como firmada (no se deja). */
  bloqueo = false,
): string | null {
  // Firma manual sin ninguna nota cargada: no hay nada con qué contrastarla.
  if (!evals.some((e) => e.rendida)) return null;
  return textoFirmaSinRespaldo(
    evals.filter((e) => esParcial(e) && !e.rendida && !e.falto).length,
    faltaLaboratorio(evals, tieneLaboratorio),
    bloqueo,
  );
}

export function textoFirmaSinRespaldo(parcialesPendientes: number, faltaLaboratorio: boolean, bloqueo = false): string | null {
  const partes: string[] = [];
  if (parcialesPendientes > 0) partes.push(parcialesPendientes === 1 ? 'un parcial' : `${parcialesPendientes} parciales`);
  if (faltaLaboratorio) partes.push('el laboratorio');
  if (!partes.length) return null;
  if (bloqueo) return `Todavía no podés marcarla como firmada: tus parciales no lo respaldan. Falta cargar ${partes.join(' y ')}. Cargá eso y probá de nuevo.`;
  return `La marcaste como firmada, pero tus parciales todavía no lo respaldan: falta cargar ${partes.join(' y ')}. Mientras tanto figura como cursando. Cuando cargues lo que falta, vuelve a figurar como firmada.`;
}

export type RequisitoFirma = 'teoria' | 'laboratorio' | 'asistencia' | 'asistenciaLab';

/**
 * Qué requisitos de la firma no se cumplen con lo cargado (Art. 43), para
 * decir cuál falla en vez de un consejo general. Solo cuenta lo que tiene
 * dato: lo vacío no se da por incumplido.
 */
export function requisitosIncumplidos(r: ResultadoFirma): RequisitoFirma[] {
  const res: RequisitoFirma[] = [];
  const bajo = (c: ResultadoComponente | null) => c != null && !c.noAplica && !c.asegurado && (c.imposible || (c.necesario == null && c.actual != null && c.actual < c.minimo));
  const sinAsistencia = (a: ResultadoAsistencia | null) => a != null && !a.noAplica && a.porcentaje != null && a.porcentaje < a.minimo;
  if (bajo(r.teoria)) res.push('teoria');
  if (bajo(r.laboratorio)) res.push('laboratorio');
  if (sinAsistencia(r.asistencia)) res.push('asistencia');
  if (sinAsistencia(r.asistenciaLab)) res.push('asistenciaLab');
  return res;
}

/**
 * Lo que pide la firma según la regla (Art. 43), un requisito por cuadro:
 * teoría, laboratorio, asistencia a teoría y asistencia a laboratorio. Los
 * de laboratorio solo aparecen si la regla los pide.
 */
export function requisitosFirma(r: ReglaFirma): { clave: RequisitoFirma; titulo: string; minimo: number; detalle: string }[] {
  const lista: { clave: RequisitoFirma; titulo: string; minimo: number; detalle: string }[] = [
    { clave: 'teoria', titulo: 'Teoría', minimo: r.minimoTeoria, detalle: 'promedio de tus parciales' },
  ];
  if (r.minimoLaboratorio != null) lista.push({ clave: 'laboratorio', titulo: 'Laboratorio', minimo: r.minimoLaboratorio, detalle: 'si la materia lo tiene' });
  lista.push({ clave: 'asistencia', titulo: 'Asistencia a teoría', minimo: r.minimoAsistencia, detalle: 'de las clases de teoría' });
  if (r.minimoAsistenciaLab != null) lista.push({ clave: 'asistenciaLab', titulo: 'Asistencia a laboratorio', minimo: r.minimoAsistenciaLab, detalle: 'si la materia lo tiene' });
  return lista;
}
