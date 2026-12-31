/** Un botón para terminar algo que el navegador solo deja hacer en el momento de tocar. Lo dibuja `UltimoToque`. */
export type PedidoDeToque = { titulo: string; boton: string; accion: () => Promise<unknown> };

let actual: { pedido: PedidoDeToque; cerrar: (hecho: boolean) => void } | null = null;
const oyentes = new Set<() => void>();
const poner = (nuevo: typeof actual) => { actual = nuevo; oyentes.forEach((f) => f()); };

/** Muestra el botón. Contesta true cuando se tocó y salió bien, false si se cerró. */
export function pedirToque(pedido: PedidoDeToque): Promise<boolean> {
  actual?.cerrar(false);
  return new Promise((listo) => poner({ pedido, cerrar: (hecho) => { poner(null); listo(hecho); } }));
}
export const pedidoDeToque = () => actual;
export const alPedirToque = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
