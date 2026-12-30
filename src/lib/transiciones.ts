/**
 * El movimiento de la app, en números. Hay un solo lenguaje:
 * - Avanzar y volver: la pantalla entra de costado y se va por donde vino (plugins/transiciones.js).
 * - Pestañas: el mismo movimiento, hacia el lado en que está la pestaña.
 * - Hojas y ventanas: suben y bajan.
 * - Lo que cambia dentro de una pantalla que ya está: un fundido corto.
 */

/** Lo que tarda en entrar o irse una pantalla o una pestaña (ms). */
export const DURACION_PANTALLA = 350;
/** Curva de las pantallas: arranca sin tirón y frena largo, de la misma familia que las del acceso. */
export const CURVA_PANTALLA = [0.2, 0, 0, 1] as const;
/** Fundido de lo que aparece en una pantalla que ya está quieta (ms). */
export const DURACION_FUNDIDO = 240;
/** Un "Cargando" que dura menos que esto no se llega a mostrar: evita el parpadeo (ms). */
export const ESPERA_CARGANDO = 300;

/**
 * Dónde va cada pestaña según la posición (0 = la primera), para usar en `interpolate`.
 * Entre vecinas es una al lado de la otra. En un salto largo (de Inicio a Más) las del medio
 * se saltean: la que se va y la que llega viajan juntas, como si fueran vecinas.
 */
export function lugarDePestana(i: number, desde: number, hasta: number, ancho: number): { inputRange: number[]; outputRange: number[] } {
  const a = Math.min(desde, hasta);
  const b = Math.max(desde, hasta);
  if (b - a <= 1) return { inputRange: [i - 1, i + 1], outputRange: [ancho, -ancho] };
  if (i > a && i < b) return { inputRange: [a, b], outputRange: [ancho * 2, ancho * 2] };
  // Lugar de la pestaña una vez que se sacan las del medio.
  const orden = i <= a ? i : a + 1 + (i - b);
  return { inputRange: [a - 1, a, b, b + 1], outputRange: [a - 1, a, a + 1, a + 2].map((p) => (orden - p) * ancho) };
}

/**
 * Posición mientras el dedo arrastra: sigue al dedo, no pasa de la pestaña vecina y en las puntas
 * (nada más para ese lado) cede apenas.
 */
export function posicionAlArrastrar(base: number, actual: number, dx: number, ancho: number, total: number): number {
  if (ancho <= 0) return base;
  const libre = Math.min(actual + 1, Math.max(actual - 1, base - dx / ancho));
  if (libre < 0) return Math.max(-0.12, libre * 0.25);
  if (libre > total - 1) return Math.min(total - 1 + 0.12, total - 1 + (libre - (total - 1)) * 0.25);
  return libre;
}
