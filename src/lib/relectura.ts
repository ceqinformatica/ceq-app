/**
 * Si una relectura falla (por ejemplo, sin conexión) y ya había datos de lo mismo,
 * se dejan los que había, marcados como desactualizados: así no se desmonta lo que
 * está en pantalla ni se pierde lo escrito, pero nada que escriba (guardar la firma,
 * armar un Deshacer) los toma como si estuvieran al día. Sin datos previos, se
 * muestra el error.
 */
export function trasErrorDeLectura<T extends { id: string; desactualizada?: string }>(
  previo: T | null,
  id: string,
  tieneDatos: (p: T) => boolean,
  conError: T,
  aviso: string,
): T {
  return previo && previo.id === id && tieneDatos(previo) ? { ...previo, desactualizada: aviso } : conError;
}
