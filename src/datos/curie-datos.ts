import { cargarMalla } from './academico';
import type { GrupoResumen, MateriaResumen } from '../lib/curie-datos';

export type DatosCarrera = { carrera: string | null; plan: string | null; materias: MateriaResumen[]; grupos: GrupoResumen[] };

/** Materias del plan de la persona con su estado y nota, y el avance de cada grupo de optativas. */
export async function cargarDatosCarrera(planId: string, carreraId: string | null): Promise<DatosCarrera> {
  const malla = await cargarMalla(planId, carreraId);
  const materias: MateriaResumen[] = malla.materias.map((m) => {
    const e = malla.estados.get(m.id);
    return { nombre: m.nombre, semestre: m.semestre, estado: e?.estado ?? 'pendiente', nota: e?.estado === 'aprobada' ? (e.notaFinal ?? null) : null, optativa: !!m.grupoOptativaId };
  });
  const grupos: GrupoResumen[] = malla.grupos.map((g) => ({
    nombre: g.nombre,
    exigidas: g.cantidadExigida,
    aprobadas: malla.materias.filter((m) => m.grupoOptativaId === g.id && malla.estados.get(m.id)?.estado === 'aprobada').length,
  }));
  return { carrera: malla.carrera, plan: malla.plan?.nombre ?? null, materias, grupos };
}
