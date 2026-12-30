/**
 * El movimiento de la app, en números. Hay un solo lenguaje:
 * - Avanzar y volver: la pantalla entra de costado y se va por donde vino (plugins/transiciones.js).
 * - Lo que se toca y se transforma en su pantalla, y las pestañas: como el acceso (lib/transformacion).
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
