/**
 * La hora y la batería, claras u oscuras. Cada pantalla pide lo suyo, y lo que va encima de todo puede fijarlo mientras
 * está: la entrada que viene del acceso es celeste aunque debajo ya esté la app en oscuro. Sin React Native, para
 * node --test.
 */
export type IconosBarra = 'light' | 'dark';

export function crearBarra(aplicar: (e: IconosBarra) => void) {
  let pedido: IconosBarra = 'dark';
  let fijo: IconosBarra | null = null;
  return {
    /** Lo que pide la pantalla que se ve. Si algo lo tiene fijo, queda para cuando lo suelte. */
    pedir(e: IconosBarra) {
      pedido = e;
      aplicar(fijo ?? pedido);
    },
    /** null lo suelta y vuelve lo que había pedido la pantalla. */
    fijar(e: IconosBarra | null) {
      if (e === fijo) return;
      fijo = e;
      aplicar(fijo ?? pedido);
    },
  };
}
