/**
 * Selectores del sistema que abre la app (elegir un PDF o una foto). Mientras
 * uno está abierto la app pasa a segundo plano; al volver no tiene que pedir
 * el PIN ni la huella, porque la persona nunca salió de la app (N-C5). Si se
 * bloqueara, la pantalla que abrió el selector se desmonta y lo elegido se
 * pierde (el PDF del extracto) o se sube sin ningún mensaje (la foto).
 */
let abiertos = 0;
let aperturaReciente = 0;
/** Un selector se espera abierto a lo sumo este rato: más, y se vuelve a pedir el PIN. */
export const MAX_MS_SELECTOR = 3 * 60 * 1000;

/** Abre un selector propio contando que está abierto. */
export async function conSelectorPropio<T>(abrir: () => Promise<T>): Promise<T> {
  abiertos++;
  aperturaReciente = Date.now();
  try {
    return await abrir();
  } finally {
    abiertos = Math.max(0, abiertos - 1);
  }
}

/** ¿Hay un selector propio abierto ahora? (se mira al pasar a segundo plano). */
export const haySelectorAbierto = (ahora: number = Date.now()): boolean =>
  abiertos > 0 && ahora - aperturaReciente < MAX_MS_SELECTOR;
