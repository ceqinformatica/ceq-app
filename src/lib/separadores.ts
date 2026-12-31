/**
 * La app no usa el punto centrado ni la viñeta para separar textos: usa guion, coma o dos renglones
 * (pedido de Josie, 30/12). Esto es para lo que quedó guardado de antes (títulos de horarios, datos de
 * trámites, textos de avisos): se muestra sin el punto aunque en la base siga con él.
 * Solo toca el que separa: con espacio a los dos lados, o al principio de un renglón.
 */
export function sinPuntoCentrado(texto: string, separador = ' - '): string {
  return texto.replace(/^[ \t]*[·•][ \t]+/gm, '- ').replace(/[ \t]+[·•][ \t]+/g, separador);
}

/** Un horario guardado con "Horario de clases · 1.er periodo 2027" se ve con guion. */
export const conTituloSinPunto = <T extends { titulo: string }>(h: T): T => ({ ...h, titulo: sinPuntoCentrado(h.titulo) });

/** Los datos cortos de un trámite llevan coma: con guion, un correo y un teléfono se confunden. */
export function tramiteSinPunto<T extends { contacto: string | null; plazo: string | null; donde: string | null; costo: string | null }>(t: T): T {
  const limpio = (x: string | null) => (x == null ? null : sinPuntoCentrado(x, ', '));
  return { ...t, contacto: limpio(t.contacto), plazo: limpio(t.plazo), donde: limpio(t.donde), costo: limpio(t.costo) };
}

/** El texto simple de un aviso con lista se guardaba con viñetas. */
export const avisoSinPunto = <T extends { cuerpo: string }>(a: T): T => ({ ...a, cuerpo: sinPuntoCentrado(a.cuerpo) });
