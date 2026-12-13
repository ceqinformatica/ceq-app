/**
 * Medidas de la barra de pestañas flotante (cápsula de abajo, al estilo de
 * iOS 26): las usan la barra, el relleno inferior de las pantallas y el
 * recorrido de bienvenida, así todos coinciden.
 *
 * La cápsula flota separada de los bordes; el contenido de las pantallas
 * pasa por debajo, así que cada pantalla deja abajo un `hueco` para que lo
 * último de la lista no quede tapado.
 */

/** Alto de la cápsula. */
export const ALTO_CAPSULA = 62;
/** Separación de la cápsula con los costados de la pantalla. */
export const MARGEN_CAPSULA = 12;
/** Ancho máximo (tablet en vertical): la cápsula queda centrada. */
export const ANCHO_MAXIMO_CAPSULA = 480;
/** Relleno interno entre el borde de la cápsula y la "lente" de la pestaña elegida. */
export const RELLENO_CAPSULA = 4;
/** Aire entre lo último de la pantalla y la cápsula. */
const AIRE_SOBRE_CAPSULA = 12;

export type Capsula = {
  /** Borde izquierdo de la cápsula. */
  x: number;
  ancho: number;
  alto: number;
  /** Distancia del borde inferior de la pantalla al de la cápsula. */
  separacion: number;
  /** Ancho de cada pestaña (y de la lente). */
  anchoPestana: number;
  /** Lo que cada pantalla tiene que dejar libre abajo para que nada quede tapado. */
  hueco: number;
};

/**
 * Dónde va la cápsula. `inferior`, `izquierda` y `derecha` son los márgenes
 * del área segura (barra de gestos o de botones de Android, recortes).
 */
export function medidasCapsula(anchoPantalla: number, inferior: number, cantidad: number, izquierda = 0, derecha = 0): Capsula {
  const disponible = Math.max(0, anchoPantalla - izquierda - derecha - MARGEN_CAPSULA * 2);
  const ancho = Math.min(disponible, ANCHO_MAXIMO_CAPSULA);
  const x = izquierda + (anchoPantalla - izquierda - derecha - ancho) / 2;
  // Por encima de la barra de gestos / botones, y nunca pegada al borde.
  const separacion = Math.max(inferior + 6, MARGEN_CAPSULA);
  return {
    x,
    ancho,
    alto: ALTO_CAPSULA,
    separacion,
    anchoPestana: (ancho - RELLENO_CAPSULA * 2) / Math.max(1, cantidad),
    hueco: ALTO_CAPSULA + separacion + AIRE_SOBRE_CAPSULA,
  };
}
