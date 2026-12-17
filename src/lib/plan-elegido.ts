/**
 * Elegir carrera y plan (bienvenida y "Cambiar carrera o plan"). Funciones puras.
 *
 * Cambiar de plan ya no borra el plan del perfil antes de elegir el nuevo:
 * hasta que se toca Guardar sigue el de antes, así que cerrar la app a mitad
 * de camino no deja la cuenta sin plan (auditoría externa del 16/12).
 */

type PlanMin = { id: string; carrera_id: string; vigente?: boolean | null };

/** El plan que aparece marcado al elegir una carrera: el preferido (el actual) si es de esa carrera, si no el vigente, o el único. */
export function planPorDefecto(planes: PlanMin[], preferidoId?: string | null): string | null {
  const previo = preferidoId ? planes.find((p) => p.id === preferidoId) : undefined;
  if (previo) return previo.id;
  const vigente = planes.find((p) => p.vigente);
  if (vigente) return vigente.id;
  return planes.length === 1 ? planes[0].id : null;
}

/** El plan elegido es de la carrera elegida (y está en la lista cargada). */
export const planDeLaCarrera = (planes: PlanMin[] | null | undefined, carreraId: string | null, planId: string | null): boolean =>
  !!planId && !!carreraId && !!planes?.some((p) => p.id === planId && p.carrera_id === carreraId);

/** Al cambiar de plan, Guardar se habilita solo si se eligió otro plan válido. */
export const hayCambioDePlan = (actualPlanId: string | null | undefined, planes: PlanMin[] | null | undefined, carreraId: string | null, planId: string | null): boolean =>
  planDeLaCarrera(planes, carreraId, planId) && planId !== actualPlanId;
