/**
 * Cuándo ofrecer "Volver a cursar" en la ficha de una materia que no llegó a
 * la firma (Art. 45 y 7 c). Función pura: la usan la ficha y el detalle de
 * Parciales, con el mismo resultado de firma que ya calculan.
 */
import type { ResultadoAsistencia, ResultadoComponente, ResultadoFirma } from './firma.ts';
import type { EstadoMateria } from './progreso.ts';
import { esRecuperatorio, esRegularizacion, puedeRecuperar } from './reglamento-fcq.ts';

export type SituacionFirma =
  /** Todavía puede llegar (o no se sabe): no se ofrece nada. */
  | { tipo: 'sigue' }
  /** Le queda rendir la Regu o el Recu: se ofrece por si ya pasó o no la va a rendir. */
  | { tipo: 'queda'; examen: 'regu' | 'recu' }
  | {
      tipo: 'perdida';
      motivo: string;
      /** El laboratorio está desaprobado: no hay promedio que conservar (Art. 45). */
      laboratorioDeNuevo: boolean;
      /** Por qué no puede tomar el semestre opuesto (Art. 7 c), o null si puede. */
      sinOpuesto: string | null;
    };

type Evaluacion = { nombre: string; componente: string; rendida: boolean; falto?: boolean | null };

const SIN_OPUESTO = 'El semestre opuesto pide tener aprobadas las prácticas y cumplida la asistencia a teoría (Art. 7 c).';

const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Con todo cargado, no llega al mínimo. */
const noLlega = (c: ResultadoComponente | null) => c != null && !c.noAplica && c.imposible;
const asistenciaBaja = (a: ResultadoAsistencia | null) => a != null && !a.noAplica && a.porcentaje != null && a.porcentaje < a.minimo;

export function situacionDeFirma(p: {
  estado: EstadoMateria;
  resultado: ResultadoFirma;
  /** Las evaluaciones cargadas, sin aplicar Recu ni Regu. */
  evaluaciones: Evaluacion[];
  /** Se aplicó el Recu: pide promedio general y no el mínimo de teoría (Art. 46). */
  recuperado: boolean;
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
  const teoriaAsisBaja = asistenciaBaja(r.asistencia);
  const labAsisBaja = asistenciaBaja(r.asistenciaLab);
  const perdida = (motivo: string): SituacionFirma => ({
    tipo: 'perdida', motivo, laboratorioDeNuevo: labBajo, sinOpuesto: labBajo || teoriaAsisBaja || labAsisBaja ? SIN_OPUESTO : null,
  });

  // Se pierde aunque queden parciales por rendir.
  if (faltos >= 2) return perdida('Faltaste a dos parciales: con dos ausencias no se puede regularizar (Art. 40) y no llegás a la firma.');
  if (teoriaAsisBaja && (r.asistencia.faltasDisponibles ?? 0) < 0) return perdida('Con las faltas que contaste ya no llegás a la asistencia mínima para la firma.');

  // Con un parcial por rendir, o el laboratorio sin terminar, todavía no se sabe.
  if (pendientes > 0 || evaluaciones.some((e) => e.componente === 'laboratorio' && !e.rendida)) return { tipo: 'sigue' };
  if (faltos === 1 && !regu?.rendida) return { tipo: 'queda', examen: 'regu' };

  const teoriaBaja = noLlega(r.teoria);
  // Con el Recu o la Regu ya rendidos no se ofrece otro (la app deja usar uno solo por cursada).
  const quedaRecu = teoriaBaja && puedeRecuperar(r.teoria) && !recu?.rendida && !regu && !p.semestreOpuesto
    && !labBajo && !teoriaAsisBaja && !labAsisBaja;
  if (quedaRecu) return { tipo: 'queda', examen: 'recu' };

  const falla = [
    teoriaBaja ? 'los parciales' : null,
    labBajo ? 'el laboratorio' : null,
    teoriaAsisBaja ? 'la asistencia a teoría' : null,
    labAsisBaja ? 'la asistencia a laboratorio' : null,
  ].filter((x): x is string => x != null);
  // Tras el Recu lo que manda es el promedio general, que necesita la nota de laboratorio.
  if (!falla.length && p.recuperado && !r.faltaNotaLab) falla.push('el promedio general después del Recu');
  if (!falla.length) return { tipo: 'sigue' };
  return perdida(`Con lo que cargaste ya no llegás a la firma: no alcanza ${lista(falla)}.${labAsisBaja ? ' Si fue una sola práctica y la falta está justificada, se puede regularizar (Art. 31).' : ''}`);
}
