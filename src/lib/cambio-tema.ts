/**
 * El paso de un tema a otro: se saca una foto de la pantalla, se la pone encima, se cambia el tema debajo y la
 * foto se desvanece. Si la foto tarda, falla o nunca avisa que se ve, el tema cambia igual. Sin React Native,
 * para node --test.
 */
export function crearCambioDeTema<P>({ sacar, borrar, mostrar, aplicar, limite = 400 }: {
  sacar: () => Promise<string>;
  borrar: (uri: string) => void;
  /** Pone la foto encima de todo, o la saca con null. */
  mostrar: (uri: string | null) => void;
  aplicar: (p: P) => void;
  /** Cuánto se espera sacar la foto, y otro tanto que se vea. */
  limite?: number;
}) {
  let pendiente: { p: P } | null = null;
  let foto: string | null = null;
  let reloj: ReturnType<typeof setTimeout> | undefined;

  const soltar = () => {
    clearTimeout(reloj);
    const elegido = pendiente;
    pendiente = null;
    if (elegido) aplicar(elegido.p);
  };
  const quitar = (uri: string) => {
    // Si mientras tanto se eligió otro tema, la que está puesta es otra.
    if (foto === uri) {
      foto = null;
      mostrar(null);
    }
    borrar(uri);
  };

  return {
    /** `directo`: sin foto (es el mismo tema, o la persona pidió menos movimiento). */
    pedir(p: P, directo: boolean) {
      if (pendiente) {
        // Otro toque mientras se prepara el cambio: vale el último.
        pendiente = { p };
        return;
      }
      pendiente = { p };
      if (directo) return soltar();
      let vencido = false;
      const sinFoto = () => {
        if (vencido) return;
        vencido = true;
        soltar();
      };
      reloj = setTimeout(sinFoto, limite);
      sacar().then((uri) => {
        if (vencido) return borrar(uri);
        clearTimeout(reloj);
        foto = uri;
        mostrar(uri);
        reloj = setTimeout(() => {
          soltar();
          quitar(uri);
        }, limite);
      }, sinFoto);
    },
    /** La foto ya se ve: se cambia el tema debajo. false si esa foto ya no cuenta. */
    lista(uri: string): boolean {
      if (foto !== uri) return false;
      soltar();
      return true;
    },
    fallo(uri: string) {
      if (foto !== uri) return;
      soltar();
      quitar(uri);
    },
    quitar,
  };
}
