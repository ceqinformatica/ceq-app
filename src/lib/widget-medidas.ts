/**
 * Medidas del widget de la pantalla de inicio según el tamaño que le da
 * Android. El diseño está pensado para un widget de 2x2 en un celular (unos
 * 190 dp de lado): en una tablet el mismo widget mide el doble o más, así que
 * todo (letra, márgenes, íconos) se agranda en proporción en vez de quedar
 * chiquito en una esquina. Cuando sobra ancho se usan dos columnas.
 * Sin dependencias para poder probarlo con node --test.
 */

/** Lado del widget de 2x2 de un celular, en dp: con este tamaño la escala es 1. */
export const LADO_BASE = 190;
/** Hasta cuánto se agranda (más que esto ya se ve desproporcionado). */
export const ESCALA_MAXIMA = 1.6;
/**
 * Qué tanto acompaña la letra al tamaño: con 1 un widget del doble de lado
 * tendría letra del doble (y mostraría lo mismo que en el celular); con 0.6
 * crece algo menos, así que además entran más clases.
 */
const CRECIMIENTO = 0.6;

/**
 * Alto de cada clase de la lista y lo que ocupan el borde, el encabezado y el
 * examen (en dp del diseño base, con la letra a 1.17 de alto por línea como
 * Android), más un margen chico por si la fuente del celular es más alta.
 */
const FILA = 38;
const BORDE = 28;
const ENCABEZADO = 15;
const EXAMEN = 48;
const MARGEN = 4;

export type ModoWidget = 'chico' | 'normal' | 'ancho';

export interface MedidasWidget {
  /** Por cuánto se multiplica cada medida del diseño base. */
  escala: number;
  /** Por cuánto se multiplica cada letra: la escala y el tamaño de letra del sistema (con tope). */
  escalaLetra: number;
  /** Tamaño del widget medido en dp del diseño base (ancho / escala). */
  anchoBase: number;
  altoBase: number;
  /** chico: una sola clase; normal: lista; ancho: lista a la izquierda y el examen a la derecha. */
  modo: ModoWidget;
  /** Cuántas clases entran en la lista (al menos 1). */
  filas: number;
}

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const numero = (x: number, porDefecto: number) => (Number.isFinite(x) && x > 0 ? x : porDefecto);

export function medirWidget(ancho: number, alto: number, opciones: { tamañoLetra?: number; conExamen?: boolean } = {}): MedidasWidget {
  const a = numero(ancho, LADO_BASE);
  const h = numero(alto, LADO_BASE);
  const escala = Math.round(acotar(Math.pow(Math.min(a, h) / LADO_BASE, CRECIMIENTO), 1, ESCALA_MAXIMA) * 100) / 100;
  // La letra del sistema se respeta un poco (hasta 20 % más) sin que el texto se salga del widget.
  const letra = acotar(numero(opciones.tamañoLetra ?? 1, 1), 1, 1.2);
  const anchoBase = a / escala;
  const altoBase = h / escala;

  let modo: ModoWidget = 'normal';
  if (anchoBase < 250 || altoBase < 150) modo = 'chico';
  else if (anchoBase >= 420 && anchoBase >= altoBase * 1.9) modo = 'ancho';

  // En el modo ancho el examen va al costado, así que no le quita lugar a la lista.
  const examenAbajo = opciones.conExamen && modo === 'normal';
  const libre = altoBase - BORDE - ENCABEZADO - MARGEN - (examenAbajo ? EXAMEN : 0);
  const filas = Math.max(1, Math.floor(libre / (FILA * letra)));

  return { escala, escalaLetra: Math.round(escala * letra * 100) / 100, anchoBase, altoBase, modo, filas };
}
