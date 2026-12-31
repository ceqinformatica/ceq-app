/**
 * Atajos para cargar la firma sin tanto trabajo. Funciones puras.
 *
 * - Asistencia: alcanza con marcar "Cumplí la asistencia mínima"; no hace
 *   falta contar cuántas clases hubo ni a cuántas fuiste.
 * - Parciales: toda cátedra toma por lo menos dos parciales, así que el
 *   primero y el segundo aparecen solos (pendientes) hasta que se cargan.
 */
import { esRecuperatorio, esRegularizacion } from './reglamento-fcq.ts';
import type { EstadoMateria } from './progreso.ts';
import { evaluarFirma, faltaLaboratorio, type Evaluacion, type ReglaFirma } from './firma.ts';

/**
 * Asistencia marcada como cumplida con la casilla, sin nada cargado antes. Se
 * guarda como una clase dictada y asistida (100 %) con total 0: el contador nunca
 * guarda un total de 0, así que no se confunde con una asistencia contada a mano.
 * Si ya había clases contadas, se conservan: ver marcarCumplida.
 */
export const ASISTENCIA_CUMPLIDA = { clases_dictadas: 1, clases_asistidas: 1, clases_totales: 0, origen: 'cumplida' } as const;
export const ASISTENCIA_VACIA = { clases_dictadas: 0, clases_asistidas: 0, clases_totales: null, origen: null } as const;
/**
 * Asistencia que el estudiante NO cargó y que se dio por cumplida al guardar la
 * firma ("vacía = mínimo", decisión del proyecto). Vale lo mismo para la firma
 * (100 %), pero se guarda distinto de la casilla (2 de 2, total 0) para poder
 * decir "no la cargaste" en vez de "marcaste que cumpliste" (A4, auditoría externa).
 */
export const ASISTENCIA_SUPUESTA = { clases_dictadas: 2, clases_asistidas: 2, clases_totales: 0, origen: 'supuesta' } as const;

/**
 * De dónde sale una asistencia guardada. Desde la migración
 * 20261218030000_asistencia_origen la base lo guarda en la columna origen;
 * las filas de antes (o si la columna todavía no existe) se reconocen por los
 * valores especiales de arriba, con la misma regla que la base.
 */
export type OrigenAsistencia = 'contada' | 'cumplida' | 'porcentaje' | 'supuesta';
type AsistenciaConOrigen = { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null; origen?: string | null };

export function origenPorValores(a: AsistenciaConOrigen | null | undefined): OrigenAsistencia | null {
  if (!a || a.clases_dictadas <= 0) return null;
  if (a.clases_totales === 0 && a.clases_dictadas === 1 && a.clases_asistidas === 1) return 'cumplida';
  if (a.clases_totales === 0 && a.clases_dictadas === 2 && a.clases_asistidas === 2) return 'supuesta';
  if (a.clases_totales === 0 && a.clases_dictadas === ESCALA_PORCENTAJE) return 'porcentaje';
  return 'contada';
}

const ORIGENES: readonly string[] = ['contada', 'cumplida', 'porcentaje', 'supuesta'];

/**
 * La base todavía no tiene guardar_asistencia (no se corrió la migración
 * 20261218030000): PostgREST responde PGRST202 (no encuentra la función) o
 * 42883. Entonces se guarda como antes y la base calcula el origen después.
 */
export function sinGuardarConOrigen(e: { code?: string | null; message?: string | null } | null | undefined): boolean {
  return !!e && (e.code === 'PGRST202' || e.code === '42883') && /guardar_asistencia/.test(e.message ?? '');
}

/**
 * El origen guardado, que manda (la app lo guarda con guardar_asistencia y la
 * base lo respeta aunque los números coincidan con otro valor especial). Si no
 * hay (fila vieja o base sin la columna), el que dicen los valores.
 */
export function origenDe(a: AsistenciaConOrigen | null | undefined): OrigenAsistencia | null {
  if (!a || a.clases_dictadas <= 0) return null;
  return a.origen && ORIGENES.includes(a.origen) ? (a.origen as OrigenAsistencia) : origenPorValores(a);
}

export function esAsistenciaSupuesta(a: AsistenciaConOrigen | null | undefined): boolean {
  return origenDe(a) === 'supuesta';
}

export function esAsistenciaCumplida(a: AsistenciaConOrigen | null | undefined): boolean {
  return origenDe(a) === 'cumplida';
}

/**
 * La asistencia al marcar "Cumplí la asistencia mínima": lo que ya había (las clases
 * contadas o el porcentaje) se guarda en la misma fila y solo cambia el origen, que es
 * el que manda. Así, al desmarcar vuelve aunque se haya salido de la pantalla o se
 * entre desde otro celular. Sin nada cargado, la casilla sola (1 de 1).
 */
export function marcarCumplida(a: AsistenciaFila | null | undefined): AsistenciaFila & { origen: OrigenAsistencia } {
  const antes = asistenciaSinCasilla(a);
  return antes ? { ...antes, origen: 'cumplida' } : { ...ASISTENCIA_CUMPLIDA };
}

/**
 * La asistencia cargada sin tener en cuenta la casilla: si está marcada, lo que
 * vuelve al desmarcarla (null si no se había cargado nada); si no, la guardada.
 */
export function asistenciaSinCasilla(a: AsistenciaFila | null | undefined): (AsistenciaFila & { origen: OrigenAsistencia }) | null {
  const origen = esAsistenciaCumplida(a) ? origenPorValores(a) : origenDe(a);
  if (!a || !origen || origen === 'cumplida') return null;
  return { clases_dictadas: a.clases_dictadas, clases_asistidas: a.clases_asistidas, clases_totales: a.clases_totales, origen };
}

/**
 * La asistencia guardada, como la usa el cálculo de la firma. Con la casilla marcada
 * vale 100 %, sin mirar las clases que quedaron guardadas debajo.
 */
export function asistenciaParaCalculo(a: AsistenciaFila | null | undefined): AsistenciaNum | null {
  if (!a) return null;
  const v = esAsistenciaCumplida(a) ? ASISTENCIA_CUMPLIDA : a;
  return { clasesDictadas: v.clases_dictadas, clasesAsistidas: v.clases_asistidas, clasesTotales: v.clases_totales };
}

type AsistenciaNum = { clasesDictadas: number; clasesAsistidas: number; clasesTotales?: number | null };

/** Todavía no marcó ni contó la asistencia. */
export const asistenciaSinMarcar = (a: AsistenciaNum | null | undefined): boolean => !a || a.clasesDictadas <= 0;

/**
 * Al guardar la firma, la asistencia que no se marcó se da por cumplida
 * (si el estudiante la contó y no llega al mínimo, sigue valiendo lo contado).
 */
export const conAsistenciaSupuesta = (a: AsistenciaNum | null | undefined): AsistenciaNum | null =>
  asistenciaSinMarcar(a) ? { clasesDictadas: 1, clasesAsistidas: 1, clasesTotales: 0 } : (a ?? null);

/**
 * La firma con las notas cargadas, como queda al guardarla: la asistencia sin
 * marcar se da por cumplida y, si la materia lleva laboratorio (o se cargó
 * alguno), hace falta un laboratorio rendido. Es el único cálculo para el aviso
 * de firma sin respaldo y para "Guardar firma", en la ficha y en Parciales
 * (auditoría del CEQ, quinta revisión).
 */
export function calcularFirmaConNotas(p: {
  regla: ReglaFirma;
  evaluacionesDb: { componente: string; rendida: boolean }[];
  evaluaciones: Evaluacion[];
  asistencia: AsistenciaNum | null;
  asistenciaLab: AsistenciaNum | null;
  recuperado: boolean;
  soloLaboratorio: boolean;
  tieneLaboratorio: boolean | null | undefined;
}) {
  const conLab = !!p.tieneLaboratorio || p.evaluacionesDb.some((e) => e.componente === 'laboratorio');
  const r = evaluarFirma({
    regla: p.regla,
    recuperado: p.recuperado,
    soloLaboratorio: p.soloLaboratorio,
    tieneLaboratorio: conLab,
    evaluaciones: p.evaluaciones,
    asistencia: conAsistenciaSupuesta(p.asistencia),
    asistenciaLab: conAsistenciaSupuesta(p.asistenciaLab),
  });
  return { r, firma: r.firma && !faltaLaboratorio(p.evaluacionesDb, conLab) };
}

type AsistenciaFila = { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null; origen?: string | null };

/**
 * Asistencia escrita como porcentaje en la pantalla de la materia (ej. 85,5 %).
 * Se guarda como décimas sobre 1000 (855 de 1000) con total 0: igual que la
 * casilla, el total 0 la separa de una asistencia contada a mano.
 */
export const ESCALA_PORCENTAJE = 1000;

export function asistenciaDePorcentaje(p: number): AsistenciaFila & { origen: OrigenAsistencia } {
  const acotado = Math.min(100, Math.max(0, p));
  return { clases_dictadas: ESCALA_PORCENTAJE, clases_asistidas: Math.round(acotado * (ESCALA_PORCENTAJE / 100)), clases_totales: 0, origen: 'porcentaje' };
}

/** Asistencia contada a mano con el contador (sin clases, no hay origen). */
export function asistenciaContada(dictadas: number, asistidas: number, totales: number | null): AsistenciaFila & { origen: OrigenAsistencia | null } {
  return { clases_dictadas: dictadas, clases_asistidas: Math.min(asistidas, dictadas), clases_totales: totales, origen: dictadas > 0 ? 'contada' : null };
}

export function esAsistenciaPorcentaje(a: AsistenciaFila | null | undefined): boolean {
  return origenDe(a) === 'porcentaje';
}

/** El porcentaje escrito (con un decimal), o null si la asistencia no se guardó como porcentaje. */
export function porcentajeEscrito(a: AsistenciaFila | null | undefined): number | null {
  return esAsistenciaPorcentaje(a) ? Math.round(a!.clases_asistidas) / (ESCALA_PORCENTAJE / 100) : null;
}

/**
 * "85", "85,5" o "85.5" → 85.5. Vacío → null (se da por cumplido el mínimo).
 * Lo que no es un número de 0 a 100 → 'invalido'.
 */
export function leerPorcentajeAsistencia(t: string): number | null | 'invalido' {
  const limpio = t.trim().replace('%', '').trim().replace(',', '.');
  if (limpio === '') return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 'invalido';
}

/** A cuántas clases faltó, si las contó a mano. null con la casilla, un porcentaje o sin cargar: no se sabe. */
export const faltasContadas = (a: AsistenciaFila | null | undefined): number | null =>
  a && esAsistenciaContada(a) ? Math.max(0, a.clases_dictadas - a.clases_asistidas) : null;

/** Asistencia contada a mano (clases dictadas y asistidas), no con la casilla ni como porcentaje. */
export function esAsistenciaContada(a: AsistenciaFila | null | undefined): boolean {
  return origenDe(a) === 'contada';
}

/**
 * Un parcial de 1 a 5 % casi nunca es un porcentaje: suele ser la nota (en la facultad
 * van del 1 al 5, y en Finales la app la pide así). No se rechaza, se pregunta. El 0 sí
 * es común como porcentaje y no es una nota: no se pregunta.
 */
export const pareceNota1a5 = (porcentaje: number | null | undefined): boolean => porcentaje != null && porcentaje >= 1 && porcentaje <= 5;

/**
 * Materia solo de laboratorio: tiene laboratorio y 0 horas de teoría en el
 * plan. Si no se cargaron las horas (null) no se puede saber y se trata como
 * una materia común.
 */
export const esSoloLaboratorio = (m: { tiene_laboratorio?: boolean | null; horas_teoria?: number | null } | null | undefined): boolean =>
  !!m && !!m.tiene_laboratorio && m.horas_teoria === 0;

/**
 * Materia sin teoría ni laboratorio en el plan (Pasantía, Trabajo de Grado,
 * Práctica Pre-profesional): no tiene parciales, así que la app no los arma.
 */
export const esSinClases = (m: { tiene_laboratorio?: boolean | null; horas_teoria?: number | null } | null | undefined): boolean =>
  !!m && !m.tiene_laboratorio && m.horas_teoria === 0;

/**
 * Qué se pierde al cambiar el estado de una materia a mano (null si nada):
 * - 'respaldo': la volvió a cursar y la firma de antes quedó guardada para
 *   Deshacer; cualquier cambio de estado la borra.
 * - 'firma': está (o quedó guardada) firmada o aprobada y pasa a Pendiente.
 * - 'semestre': pasa de firmada o aprobada a Cursando: se borra el semestre
 *   en que firmó.
 * Mira también lo guardado cuando la app muestra otra cosa (una firma sin
 * notas que la respalden se ve como cursando).
 */
export function loQueSePierde(
  actual: { estado: EstadoMateria; estadoGuardado?: EstadoMateria; puedeDeshacerRecursada?: boolean } | null | undefined,
  nuevo: EstadoMateria,
): 'respaldo' | 'firma' | 'semestre' | null {
  if (!actual) return null;
  // Cualquier cambio de estado borra la firma de antes guardada para Deshacer.
  if (actual.puedeDeshacerRecursada && nuevo !== actual.estado) return 'respaldo';
  if (nuevo !== 'pendiente' && nuevo !== 'cursando') return null;
  const firmada = (e?: EstadoMateria) => e === 'firmada' || e === 'aprobada';
  const guardadaFirmada = firmada(actual.estado) || firmada(actual.estadoGuardado);
  if (nuevo === 'pendiente') return guardadaFirmada ? 'firma' : null;
  return firmada(actual.estado) ? 'semestre' : null;
}

/** Mínimo de parciales por cátedra. */
export const PARCIALES_MINIMOS = 2;
const NOMBRES = ['Primer parcial', 'Segundo parcial'];
const PREFIJO = 'predefinido:';

/** Parcial teórico común (no recuperatorio ni regularización). */
const esParcialTeorico = (e: { nombre: string; componente: string }) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e);

/** Parcial que la app agrega sola y todavía no se guardó. */
export const esPredefinida = (e: { id: string }) => e.id.startsWith(PREFIJO);

/**
 * Agrega el primer y el segundo parcial (pendientes) si la materia tiene
 * menos de dos parciales teóricos. Con uno cargado se agrega solo el segundo.
 * No se guardan: al cargarles la nota se crean de verdad.
 */
export function conParcialesMinimos<T extends { id: string; nombre: string; componente: string; rendida: boolean }>(
  evaluaciones: T[],
  crear: (nombre: string, orden: number) => T,
  /**
   * Materia sin parciales teóricos: solo de laboratorio (Art. 35) o sin
   * teoría ni laboratorio (Pasantía, Trabajo de Grado).
   */
  sinParciales = false,
): T[] {
  if (sinParciales) return evaluaciones;
  const cantidad = evaluaciones.filter(esParcialTeorico).length;
  if (cantidad >= PARCIALES_MINIMOS) return evaluaciones;
  // Nombres que todavía no existen (si cargó primero el segundo, falta el primero).
  const existentes = new Set(evaluaciones.map((e) => e.nombre.trim().toLowerCase()));
  const libres = NOMBRES.filter((n) => !existentes.has(n.toLowerCase()));
  const faltan = libres.slice(libres.length - (PARCIALES_MINIMOS - cantidad)).map((n, i) => crear(n, cantidad + i));
  // Los parciales van antes del laboratorio, el recuperatorio y la regularización.
  const ultimoParcial = evaluaciones.reduce((u, e, i) => (esParcialTeorico(e) ? i : u), -1);
  return [...evaluaciones.slice(0, ultimoParcial + 1), ...faltan, ...evaluaciones.slice(ultimoParcial + 1)];
}

/** Id de un parcial predefinido (no existe en la base). */
export const idPredefinido = (orden: number) => `${PREFIJO}${orden}`;

/**
 * Firma guardada que las notas ya no respaldan: se muestra como cursando, pero se
 * conserva lo guardado (estado y promedio) para Deshacer, Actualizar y el aviso.
 */
export function estadoSinRespaldo<E extends { estado: EstadoMateria; promedioFirma?: number | null }>(e: E, aviso: string): E & { avisoFirmaSinRespaldo: string; estadoGuardado: EstadoMateria; promedioFirmaGuardado: number | null } {
  return { ...e, estado: 'cursando', promedioFirma: null, avisoFirmaSinRespaldo: aviso, estadoGuardado: 'firmada', promedioFirmaGuardado: e.promedioFirma ?? null };
}

/** Una línea para la fila "Asistencia" de la ficha. null si no se marcó ni se contó nada. */
export function asistenciaEnUnaLinea(a: AsistenciaFila | null | undefined): string | null {
  if (esAsistenciaCumplida(a)) return 'cumplida';
  if (!a || a.clases_dictadas <= 0 || esAsistenciaSupuesta(a)) return null;
  const p = porcentajeEscrito(a);
  return p != null ? `${String(Math.round(p * 10) / 10).replace('.', ',')}\u00a0%` : `fuiste a ${a.clases_asistidas} de ${a.clases_dictadas}`;
}
