import { cargarMalla } from './academico';
import type { MateriaResumen } from '../lib/curie-datos';

export type DatosCarrera = { carrera: string | null; plan: string | null; materias: MateriaResumen[]; promedio: number | null };

/** Materias del plan de la persona con su estado y nota, listas para que Curie las use. */
export async function cargarDatosCarrera(planId: string, carreraId: string | null): Promise<DatosCarrera> {
  const malla = await cargarMalla(planId, carreraId);
  const materias: MateriaResumen[] = malla.materias.map((m) => {
    const e = malla.estados.get(m.id);
    return { nombre: m.nombre, semestre: m.semestre, estado: e?.estado ?? 'pendiente', nota: e?.estado === 'aprobada' ? (e.notaFinal ?? null) : null, optativa: !!m.grupoOptativaId };
  });
  const notas = materias.filter((m) => m.nota != null).map((m) => m.nota as number);
  const promedio = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
  return { carrera: malla.carrera, plan: malla.plan?.nombre ?? null, materias, promedio };
}
