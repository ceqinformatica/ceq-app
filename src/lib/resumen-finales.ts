/**
 * Vista general de finales: por cada materia que todavía no aprobó, cuántos de
 * los 3 finales le quedan. Funciones puras, sobre los mismos datos de la malla.
 */
import { aplazosDeLaCursada, esFinalRendido, llamadosRestantes, llamadosUsados } from './finales.ts';
import { esSeminario, type EstadoEstudiante, type Materia } from './progreso.ts';

/** Una fila de `examenes_finales` con lo mínimo para contar llamados. */
export interface FinalBruto {
  materia_id: string;
  nota: number | null;
  llamado: number | null;
  tipo: string | null;
  cursada_anterior: boolean | null;
  /** Semestre en que lo rindió ("2026-1"). Las copias guardadas antes no lo traen. */
  periodo?: string | null;
}

export interface FinalesDeMateria {
  materiaId: string;
  nombre: string;
  nivel: number;
  estado: string;
  usados: number;
  /** null: hay finales sin semestre ni llamado y no se puede calcular. */
  restantes: number | null;
  aplazos: number;
  debeRecursar: boolean;
  /** Rindió un final y espera la nota. */
  esperaNota: boolean;
}

export interface ResumenFinales {
  materias: FinalesDeMateria[];
  /** Suma de los finales que quedan (solo de las materias que se pudieron calcular). */
  totalRestantes: number;
  /** Materias que hay que volver a cursar (3 aplazos). */
  porRecursar: number;
  /** Materias con finales sin ubicar (no se pudo calcular). */
  sinCalcular: number;
}

export function resumenFinales(
  materias: Pick<Materia, 'id' | 'nombre' | 'semestre'>[],
  estados: Map<string, Pick<EstadoEstudiante, 'estado'>>,
  finales: FinalBruto[],
): ResumenFinales {
  const filas: FinalesDeMateria[] = [];
  for (const m of materias) {
    if (esSeminario(m.nombre)) continue;
    const estado = estados.get(m.id)?.estado ?? 'pendiente';
    if (estado === 'aprobada') continue;
    const propios = finales.filter((f) => f.materia_id === m.id);
    // Sin firma ni finales cargados todavía no hay nada que contar.
    if (estado !== 'firmada' && !propios.some((f) => !f.cursada_anterior && esFinalRendido(f.tipo))) continue;
    const { aplazos, debeRecursar } = aplazosDeLaCursada(propios);
    filas.push({
      materiaId: m.id,
      nombre: m.nombre,
      nivel: m.semestre,
      estado,
      usados: llamadosUsados(propios),
      restantes: debeRecursar ? 0 : llamadosRestantes(propios),
      aplazos,
      debeRecursar,
      esperaNota: propios.some((f) => f.tipo === 'pendiente' && !f.cursada_anterior),
    });
  }
  // Primero las que hay que mirar: por recursar, sin calcular, y las que menos finales tienen.
  filas.sort((a, b) =>
    Number(b.debeRecursar) - Number(a.debeRecursar)
    || Number(b.restantes == null) - Number(a.restantes == null)
    || (a.restantes ?? 0) - (b.restantes ?? 0)
    || a.nivel - b.nivel
    || a.nombre.localeCompare(b.nombre));
  return {
    materias: filas,
    totalRestantes: filas.reduce((s, f) => s + (f.debeRecursar ? 0 : f.restantes ?? 0), 0),
    porRecursar: filas.filter((f) => f.debeRecursar).length,
    sinCalcular: filas.filter((f) => !f.debeRecursar && f.restantes == null).length,
  };
}
