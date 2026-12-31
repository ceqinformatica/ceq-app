/**
 * Las decisiones de un apartado que se abre y se cierra (components/cambio, `Despliega`), aparte del
 * dibujo para poder probarlas. `correr` dice hacia dónde arranca el movimiento; `alto`, desde qué medida.
 */
export type Despliegue = {
  fase: 'cerrado' | 'moviendo' | 'abierto';
  abierto: boolean;
  /** Se está por abrir y todavía no se sabe cuánto mide. */
  espera: boolean;
  /** Lo último que midió lo de adentro. */
  medido: number;
};
export type PasoDespliegue = { e: Despliegue; correr?: 0 | 1; alto?: number };

export const despliegueInicial = (abierto: boolean, animado: boolean): Despliegue => ({
  fase: abierto && !animado ? 'abierto' : 'cerrado', abierto: abierto && !animado, espera: false, medido: 0,
});

/** Se tocó para abrir o cerrar. `montado`: cerrado queda escondido, sin desmontarse. */
export function alTocarDespliegue(e: Despliegue, abierto: boolean, montado: boolean, reducido: boolean): PasoDespliegue {
  if (abierto === e.abierto) return { e };
  if (reducido) return { e: { ...e, abierto, espera: false, fase: abierto ? 'abierto' : 'cerrado' } };
  // Lo escondido ya tiene su medida, y Android no la vuelve a avisar si no cambió: se arranca con esa.
  // Lo que recién se monta espera a medirse.
  if (abierto && e.fase === 'cerrado' && !(montado && e.medido > 0)) return { e: { ...e, abierto, espera: true, fase: 'moviendo' } };
  return { e: { ...e, abierto, espera: false, fase: 'moviendo' }, correr: abierto ? 1 : 0, alto: e.medido };
}

/** El sistema avisó cuánto mide. Escondido avisa 0, que no es una medida. */
export function alMedirDespliegue(e: Despliegue, alto: number): PasoDespliegue {
  if (alto <= 0) return { e };
  return { e: { ...e, medido: alto, espera: false }, alto, correr: e.espera && e.abierto ? 1 : undefined };
}

/** Terminó el movimiento. */
export const alTerminarDespliegue = (e: Despliegue): Despliegue => ({ ...e, fase: e.abierto ? 'abierto' : 'cerrado' });
