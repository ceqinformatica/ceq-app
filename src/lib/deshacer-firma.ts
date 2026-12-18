/**
 * Deshacer los cambios hechos después de guardar la firma. Funciones puras.
 *
 * Al tocar por primera vez una nota o la asistencia de una materia con la
 * firma guardada, se guarda una copia de cómo estaba todo. Con esa copia se
 * sabe si algo cambió (para habilitar "Actualizar firma") y qué hay que
 * volver a poner para deshacerlo.
 */
import { esPredefinida, origenDe, type OrigenAsistencia } from './firma-carga.ts';
import { esRecuperatorio, esRegularizacion } from './reglamento-fcq.ts';
import type { AsistenciaDb, ComponenteDb, EvaluacionDb } from './tipos-db.ts';

export type CopiaFirma = {
  /** La firma guardada cuando se hizo la copia. */
  firma: number;
  evaluaciones: EvaluacionDb[];
  asistencia: AsistenciaDb | null;
  asistenciaLab: AsistenciaDb | null;
};

export type EstadoActual = Omit<CopiaFirma, 'firma'>;

type AsistenciaFila = Pick<AsistenciaDb, 'clases_dictadas' | 'clases_asistidas' | 'clases_totales'> & { origen?: string | null };
/** Lo que se vuelve a guardar: con su origen (el guardado, o el de los valores si la copia es de antes). */
type AsistenciaARestaurar = Pick<AsistenciaDb, 'clases_dictadas' | 'clases_asistidas' | 'clases_totales'> & { origen: OrigenAsistencia | null };

export type PlanDeshacer = {
  /** Algo cambió desde la copia. */
  hayCambios: boolean;
  /**
   * Se puede deshacer desde acá. No, si el cambio toca un Recu o una Regu:
   * esos llevan su llamado en Finales y se corrigen editando la evaluación.
   */
  deshacible: boolean;
  /** Evaluaciones a volver a guardar como estaban (editadas o borradas). */
  restaurar: EvaluacionDb[];
  /** Evaluaciones nuevas a borrar. */
  borrar: string[];
  /** Asistencias a volver a poner. */
  asistencias: { componente: ComponenteDb; valor: AsistenciaARestaurar }[];
};

const VACIA: AsistenciaARestaurar = { clases_dictadas: 0, clases_asistidas: 0, clases_totales: null, origen: null };

/** Sin marcar: no hay fila, o no tiene clases dictadas. */
const normalizar = (a: AsistenciaFila | null | undefined): AsistenciaARestaurar =>
  !a || a.clases_dictadas <= 0 ? VACIA : { clases_dictadas: a.clases_dictadas, clases_asistidas: a.clases_asistidas, clases_totales: a.clases_totales ?? null, origen: origenDe(a) };

const mismaAsistencia = (a: AsistenciaFila | null | undefined, b: AsistenciaFila | null | undefined) => {
  const x = normalizar(a);
  const y = normalizar(b);
  return x.clases_dictadas === y.clases_dictadas && x.clases_asistidas === y.clases_asistidas && (x.clases_totales ?? null) === (y.clases_totales ?? null) && x.origen === y.origen;
};

const num = (n: number | null | undefined) => (n == null ? null : Number(n));

/** Lo que cuenta para la firma de una evaluación. */
const mismaEvaluacion = (a: EvaluacionDb, b: EvaluacionDb) =>
  a.nombre === b.nombre
  && a.componente === b.componente
  && num(a.ponderacion) === num(b.ponderacion)
  && num(a.porcentaje) === num(b.porcentaje)
  && num(a.puntaje_obtenido) === num(b.puntaje_obtenido)
  && num(a.puntaje_total) === num(b.puntaje_total)
  && a.rendida === b.rendida
  && !!a.falto === !!b.falto;

const esRecuORegu = (e: EvaluacionDb) => esRecuperatorio(e) || esRegularizacion(e);

/** Compara la copia con lo de ahora y arma lo que hay que hacer para deshacer. */
export function planDeshacer(copia: CopiaFirma, actual: EstadoActual): PlanDeshacer {
  // Los parciales 1 y 2 que se muestran solos (sin cargar) no están en la base.
  const antes = copia.evaluaciones.filter((e) => !esPredefinida(e));
  const ahora = actual.evaluaciones.filter((e) => !esPredefinida(e));
  const porId = new Map(ahora.map((e) => [e.id, e]));
  const idsAntes = new Set(antes.map((e) => e.id));

  const restaurar = antes.filter((e) => {
    const hoy = porId.get(e.id);
    return !hoy || !mismaEvaluacion(e, hoy);
  });
  const nuevas = ahora.filter((e) => !idsAntes.has(e.id));
  const asistencias: PlanDeshacer['asistencias'] = [];
  if (!mismaAsistencia(copia.asistencia, actual.asistencia)) asistencias.push({ componente: 'teoria', valor: normalizar(copia.asistencia) });
  if (!mismaAsistencia(copia.asistenciaLab, actual.asistenciaLab)) asistencias.push({ componente: 'laboratorio', valor: normalizar(copia.asistenciaLab) });

  const tocadas = [...restaurar, ...nuevas, ...restaurar.map((e) => porId.get(e.id)).filter((e): e is EvaluacionDb => !!e)];
  return {
    hayCambios: restaurar.length > 0 || nuevas.length > 0 || asistencias.length > 0,
    deshacible: !tocadas.some(esRecuORegu),
    restaurar,
    borrar: nuevas.map((e) => e.id),
    asistencias,
  };
}

/**
 * Qué hacer antes del primer cambio de notas o asistencia, para que Deshacer
 * vuelva de verdad a como estaba todo cuando se guardó la firma:
 * - 'nada': no hay firma guardada.
 * - 'usar-copia': ya hay una copia de esa firma.
 * - 'armar-con-lista': la lista en pantalla está al día: la copia sale de ahí.
 * - 'releer-y-armar': la lista no está al día (falló una relectura): hay que leer
 *   la base antes de cambiar nada; si no se puede, el cambio no se hace.
 */
export function pasoAntesDeCambiar(a: { firma: number | null; copia: CopiaFirma | null; listaAlDia: boolean }): 'nada' | 'usar-copia' | 'armar-con-lista' | 'releer-y-armar' {
  if (a.firma == null) return 'nada';
  if (a.copia && Math.abs(a.copia.firma - a.firma) < 0.5) return 'usar-copia';
  return a.listaAlDia ? 'armar-con-lista' : 'releer-y-armar';
}
