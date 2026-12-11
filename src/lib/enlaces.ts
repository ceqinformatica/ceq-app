/**
 * Parte un texto (el cuerpo de un aviso) en tramos de texto y de enlace, para
 * que las direcciones https:// se puedan tocar. Solo https, como el resto de
 * los enlaces de la app (ver `esHttps` en tramites.ts).
 */
export type Tramo = { tipo: 'texto' | 'enlace'; valor: string };

const ENLACE = /https:\/\/[^\s<>"\\]+/gi;
/** Signos que suelen quedar pegados al final de una dirección en una oración. */
const COLA = /[.,;:!?…)\]}'"»]+$/;

export function partirEnlaces(texto: string): Tramo[] {
  const tramos: Tramo[] = [];
  let desde = 0;
  for (const m of texto.matchAll(ENLACE)) {
    let url = m[0];
    const cola = COLA.exec(url)?.[0] ?? '';
    // Un paréntesis que cierra uno abierto dentro de la dirección es parte de ella.
    if (cola.startsWith(')') && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
      url = url.slice(0, url.length - cola.length + 1);
    } else if (cola) url = url.slice(0, -cola.length);
    const inicio = m.index ?? 0;
    if (url.length <= 'https://'.length) continue;
    // Con usuario o clave (https://a@b) la dirección engaña sobre el destino: queda como texto.
    if (url.slice('https://'.length).split(/[/?#]/)[0].includes('@')) continue;
    if (inicio > desde) tramos.push({ tipo: 'texto', valor: texto.slice(desde, inicio) });
    tramos.push({ tipo: 'enlace', valor: url });
    desde = inicio + url.length;
  }
  if (desde < texto.length) tramos.push({ tipo: 'texto', valor: texto.slice(desde) });
  return tramos;
}
