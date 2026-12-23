/** Altura en puntos y velocidad de PanResponder en puntos por milisegundo. */
export function soltarHoja(apertura: number, alto: number, vy: number) {
  const velocidad = Math.max(-2.5, Math.min(2.5, vy));
  const recorrido = Math.max(1, alto);
  // Un gesto corto basta si lleva impulso. Al invertirlo se puede recuperar la hoja.
  const cerrar = (1 - apertura) * recorrido + velocidad * 175 > Math.min(260, recorrido * 0.46);
  return { cerrar, velocidad: -velocidad * 1000 / recorrido };
}
