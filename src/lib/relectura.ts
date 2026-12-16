/**
 * Si una relectura falla (por ejemplo, sin conexión) y ya había datos de lo mismo,
 * se dejan los que había: así no se desmonta lo que está en pantalla ni se pierde
 * lo escrito. Sin datos previos, se muestra el error.
 */
export function trasErrorDeLectura<T extends { id: string }>(previo: T | null, id: string, tieneDatos: (p: T) => boolean, conError: T): T {
  return previo && previo.id === id && tieneDatos(previo) ? previo : conError;
}
