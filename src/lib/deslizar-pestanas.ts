import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Cuándo un deslizamiento de dedo cambia de pestaña. Alcanza con uno corto y rápido, o con uno
 * lento de poca distancia; tiene que ir de costado, y lo que se desplaza a los costados (los días de
 * la Agenda, los apuntes, el Diagrama) tiene prioridad. En Android lo reconoce la parte nativa
 * (modules/gesto-pestanas), antes de que la lista de la pantalla se quede con el dedo.
 */
export const GESTO_PESTANAS = {
  /** Desde cuántos puntos de recorrido horizontal se toma el gesto. */
  inicio: 10,
  /** Cuánto más horizontal que vertical tiene que ser para tomar el gesto (tolera diagonales suaves). */
  razon: 1.2,
  /** Recorrido que alcanza al soltar, por lento que sea. */
  distancia: 48,
  /** Con esta rapidez al soltar (puntos por ms) alcanza con un golpe corto. */
  rapidez: 0.2,
  /** Recorrido de ese golpe corto: menos que esto es un toque que resbaló. */
  golpe: 20,
};

/** Lo que recibe quien sigue el dedo: `dx`, `total` y `vertical` en puntos, `vx` en puntos por ms. */
export type PropsGesto = {
  children: ReactNode; estilo?: StyleProp<ViewStyle>;
  empieza: () => void; mueve: (dx: number) => void; suelta: (total: number, vertical: number, vx: number) => void; cancela: () => void;
};

/** ¿El movimiento ya parece un deslizamiento horizontal (y no un scroll o un toque)? */
export function esDeslizamientoHorizontal(dx: number, dy: number): boolean {
  return Math.abs(dx) >= GESTO_PESTANAS.inicio && Math.abs(dx) >= Math.abs(dy) * GESTO_PESTANAS.razon;
}

/**
 * Al soltar: 1 = pasar a la pestaña siguiente (dedo hacia la izquierda), -1 = a la anterior, 0 = quedarse.
 * Todo el recorrido tiene que ser más de costado que para arriba o abajo: desplazar una lista en arco no cambia de pestaña.
 */
export function pestanaAlSoltar(dx: number, dy: number, vx: number): -1 | 0 | 1 {
  if (Math.abs(dx) < GESTO_PESTANAS.golpe || Math.abs(dx) <= Math.abs(dy)) return 0;
  // Un golpe rápido manda, también para arrepentirse: volver rápido hacia el otro lado es quedarse.
  if (Math.abs(vx) >= GESTO_PESTANAS.rapidez) return Math.sign(vx) !== Math.sign(dx) ? 0 : dx < 0 ? 1 : -1;
  if (Math.abs(dx) < GESTO_PESTANAS.distancia) return 0;
  return dx < 0 ? 1 : -1;
}

/** Pestaña a la que se llega (o la misma si no hay más para ese lado). */
export const pestanaVecina = (indice: number, paso: -1 | 0 | 1, total: number) => Math.min(total - 1, Math.max(0, indice + paso));

/**
 * Las listas que se desplazan de costado avisan acá que el dedo está sobre
 * ellas: mientras tanto el gesto de pestañas no se toma.
 */
export const zonaHorizontal = { activa: false };

/** Para poner en algo que se desliza de costado: {...ZONA_HORIZONTAL}. En Android la parte nativa lo reconoce por el `nativeID`. */
export const ZONA_HORIZONTAL = {
  nativeID: 'zona-horizontal',
  onTouchStart: () => { zonaHorizontal.activa = true; },
  onTouchEnd: () => { zonaHorizontal.activa = false; },
  onTouchCancel: () => { zonaHorizontal.activa = false; },
};
