/**
 * "Cambiar carrera o plan" (perfil) borra la carrera y el plan del perfil y
 * lleva a la bienvenida. Acá se recuerda cuál era, mientras la app sigue
 * abierta, para que la bienvenida lo traiga marcado y ofrezca volver sin
 * elegir todo de nuevo (IDIOTA C).
 */
let anterior: { carreraId: string; planId: string } | null = null;

export function recordarPlanAnterior(carreraId: string | null | undefined, planId: string | null | undefined) {
  anterior = carreraId && planId ? { carreraId, planId } : null;
}

export const planAnterior = () => anterior;

export function olvidarPlanAnterior() {
  anterior = null;
}
