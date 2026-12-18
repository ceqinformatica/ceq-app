/**
 * Estadísticas de la carrera: promedio, avance, cuánto falta, notas por
 * nivel y evolución por semestre. Funciones puras, sobre los mismos datos
 * que ya carga "Mi carrera" (malla, estados e intentos de final).
 */
import { esFinal, intentosQueCuentan, notaAprobada, promedios, type IntentoFinal } from './finales.ts';
import { calcularProgreso, esSeminario, type EstadoEstudiante, type GrupoOptativas, type Materia, type Progreso, type UnidadAvance } from './progreso.ts';

export interface DatosNivel {
  nivel: number;
  aprobadas: number;
  total: number;
  /** Promedio de las aprobadas con nota en ese nivel (sin aplazos). */
  promedio: number | null;
  /** Lo mismo, pero cada final aplazado de las materias del nivel cuenta como un 1. */
  promedioConAplazos: number | null;
}

export interface DatosPeriodo {
  /** "2026-1" o "2026-2". */
  periodo: string;
  etiqueta: string;
  /** Finales aprobados en ese periodo. */
  aprobados: number;
  aplazos: number;
  /** Promedio de los finales de ese periodo (los aplazos cuentan como 1). */
  promedio: number | null;
  /** Promedio acumulado hasta ese periodo (con aplazos). */
  acumulado: number | null;
}

export interface Estadisticas {
  progreso: Progreso;
  /** Promedio general CON aplazos (cada aplazo cuenta como un 1). */
  promedio: number | null;
  /** Promedio general SIN aplazos: solo las notas con que aprobó. */
  promedioSinAplazos: number | null;
  aplazos: number;
  /** Promedio ponderado por créditos u horas CON aplazos (cada aplazo pesa lo que la materia), si el plan mide así el avance. */
  promedioPonderado: number | null;
  /** Ponderado SIN aplazos. */
  promedioPonderadoSinAplazos: number | null;
  /** Promedio de firma (0 a 100) de las materias con firma guardada. */
  promedioFirma: number | null;
  aprobadas: number;
  firmadas: number;
  cursando: number;
  /** Materias que exige el plan: obligatorias + optativas exigidas. */
  exigidas: number;
  /** Materias que faltan aprobar (obligatorias + optativas que faltan). */
  faltan: number;
  /** Niveles de la malla con alguna obligatoria sin aprobar. */
  nivelesPendientes: number[];
  /** Notas de 1 a 5: el 1 son los finales aplazados; de 2 a 5, las materias por la nota con que las aprobó. */
  distribucion: { nota: number; cantidad: number }[];
  porNivel: DatosNivel[];
  /** Optativas: las que exige el plan, cuántas aprobó y su promedio. null si el plan no tiene. */
  optativas: { aprobadas: number; total: number; promedio: number | null; promedioConAplazos: number | null } | null;
  porPeriodo: DatosPeriodo[];
  /** Finales con nota que no entran en la evolución por semestre porque no tienen semestre cargado. */
  finalesSinSemestre: number;
  /** Finales rendidos: calificados + los que esperan la nota. */
  finalesRendidos: number;
  /** Materias aprobadas sin un final aprobado cargado (solo la nota, o marcadas a mano): cuentan en el avance pero no suman intentos. */
  aprobadasSinFinal: number;
  /** Finales con nota (aprobados o aplazos). */
  finalesCalificados: number;
  /** Rendidos que todavía esperan la nota. */
  finalesPendientes: number;
  finalesAprobados: number;
  /** % de finales CALIFICADOS que aprobó, o null si no tiene ninguno con nota. */
  efectividad: number | null;
}

const redondear = (n: number) => Math.round(n * 100) / 100;
const promedio = (xs: number[]) => (xs.length ? redondear(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** "2026-1" → "1.er sem. 2026". Cualquier otro texto queda igual. */
export function etiquetaPeriodo(periodo: string): string {
  const m = /^(\d{4})-([12])$/.exec(periodo);
  if (!m) return periodo;
  return `${m[2] === '1' ? '1.er' : '2.º'} sem. ${m[1]}`;
}

/** Nota con la que aprobó cada materia (sin seminarios): la mejor de los finales o la que cargó a mano. */
export function notasAprobadas(
  materias: Materia[],
  estados: Map<string, EstadoEstudiante>,
  intentos: IntentoFinal[],
): Map<string, number> {
  const notas = new Map<string, number>();
  intentos = intentosQueCuentan(intentos, estados);
  for (const m of materias) {
    if (esSeminario(m.nombre)) continue;
    const e = estados.get(m.id);
    const n = notaAprobada(m.id, intentos) ?? (e?.estado === 'aprobada' ? e.notaFinal ?? null : null);
    if (n != null && n >= 2 && n <= 5) notas.set(m.id, n);
  }
  return notas;
}

export function calcularEstadisticas(
  materias: Materia[],
  grupos: GrupoOptativas[],
  estados: Map<string, EstadoEstudiante>,
  intentos: IntentoFinal[],
  unidad: UnidadAvance = 'materias',
  /** Una materia por cada final rendido que espera la nota. */
  pendientes: string[] = [],
): Estadisticas {
  const progreso = calcularProgreso(materias, grupos, estados, unidad);
  // Un aprobado de una materia que volvió a firmada no cuenta en ningún lado.
  intentos = intentosQueCuentan(intentos, estados);
  const prom = promedios(materias, estados, intentos);
  const notas = notasAprobadas(materias, estados, intentos);
  const estado = (id: string) => estados.get(id)?.estado ?? 'pendiente';

  // Finales aplazados (nota 1) por materia: entran al promedio "con aplazos".
  const aplazosDe = new Map<string, number>();
  for (const i of intentos) {
    if (esFinal(i) && i.nota < 2) aplazosDe.set(i.materiaId, (aplazosDe.get(i.materiaId) ?? 0) + 1);
  }
  const conAplazos = (ms: Materia[]) => {
    const xs: number[] = [];
    for (const m of ms) {
      if (esSeminario(m.nombre)) continue;
      const n = notas.get(m.id);
      if (n != null) xs.push(n);
      for (let k = 0; k < (aplazosDe.get(m.id) ?? 0); k++) xs.push(1);
    }
    return promedio(xs);
  };

  // Promedio ponderado por créditos u horas (solo si el plan mide así).
  // Con aplazos: cada aplazo es un 1 que pesa lo mismo que su materia.
  let promedioPonderado: number | null = null;
  let promedioPonderadoSinAplazos: number | null = null;
  if (unidad !== 'materias') {
    let suma = 0;
    let pesos = 0;
    let sumaAp = 0;
    let pesosAp = 0;
    for (const m of materias) {
      if (esSeminario(m.nombre)) continue;
      const w = (unidad === 'creditos' ? m.creditos : m.horas) ?? 0;
      if (w <= 0) continue;
      const n = notas.get(m.id);
      if (n != null) {
        suma += n * w;
        pesos += w;
      }
      const ap = aplazosDe.get(m.id) ?? 0;
      sumaAp += ap * w;
      pesosAp += ap * w;
    }
    promedioPonderadoSinAplazos = pesos > 0 ? redondear(suma / pesos) : null;
    promedioPonderado = pesos + pesosAp > 0 ? redondear((suma + sumaAp) / (pesos + pesosAp)) : null;
  }

  const firmas = materias
    .map((m) => estados.get(m.id)?.promedioFirma)
    .filter((f): f is number => f != null && Number.isFinite(f));

  const obligatorias = materias.filter((m) => !m.grupoOptativaId);
  const optExigidas = progreso.optativas.reduce((s, o) => s + o.exigidas, 0);
  const optAprobadas = progreso.optativas.reduce((s, o) => s + Math.min(o.aprobadas, o.exigidas), 0);
  const exigidas = obligatorias.length + optExigidas;
  const aprobadasExigidas = progreso.obligatoriasAprobadas + optAprobadas;

  const nivelesPendientes = [
    ...new Set(obligatorias.filter((m) => estado(m.id) !== 'aprobada').map((m) => m.semestre)),
  ].sort((a, b) => a - b);

  // De 2 a 5: materias por la nota con que las aprobó. El 1 son los finales aplazados.
  const distribucion = [1, 2, 3, 4, 5].map((nota) => ({
    nota,
    cantidad: nota === 1 ? prom.aplazos : [...notas.values()].filter((n) => Math.round(n) === nota).length,
  }));

  const niveles = new Map<number, Materia[]>();
  for (const m of obligatorias) niveles.set(m.semestre, [...(niveles.get(m.semestre) ?? []), m]);
  const porNivel: DatosNivel[] = [...niveles.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([nivel, ms]) => ({
      nivel,
      total: ms.length,
      aprobadas: ms.filter((m) => estado(m.id) === 'aprobada').length,
      promedio: promedio(ms.map((m) => notas.get(m.id)).filter((n): n is number => n != null)),
      promedioConAplazos: conAplazos(ms),
    }));

  // Las optativas van aparte, debajo de los niveles: cuenta las que exige el
  // plan y promedia todas las que aprobó (aunque pase del mínimo).
  const deOptativas = materias.filter((m) => m.grupoOptativaId);
  const optativas = optExigidas > 0 || deOptativas.length > 0
    ? {
      aprobadas: optAprobadas,
      total: optExigidas,
      promedio: promedio(deOptativas.map((m) => notas.get(m.id)).filter((n): n is number => n != null)),
      promedioConAplazos: conAplazos(deOptativas),
    }
    : null;

  // Evolución por semestre: solo los finales con periodo cargado.
  const delPlan = new Set(materias.filter((m) => !esSeminario(m.nombre)).map((m) => m.id));
  const propios = intentos.filter((i) => delPlan.has(i.materiaId) && (i.tipo ?? 'final') === 'final');
  const periodos = new Map<string, IntentoFinal[]>();
  for (const i of propios) {
    if (!i.periodo) continue;
    periodos.set(i.periodo, [...(periodos.get(i.periodo) ?? []), i]);
  }
  const acumuladas: number[] = [];
  const porPeriodo: DatosPeriodo[] = [...periodos.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([periodo, is]) => {
      // Los aplazos (1) cuentan como nota, igual que en el promedio general.
      const todas = is.map((i) => i.nota);
      const ok = todas.filter((n) => n >= 2);
      acumuladas.push(...todas);
      return {
        periodo,
        etiqueta: etiquetaPeriodo(periodo),
        aprobados: ok.length,
        aplazos: todas.length - ok.length,
        promedio: promedio(todas),
        acumulado: promedio(acumuladas),
      };
    });

  const finalesAprobados = propios.filter((i) => i.nota >= 2).length;
  const finalesPendientes = pendientes.filter((id) => delPlan.has(id)).length;

  return {
    progreso,
    // Hay dos versiones de cada promedio: con aplazos (el 1 es una nota más) y sin ellos.
    promedio: prom.conAplazos,
    promedioSinAplazos: prom.sinAplazos,
    aplazos: prom.aplazos,
    promedioPonderado,
    promedioPonderadoSinAplazos,
    promedioFirma: firmas.length ? Math.round((firmas.reduce((s, x) => s + x, 0) / firmas.length) * 10) / 10 : null,
    aprobadas: materias.filter((m) => estado(m.id) === 'aprobada').length,
    firmadas: materias.filter((m) => estado(m.id) === 'firmada').length,
    cursando: materias.filter((m) => estado(m.id) === 'cursando').length,
    exigidas,
    faltan: Math.max(0, exigidas - aprobadasExigidas),
    nivelesPendientes,
    distribucion,
    porNivel,
    optativas,
    porPeriodo,
    finalesSinSemestre: propios.filter((i) => !i.periodo).length,
    finalesRendidos: propios.length + finalesPendientes,
    // Contadas una por una: comparar el total de aprobadas con el de intentos falla con aplazos (sexta revisión).
    // Los seminarios no tienen final: no entran (sexta revisión).
    aprobadasSinFinal: materias.filter((m) => !esSeminario(m.nombre) && estado(m.id) === 'aprobada' && !propios.some((i) => i.materiaId === m.id && i.nota >= 2)).length,
    finalesCalificados: propios.length,
    finalesPendientes,
    finalesAprobados,
    // Solo sobre los que ya tienen nota: un final que espera la nota no es aplazo.
    efectividad: propios.length ? Math.round((finalesAprobados / propios.length) * 100) : null,
  };
}

/**
 * Optativas aprobadas por encima de lo que exige cada grupo: cuentan como
 * aprobadas pero no suman al avance (auditoría del 16/12: "5 aprobadas, 4
 * cuentan para el plan").
 */
export function optativasDeMas(p: Pick<Progreso, 'optativas'>): number {
  return p.optativas.reduce((a, o) => a + Math.max(0, o.aprobadas - o.exigidas), 0);
}

/**
 * Lo que falta de optativas, nombrando cada grupo cuando hay más de uno (por
 * ejemplo un idioma y dos optativas), para no sumarlos como "3 optativas".
 */
export function textoFaltanOptativas(p: Pick<Progreso, 'optativas'>): string | null {
  const faltan = p.optativas.map((o) => ({ nombre: o.grupo.nombre, n: Math.max(0, o.exigidas - o.aprobadas) })).filter((o) => o.n > 0);
  if (!faltan.length) return null;
  if (p.optativas.length === 1) return `${faltan[0].n} ${faltan[0].n === 1 ? 'optativa' : 'optativas'}`;
  const partes = faltan.map((o) => `${o.n} de ${o.nombre}`);
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}
