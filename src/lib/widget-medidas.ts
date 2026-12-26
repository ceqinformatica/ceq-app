/**
 * Medidas del widget de la pantalla de inicio según el tamaño que le da
 * Android. El diseño está pensado para un celular. En una tablet el mismo
 * widget mide el doble o más, así que ahí todo (letra, márgenes, íconos) se
 * agranda en proporción en vez de quedar chiquito en una esquina, y cuando
 * sobra ancho se usan dos columnas. En un celular nada se agranda, aunque el
 * widget sea grande (un 4x4 sigue mostrando la lista).
 * Sin dependencias para poder probarlo con node --test.
 */

/** Lado del widget de 2x2 de un celular, en dp: con este tamaño la escala es 1. */
export const LADO_BASE = 190;
/** Hasta cuánto se agranda (más que esto ya se ve desproporcionado). */
export const ESCALA_MAXIMA = 1.6;
/**
 * Lado menor de la pantalla, en dp, desde el que se considera tablet. Android
 * usa 600, pero el alto que llega no cuenta las barras del sistema: una tablet
 * de 800x1280 a densidad 1,33 en horizontal informa unos 528. Un celular grande
 * con el tamaño de pantalla al mínimo puede informar de 480 a 530, así que el
 * corte firme es 540 y entre 500 y 540 decide la forma de la pantalla.
 */
export const PANTALLA_TABLET = 540;
/** Desde este lado menor, una pantalla de forma de tablet (no alargada) también cuenta. */
export const PANTALLA_TABLET_MINIMA = 500;
/**
 * Proporción máxima (lado mayor / lado menor) de una tablet: las tablets van de
 * 1,33 a 1,82 aun sin las barras del sistema; los celulares, de 2 para arriba.
 */
export const PROPORCION_TABLET = 1.9;
/**
 * Qué tanto acompaña la letra al tamaño: con 1 un widget del doble de lado
 * tendría letra del doble (y mostraría lo mismo que en el celular); con 0.6
 * crece algo menos, así que además entran más clases.
 */
const CRECIMIENTO = 0.6;

/** Alto de una línea de texto en Android: unas 1,33 veces el tamaño de la letra. */
export const ALTO_LINEA = 1.33;

/*
 * Lo que ocupa cada parte, en dp del diseño base. Lo fijo son márgenes y
 * rellenos; lo que va multiplicado por la letra son las líneas de texto.
 */
const BORDE = 28; // relleno de 14 arriba y abajo
const MARGEN = 4; // por si la fuente del celular es más alta
/** El encabezado: una línea de 12 (16 con letra normal; crece con la letra del sistema). */
export const altoEncabezado = (letra: number) => Math.max(16, 16 * letra);
/**
 * Una clase de la lista: margen de 8, dos líneas (14 + 11,5) a 1,33 y 2 dp
 * para el redondeo a píxeles de cada texto (cada uno puede medir 1 o 2 px más).
 */
export const altoFila = (letra: number) => 10 + 34 * letra;
/** El examen debajo de la lista: margen 6, relleno 14 y dos líneas (13 + 11). */
export const altoExamen = (letra: number) => 20 + 32 * letra;
/** El "Y 2 más hoy": margen 6 y una línea de 11. */
export const altoNota = (letra: number) => 6 + 15 * letra;
/** Lo de arriba del modo chico: encabezado, margen, título en dos líneas de 15, horario y aula de 11,5. */
const altoChico = (letra: number) => BORDE + altoEncabezado(letra) + MARGEN + 3 + (40 + 31) * letra;
/** Cada clase de más en el modo chico: margen de 6 (promedio), una línea de 12 y 1 dp de redondeo. */
export const altoLineaChica = (letra: number) => 7 + 16 * letra;

export type ModoWidget = 'chico' | 'normal' | 'ancho';

export interface MedidasWidget {
  /** Por cuánto se multiplica cada medida del diseño base. */
  escala: number;
  /** Por cuánto se multiplica cada letra: la escala y el tamaño de letra del sistema (con tope). */
  escalaLetra: number;
  /** El tamaño de letra del sistema ya acotado (1 a 1,2). */
  letra: number;
  /** Tamaño del widget medido en dp del diseño base (ancho / escala). */
  anchoBase: number;
  altoBase: number;
  /** chico: una clase grande; normal: lista; ancho: lista a la izquierda y el examen a la derecha. */
  modo: ModoWidget;
  /** Lugares para clases en la lista (modos normal y ancho); la nota "Y N más" usa uno. */
  filas: number;
  /** Modo chico: lugares para clases cortas debajo de la clase grande. */
  lineasChico: number;
}

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const numero = (x: number | undefined, porDefecto: number) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : porDefecto);

export interface OpcionesMedida {
  /** Tamaño de letra elegido en el sistema (1 = normal). */
  tamañoLetra?: number;
  /** Hay un examen para mostrar. */
  conExamen?: boolean;
  /** Tamaño de la pantalla en dp: decide si es tablet. Sin dato, se toma como celular. */
  pantalla?: { ancho?: number; alto?: number };
}

/**
 * Es pantalla de tablet: el lado menor mide 540 dp o más, o mide 500 o más y
 * la pantalla no es alargada como la de un celular (ver PANTALLA_TABLET).
 */
export function esTablet(pantalla?: { ancho?: number; alto?: number }): boolean {
  if (!pantalla) return false;
  const a = numero(pantalla.ancho, 0);
  const h = numero(pantalla.alto, 0);
  const menor = Math.min(a, h);
  if (menor >= PANTALLA_TABLET) return true;
  return menor >= PANTALLA_TABLET_MINIMA && Math.max(a, h) / menor <= PROPORCION_TABLET;
}

export function medirWidget(ancho: number, alto: number, opciones: OpcionesMedida = {}): MedidasWidget {
  const a = numero(ancho, LADO_BASE);
  const h = numero(alto, LADO_BASE);
  const tablet = esTablet(opciones.pantalla);
  const escala = tablet ? Math.round(acotar(Math.pow(Math.min(a, h) / LADO_BASE, CRECIMIENTO), 1, ESCALA_MAXIMA) * 100) / 100 : 1;
  // La letra del sistema se respeta un poco (hasta 20 % más) sin que el texto se salga del widget.
  const letra = acotar(numero(opciones.tamañoLetra, 1), 1, 1.2);
  const anchoBase = a / escala;
  const altoBase = h / escala;

  let modo: ModoWidget = 'normal';
  if (anchoBase < 250 || altoBase < 150) modo = 'chico';
  else if (tablet && anchoBase >= 420 && altoBase >= 180 && anchoBase >= altoBase * 1.9) modo = 'ancho';

  // En el modo ancho el examen va al costado, así que no le quita lugar a la lista.
  const examenAbajo = !!opciones.conExamen && modo === 'normal';
  const libre = altoBase - BORDE - altoEncabezado(letra) - MARGEN - (examenAbajo ? altoExamen(letra) : 0);
  let filas = Math.floor(libre / altoFila(letra));
  // Si no entra ni una clase entera, mejor la versión chica.
  if (modo !== 'chico' && filas < 1) modo = 'chico';
  filas = Math.max(1, filas);

  const libreChico = altoBase - altoChico(letra) - (opciones.conExamen ? altoExamen(letra) : 0);
  const lineasChico = Math.max(0, Math.min(4, Math.floor(libreChico / altoLineaChica(letra))));

  return { escala, escalaLetra: Math.round(escala * letra * 100) / 100, letra, anchoBase, altoBase, modo, filas, lineasChico };
}

/**
 * Cuántas clases mostrar y si va la nota "Y N más hoy", cuando hay `total`
 * clases y `lugar` lugares. La nota ocupa el lugar de una clase; con lugar
 * para una sola (o ninguna), se muestran las que entran y no va la nota.
 */
export function repartir(total: number, lugar: number): { mostrar: number; resto: number } {
  if (total <= lugar) return { mostrar: Math.max(0, total), resto: 0 };
  if (lugar <= 1) return { mostrar: Math.max(0, lugar), resto: 0 };
  return { mostrar: lugar - 1, resto: total - (lugar - 1) };
}

/** Cuántos lugares hay para el aviso de un feriado o asueto. */
export interface MedidasLibre {
  /** false si el widget es tan bajo que el "Hoy" de arriba le saca el lugar al aviso. */
  conEncabezado: boolean;
  /** true si solo entra una línea angosta: va "Feriado" a secas en vez de "Feriad…". */
  corto: boolean;
  /** Líneas para "Feriado: Año Nuevo" (letra 15). */
  lineasTitulo: number;
  /** Entra el "Hoy no hay clases" (letra 11,5). */
  conDetalle: boolean;
  /** Líneas para la próxima clase (letra 11,5); 0 = no entra. */
  lineasSiguiente: number;
}

const ALTO_TITULO = 20; // una línea de 15 a 1,33
const ALTO_DETALLE = 15.3; // una línea de 11,5 a 1,33
/** Ancho de una letra en negrita respecto de su tamaño: tirando a ancha, para no contar de menos las líneas. */
const ANCHO_LETRA = 0.62;

/** En cuántas líneas se parte un texto si entran `porLinea` letras en cada una (corta entre palabras, como Android). */
export function lineasDe(texto: string, porLinea: number): number {
  const tope = Math.max(1, Math.floor(porLinea));
  let lineas = 1;
  let usado = 0;
  for (const palabra of texto.trim().split(/\s+/)) {
    const n = palabra.length;
    if (usado > 0 && usado + 1 + n > tope) {
      lineas++;
      usado = 0;
    }
    usado += (usado > 0 ? 1 : 0) + n;
    // Una palabra más larga que la línea sigue en la de abajo.
    while (usado > tope) {
      lineas++;
      usado -= tope;
    }
  }
  return lineas;
}

/**
 * Reparte el alto del widget en un feriado o asueto: primero el nombre (hasta
 * 3 líneas), después "Hoy no hay clases" y, si sobra, la próxima clase.
 */
export function medirLibre(m: MedidasWidget, titulo: string, conExamen: boolean): MedidasLibre {
  const { letra } = m;
  const util = m.modo === 'ancho' ? ((m.anchoBase - BORDE - 14) * 3) / 5 : m.anchoBase - BORDE;
  // En el modo ancho el examen va al costado.
  const cuerpo = m.altoBase - BORDE - MARGEN - (conExamen && m.modo !== 'ancho' ? altoExamen(letra) : 0);
  // Con encabezado, el aviso lleva un margen de 6 arriba.
  const arriba = altoEncabezado(letra) + 6;
  const conEncabezado = cuerpo - arriba >= ALTO_TITULO * letra;
  const libre = cuerpo - (conEncabezado ? arriba : 0);
  const entran = Math.max(1, Math.floor(libre / (ALTO_TITULO * letra)));
  const porLinea = util / (15 * ANCHO_LETRA * letra);
  const pide = lineasDe(titulo, porLinea);
  const lineasTitulo = Math.min(3, entran, pide);
  // Con menos de 14 letras no se llega a leer qué feriado es.
  const corto = lineasTitulo === 1 && pide > 1 && porLinea < 14;
  // Cada renglón de abajo lleva 2 de margen.
  const queda = libre - lineasTitulo * ALTO_TITULO * letra;
  const detalle = 2 + ALTO_DETALLE * letra;
  const conDetalle = queda >= detalle;
  const lineasSiguiente = conDetalle ? Math.min(2, Math.max(0, Math.floor((queda - detalle - 2) / (ALTO_DETALLE * letra)))) : 0;
  return { conEncabezado, corto, lineasTitulo, conDetalle, lineasSiguiente };
}
