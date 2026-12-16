/**
 * Un guardado a la vez. Si piden otro mientras viaja uno, se guarda después el
 * último pedido (los del medio se saltean). No compara con lo que ya está
 * guardado: lo de la pantalla puede estar atrasado mientras viaja otro
 * guardado, y volver a escribir el mismo valor no hace daño.
 */
export function crearColaDeGuardado<T>(guardarUno: (valor: T) => Promise<void>) {
  let enVuelo = false;
  let siguiente: { valor: T } | null = null;
  async function pedir(valor: T): Promise<void> {
    if (enVuelo) {
      siguiente = { valor };
      return;
    }
    enVuelo = true;
    try {
      await guardarUno(valor);
    } finally {
      enVuelo = false;
      const s = siguiente;
      siguiente = null;
      if (s) await pedir(s.valor);
    }
  }
  return { pedir, ocupado: () => enVuelo };
}
