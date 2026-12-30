/**
 * De qué cuenta es lo que se está haciendo. Un pedido puede contestar segundos después, con otra cuenta ya
 * abierta en el mismo celular: lo que llega tarde de la anterior se descarta, y lo que faltaba guardar no se
 * guarda en la nueva. Sin dependencias, para node --test.
 */

/** La cuenta con la que empezó algo. Toda función que guarda la recibe; las pantallas la toman de `useCuenta`. */
export interface Cuenta { readonly uid: string | null }

let abierta: Cuenta = { uid: null };
let turno = 0;
const oyentes = new Set<() => void>();

/** La llama la sesión apenas cambia la cuenta. Entrar sin nadie antes no descarta nada: no había de quién. */
export function fijarCuentaAbierta(uid: string | null) {
  if (abierta.uid === uid) return;
  if (abierta.uid !== null) turno++;
  abierta = { uid };
  oyentes.forEach((f) => f());
}

/** La de ahora. En una pantalla va `useCuenta`: esta, tomada a mitad de un guardado, ya puede ser otra. */
export const cuentaAbierta = () => abierta;
export const sigueAbierta = (c: Cuenta) => c.uid === abierta.uid;

export function alCambiarCuenta(f: () => void): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

/** Sube cada vez que se deja una cuenta. Se toma ANTES de leer y se compara al recibir. */
export const turnoDeCuenta = () => turno;
