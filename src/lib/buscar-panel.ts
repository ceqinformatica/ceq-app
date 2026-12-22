/** Buscador del panel de admin: sin mayúsculas ni tildes, todas las palabras tienen que aparecer. Sin dependencias de React. */
const limpiar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function coincide(consulta: string, ...textos: (string | undefined)[]): boolean {
  const palabras = limpiar(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const pajar = limpiar(textos.filter(Boolean).join(' '));
  return palabras.every((p) => pajar.includes(p));
}
