/**
 * Cómo está la firma de una materia, en una sola lectura: la usan la ficha, la
 * lista de Firma, el detalle de Parciales e Inicio, para que del mismo caso
 * digan siempre lo mismo. Sin React ni Supabase, para node --test.
 */
import { porcentajeEvaluacion, semaforoVisible, soloFaltaLaboratorio, type Asistencia, type Evaluacion, type ReglaFirma, type ResultadoFirma, type Semaforo } from './firma.ts';
import { asistenciaSinMarcar, calcularFirmaConNotas } from './firma-carga.ts';
import type { EstadoMateria } from './progreso.ts';
import { esRecuperatorio, esRegularizacion } from './reglamento-fcq.ts';
import { resumenDeFirma, type ResumenFirma } from './resumen-firma.ts';
import { faltaParaElRecu, situacionDeFirma, type SituacionFirma } from './volver-a-cursar.ts';

export interface LecturaFirma {
  /** El cálculo con las notas cargadas (la asistencia sin marcar se da por cumplida). */
  r: ResultadoFirma;
  /** Con lo cargado los mínimos ya están (sin mirar las ausencias). */
  alcanza: boolean;
  /** Ya llega a la firma: `alcanza`, con todas las notas cargadas (los parciales son obligatorios, Art. 35) y sin dos ausencias. */
  llega: boolean;
  /** Todas las evaluaciones cargadas tienen nota. */
  completa: boolean;
  situacion: SituacionFirma;
  /** La asistencia está sin marcar y el cálculo la da por cumplida: hay que decirlo. */
  asistenciaSupuesta: boolean;
  /** Lo que hay que sacar para poder ir al Recu, si los parciales solos ya no alcanzan (ver faltaParaElRecu). */
  paraElRecu: number | null;
  resumen: ResumenFirma;
  semaforo: Semaforo;
  /** Solo falta cargar la nota del laboratorio. */
  faltaLab: boolean;
}

export function lecturaDeFirma(p: {
  regla: ReglaFirma;
  /** Como las cargó, sin aplicar Recu ni Regu. */
  cargadas: (Evaluacion & { falto?: boolean | null })[];
  /** Con la Regu y el Recu aplicados y los pesos automáticos. */
  evaluaciones: Evaluacion[];
  asistencia: Asistencia | null;
  asistenciaLab: Asistencia | null;
  recuperado: boolean;
  soloLaboratorio: boolean;
  tieneLaboratorio: boolean | null | undefined;
  estado: EstadoMateria;
  semestreOpuesto?: boolean;
  faltasLab?: number | null;
}): LecturaFirma {
  const { r, firma: alcanza } = calcularFirmaConNotas({
    regla: p.regla, evaluacionesDb: p.cargadas, evaluaciones: p.evaluaciones, asistencia: p.asistencia, asistenciaLab: p.asistenciaLab,
    recuperado: p.recuperado, soloLaboratorio: p.soloLaboratorio, tieneLaboratorio: p.tieneLaboratorio,
  });
  const completa = p.evaluaciones.every((e) => e.rendida && porcentajeEvaluacion(e) != null);
  const ausencias = p.cargadas.filter((e) => e.componente === 'teoria' && e.falto && !e.rendida && !esRecuperatorio(e) && !esRegularizacion(e)).length;
  // La Regu rendida ocupa el lugar de una sola ausencia; con dos no cuenta.
  const faltos = ausencias === 1 && p.cargadas.some((e) => esRegularizacion(e) && e.rendida) ? 0 : ausencias;
  // Si la firma ya no se puede, se ofrece volver a cursar (Art. 45 y 7 c).
  const situacion = situacionDeFirma({ estado: p.estado, resultado: r, evaluaciones: p.cargadas, faltasLab: p.faltasLab, semestreOpuesto: p.semestreOpuesto });
  const paraElRecu = faltaParaElRecu({ regla: p.regla, resultado: r, evaluaciones: p.cargadas, tieneLaboratorio: p.tieneLaboratorio, faltasLab: p.faltasLab, semestreOpuesto: p.semestreOpuesto });
  const recuYa = situacion.tipo === 'queda' && situacion.por === 'recu';
  const resumen = resumenDeFirma(r, { alcanza, recuperado: p.recuperado, completa, faltos, paraElRecu, quedaElRecu: recuYa, faltasLab: p.faltasLab });
  const asistenciaSupuesta = (!r.asistencia.noAplica && asistenciaSinMarcar(p.asistencia)) || (r.asistenciaLab != null && asistenciaSinMarcar(p.asistenciaLab));
  // Con el Recu por delante la teoría está en riesgo, no perdida.
  const quedaElRecu = paraElRecu != null || recuYa;
  const visible = semaforoVisible(quedaElRecu ? { ...r, teoria: { ...r.teoria, semaforo: 'amarillo' } } : r);
  // Sin ninguna nota no se sabe cómo va: la asistencia sola no alcanza para decir "Vas bien".
  const sinNotas = !p.cargadas.some((e) => e.rendida && porcentajeEvaluacion(e) != null);
  const semaforo = faltos > 1 ? 'rojo' : sinNotas && visible === 'verde' ? 'sin_datos' : visible;
  return { r, alcanza, llega: alcanza && completa && faltos < 2, completa, situacion, asistenciaSupuesta, paraElRecu, resumen, semaforo, faltaLab: faltos < 2 && soloFaltaLaboratorio(r) };
}

/** El resumen en una línea corrida, para las listas. */
export const lecturaEnTexto = (l: LecturaFirma): string =>
  l.llega && l.asistenciaSupuesta ? 'Tus parciales alcanzan. Damos por cumplida la asistencia mínima.'
    : l.llega ? 'Hoy cumplís todo lo que pide la firma. Cuando termine, registrala en la materia.'
    : [l.resumen.titulo, l.resumen.detalle].filter((x): x is string => !!x).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ');
