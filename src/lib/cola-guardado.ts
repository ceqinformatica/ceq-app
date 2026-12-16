/**
 * Un guardado a la vez. Si piden otro mientras viaja uno, se guarda después el
 * último pedido (los del medio se saltean).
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

/**
 * Guardado de un campo de texto contra la base, en cola. `base` es el texto de
 * lo que está en la base según este campo: si lo pedido es igual, no se
 * escribe (el texto del campo es una vista con pérdida de la fila: reescribirlo
 * pisaría un conteo de clases o la casilla de "cumplí"). Se actualiza sola al
 * guardar bien; desde afuera (un Deshacer, otra pantalla, una relectura) solo
 * con la cola libre, así una vista atrasada no la pisa mientras viaja un
 * guardado. Si un guardado falla, la base queda desconocida (pudo haberse
 * escrito igual) hasta el próximo guardado bueno o un fijarBase: mientras tanto
 * todo pedido se escribe, aunque sea el valor de antes.
 */
export function crearGuardadoDeCampo(baseInicial: string, guardar: (texto: string) => Promise<void>, opciones: {
  esValido?: (texto: string) => boolean;
  alSaltear?: (texto: string) => void;
  /** Cuándo dos textos dicen lo mismo (ej. "85", "85,0" y "85 %"). Por defecto, texto exacto. */
  igual?: (a: string, b: string) => boolean;
} = {}) {
  // null = no se sabe qué quedó en la base (falló un guardado: pudo haberse escrito igual
  // y cortarse la respuesta). Entonces el próximo pedido se escribe sí o sí.
  let base: string | null = baseInicial;
  const igual = opciones.igual ?? ((a: string, b: string) => a === b);
  const cola = crearColaDeGuardado<string>(async (t) => {
    if (opciones.esValido && !opciones.esValido(t)) return;
    if (base != null && igual(t, base)) {
      opciones.alSaltear?.(t);
      return;
    }
    try {
      await guardar(t);
    } catch (e) {
      base = null;
      throw e;
    }
    base = t;
  });
  return {
    pedir: cola.pedir,
    ocupado: cola.ocupado,
    base: () => base,
    /** Lo que hay en la base cambió por otro lado (o se volvió a leer): se toma solo si no hay un guardado en curso. */
    fijarBase: (t: string) => {
      if (!cola.ocupado()) base = t;
    },
  };
}
