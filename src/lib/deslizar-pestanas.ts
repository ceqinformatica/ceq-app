/**
 * Cuándo un deslizamiento de dedo cambia de pestaña. El deslizador nativo
 * cambiaba con el mínimo roce; acá hace falta un gesto claramente horizontal
 * y de poca distancia (o un golpe rápido, que alcanza con muy poco recorrido), y las listas que se
 * desplazan a los costados (como "Hoy" en Inicio) tienen prioridad.
 */
export const GESTO_PESTANAS = {
  /** Desde cuántos puntos de recorrido horizontal se toma el gesto. */
  inicio: 14,
  /** Cuánto más horizontal que vertical tiene que ser para tomar el gesto (tolera diagonales suaves). */
  razon: 1.4,
  /** Al soltar alcanza con que sea un poco más horizontal que vertical. */
  razonAlSoltar: 1,
  /** Recorrido que alcanza al soltar. */
  distancia: 56,
  /** Si es rápido (puntos por ms), alcanza con menos recorrido… */
  rapidez: 0.35,
  /** …pero no menos que esto. */
  distanciaRapida: 24,
};

/** ¿El movimiento ya parece un deslizamiento horizontal (y no un scroll o un toque)? */
export function esDeslizamientoHorizontal(dx: number, dy: number): boolean {
  return Math.abs(dx) >= GESTO_PESTANAS.inicio && Math.abs(dx) > Math.abs(dy) * GESTO_PESTANAS.razon;
}

/** Al soltar: 1 = pasar a la pestaña siguiente (dedo hacia la izquierda), -1 = a la anterior, 0 = quedarse. */
export function pestanaAlSoltar(dx: number, dy: number, vx: number): -1 | 0 | 1 {
  const largo = Math.abs(dx);
  if (largo <= Math.abs(dy) * GESTO_PESTANAS.razonAlSoltar) return 0;
  const alcanza = largo >= GESTO_PESTANAS.distancia || (Math.abs(vx) >= GESTO_PESTANAS.rapidez && largo >= GESTO_PESTANAS.distanciaRapida);
  if (!alcanza) return 0;
  return dx < 0 ? 1 : -1;
}

/** Pestaña a la que se llega (o la misma si no hay más para ese lado). */
export const pestanaVecina = (indice: number, paso: -1 | 0 | 1, total: number) => Math.min(total - 1, Math.max(0, indice + paso));

/**
 * Las listas que se desplazan de costado avisan acá que el dedo está sobre
 * ellas: mientras tanto el gesto de pestañas no se toma.
 */
export const zonaHorizontal = { activa: false };

/** Para poner en un ScrollView horizontal: {...ZONA_HORIZONTAL}. */
export const ZONA_HORIZONTAL = {
  onTouchStart: () => { zonaHorizontal.activa = true; },
  onTouchEnd: () => { zonaHorizontal.activa = false; },
  onTouchCancel: () => { zonaHorizontal.activa = false; },
};
