/**
 * Cuándo ofrecer "Volver a cursar" en la ficha de una materia que no llegó a
 * la firma (Art. 45 y 7 c). Función pura: la usan la ficha y el detalle de
 * Parciales, con el mismo resultado de firma que ya calculan.
 */
import { asistenciaPosible, type ResultadoAsistencia, type ResultadoComponente, type ResultadoFirma } from './firma.ts';
import type { EstadoMateria } from './progreso.ts';
import { esRecuperatorio, esRegularizacion, puedeRecuperar } from './reglamento-fcq.ts';

/** Con qué se vuelve a cursar. */
type Recursada = {
  /** El laboratorio está desaprobado o le faltan prácticas: no hay nada que conservar (Art. 43 a y d, y 45). */
  laboratorioDeNuevo: boolean;
  /** Por qué no puede tomar el semestre opuesto (Art. 7 c), o null si puede. */
  sinOpuesto: string | null;
};

export type SituacionFirma =
  /** Todavía puede llegar (o falta cargar algo): no se ofrece nada. */
  | { tipo: 'sigue' }
  /**
   * Todavía puede llegar, o la app no lo sabe: se ofrece volver a cursar sin
   * afirmar que perdió la firma. `por`: le queda la Regu o el Recu, regularizar
   * una práctica, o la asistencia está baja y no se sabe cuántas clases quedan.
   */
  | ({ tipo: 'queda'; por: 'regu' | 'recu' | 'practica' | 'asistencia'; texto: string } & Recursada)
  /** Seguro que ya no llega. */
  | ({ tipo: 'perdida'; motivo: string } & Recursada);

type Evaluacion = { nombre: string; componente: string; rendida: boolean; falto?: boolean | null };

const SIN_OPUESTO = 'El semestre opuesto pide tener aprobadas las prácticas y cumplida la asistencia a teoría (Art. 7 c).';

const TEXTO_QUEDA = {
  regu: '¿Ya pasó la fecha de la Regu o no la vas a rendir? Podés marcar que volvés a cursar la materia.',
  recu: '¿Ya pasó la fecha del Recu o no lo vas a rendir? Podés marcar que volvés a cursar la materia.',
  practica: 'La firma pide todas las prácticas. Si faltaste a una sola y está justificada, se puede regularizar (Art. 31). Si no la vas a regularizar, podés marcar que volvés a cursar la materia.',
  asistencia: 'Por ahora tu asistencia a teoría está debajo del mínimo. Si todavía quedan clases, cargá el total del semestre para saber si llegás. Si ya terminaron, podés marcar que volvés a cursar la materia.',
} as const;

const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Con todo cargado, no llega al mínimo. */
const noLlega = (c: ResultadoComponente | null) => c != null && !c.noAplica && c.imposible;
/** Hoy está debajo del mínimo (puede ser que todavía llegue). */
const asistenciaBaja = (a: ResultadoAsistencia | null) => a != null && !a.noAplica && a.porcentaje != null && a.porcentaje < a.minimo;

/**
 * Las prácticas perdidas: el Art. 31 deja regularizar una sola. Con el mínimo
 * en 100 %, dos faltas ya no tienen arreglo; con otro mínimo hace falta el total.
 */
function practicasPerdidas(a: ResultadoAsistencia | null, faltas: number | null | undefined): boolean {
  if (!asistenciaBaja(a)) return false;
  if (a!.minimo >= 100) return (faltas ?? 0) >= 2;
  return a!.faltasDisponibles != null && a!.faltasDisponibles < -1;
}

export function situacionDeFirma(p: {
  estado: EstadoMateria;
  resultado: ResultadoFirma;
  /** Las evaluaciones cargadas, sin aplicar Recu ni Regu. */
  evaluaciones: Evaluacion[];
  /** Faltas a laboratorio contadas a mano (ver faltasContadas); null si no se sabe cuántas son. */
  faltasLab?: number | null;
  /** En el semestre opuesto no hay Recu (Art. 23). */
  semestreOpuesto?: boolean;
}): SituacionFirma {
  const { resultado: r, evaluaciones } = p;
  if ((p.estado !== 'cursando' && p.estado !== 'pendiente') || r.firma) return { tipo: 'sigue' };
  const parciales = evaluaciones.filter((e) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e));
  const faltos = parciales.filter((e) => e.falto && !e.rendida).length;
  const pendientes = parciales.filter((e) => !e.falto && !e.rendida).length;
  const recu = evaluaciones.find(esRecuperatorio);
  const regu = evaluaciones.find(esRegularizacion);

  const labBajo = noLlega(r.laboratorio);
  const labIncompleto = !asistenciaPosible(r.asistenciaLab);
  const labPerdido = practicasPerdidas(r.asistenciaLab, p.faltasLab);
  const recursada: Recursada = {
    laboratorioDeNuevo: labBajo || labIncompleto,
    sinOpuesto: labBajo || asistenciaBaja(r.asistenciaLab) || asistenciaBaja(r.asistencia) ? SIN_OPUESTO : null,
  };
  const perdida = (motivo: string): SituacionFirma => ({ tipo: 'perdida', motivo, ...recursada });
  const queda = (por: keyof typeof TEXTO_QUEDA): SituacionFirma => ({ tipo: 'queda', por, texto: TEXTO_QUEDA[por], ...recursada });

  // Se pierde aunque queden parciales por rendir.
  if (faltos >= 2) return perdida('Faltaste a dos parciales: con dos ausencias no se puede regularizar (Art. 40) y no llegás a la firma.');
  // Solo con el total de clases se sabe que ya no llega: sin él, un porcentaje bajo todavía puede subir.
  if (asistenciaBaja(r.asistencia) && r.asistencia.faltasDisponibles != null && r.asistencia.faltasDisponibles < 0) {
    return perdida('Con las faltas que contaste ya no llegás a la asistencia mínima para la firma.');
  }

  // Con un parcial por rendir, o el laboratorio sin terminar, todavía no se sabe.
  if (pendientes > 0 || evaluaciones.some((e) => e.componente === 'laboratorio' && !e.rendida)) return { tipo: 'sigue' };

  // La Regu y el Recu son de teoría: con el laboratorio perdido no alcanzan (Art. 43 a y d).
  const conLab = !labBajo && !labPerdido;
  if (conLab && faltos === 1 && !regu?.rendida) return queda('regu');
  const teoriaBaja = noLlega(r.teoria);
  // Con el Recu o la Regu ya rendidos no se ofrece otro (la app deja usar uno solo por cursada).
  if (conLab && teoriaBaja && puedeRecuperar(r.teoria) && !recu?.rendida && !regu && !p.semestreOpuesto) return queda('recu');

  const falla = [
    teoriaBaja ? 'los parciales' : null,
    labBajo ? 'el laboratorio' : null,
    labPerdido ? 'la asistencia a laboratorio' : null,
    r.pgInsuficiente ? 'el promedio general después del Recu' : null,
  ].filter((x): x is string => x != null);
  if (falla.length) return perdida(`Con lo que cargaste ya no llegás a la firma: no ${falla.length > 1 || teoriaBaja ? 'alcanzan' : 'alcanza'} ${lista(falla)}.`);

  if (labIncompleto) return queda('practica');
  if (!asistenciaPosible(r.asistencia)) return queda('asistencia');
  return { tipo: 'sigue' };
}
