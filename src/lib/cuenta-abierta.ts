/**
 * De qué cuenta es lo que se está pidiendo. Un pedido puede contestar segundos después, con otra cuenta ya
 * abierta en el mismo celular: lo que llega tarde de la anterior se descarta siempre. Sin dependencias, para
 * node --test.
 */
let cuenta: string | null = null;
let turno = 0;

/** La llama la sesión apenas cambia la cuenta. Entrar sin nadie antes no descarta nada: no había de quién. */
export function fijarCuentaAbierta(uid: string | null) {
  if (cuenta !== null && cuenta !== uid) turno++;
  cuenta = uid;
}

/** Sube cada vez que se deja una cuenta. Se toma ANTES de pedir y se compara al recibir. */
export const turnoDeCuenta = () => turno;
