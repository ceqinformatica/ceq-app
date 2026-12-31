/**
 * Contenido con formato de un aviso (títulos, negritas, colores, fotos…).
 *
 * Se guarda en `avisos.contenido` (jsonb). El texto simple de siempre (`cuerpo`) y la
 * imagen de portada (`imagen_url`) se siguen guardando a la par: salen de este contenido.
 * Así las notificaciones, la lista de avisos y los celulares con una versión vieja de la
 * app (que solo conocen `cuerpo` e `imagen_url`) siguen mostrando bien cualquier aviso.
 *
 * Los colores son nombres, no códigos: cada uno tiene una versión para el modo claro y otra
 * para el oscuro, ya revisadas para que se lean (ver el test).
 */
import { LIMITE_AVISO } from './programacion.ts';

export const COLORES_AVISO = ['celeste', 'rojo', 'verde', 'naranja', 'violeta', 'gris'] as const;
export type ColorAviso = (typeof COLORES_AVISO)[number];
export type Alineacion = 'izquierda' | 'centro';

export type BloqueAviso =
  | { t: 'titulo'; texto: string; color?: ColorAviso; alinear?: Alineacion }
  | { t: 'subtitulo'; texto: string; color?: ColorAviso; alinear?: Alineacion }
  | { t: 'texto'; texto: string; negrita?: boolean; cursiva?: boolean; color?: ColorAviso; alinear?: Alineacion }
  | { t: 'lista'; texto: string; numerada?: boolean }
  | { t: 'imagen'; url: string; pie?: string }
  | { t: 'destacado'; texto: string; color: ColorAviso }
  | { t: 'boton'; texto: string; url: string }
  | { t: 'separador' };

/** `guardado` lo pone el editor en cada guardado: así la base sabe que el formato está al día (ver la migración). */
export type ContenidoAviso = { v: 1; bloques: BloqueAviso[]; guardado?: string };

export const MAX_BLOQUES = 40;
export const MAX_IMAGENES = 8;
export const MAX_TEXTO_BLOQUE = 3000;

/** Colores del texto y de los recuadros destacados, por tema. Todos con contraste ≥ 4,5:1. */
export const PALETA_AVISO: Record<ColorAviso, { nombre: string; claro: { texto: string; fondo: string }; oscuro: { texto: string; fondo: string } }> = {
  celeste: { nombre: 'Celeste', claro: { texto: '#14689C', fondo: '#E1F2FC' }, oscuro: { texto: '#8CCDF2', fondo: '#0F2F47' } },
  rojo: { nombre: 'Rojo', claro: { texto: '#B3261E', fondo: '#FDECEA' }, oscuro: { texto: '#FF9A93', fondo: '#3A1B1A' } },
  verde: { nombre: 'Verde', claro: { texto: '#1B7A3E', fondo: '#E6F5EA' }, oscuro: { texto: '#7FD99A', fondo: '#14301E' } },
  naranja: { nombre: 'Naranja', claro: { texto: '#A04A00', fondo: '#FDF0E1' }, oscuro: { texto: '#FFB878', fondo: '#3A2A12' } },
  violeta: { nombre: 'Violeta', claro: { texto: '#6B3FB0', fondo: '#F0EAFB' }, oscuro: { texto: '#C6A8FF', fondo: '#2A2040' } },
  gris: { nombre: 'Gris', claro: { texto: '#4B5A68', fondo: '#EEF2F7' }, oscuro: { texto: '#B7C2CC', fondo: '#1A2436' } },
};

/** https sin usuario ni clave en la dirección (https://banco.com@otro.com engaña sobre el destino). */
export const esHttps = (u: unknown): u is string =>
  typeof u === 'string' && /^https:\/\/[^\s<>"\\]+$/i.test(u) && u.length <= 2048 && !u.slice('https://'.length).split(/[/?#]/)[0].includes('@');
/**
 * Las fotos de un aviso se suben al almacenamiento de la propia app: con la dirección de la base conocida,
 * una foto de cualquier otro sitio no se acepta (ni al guardar ni al mostrar). Sin ella (pruebas, demo) basta https.
 */
const BASE_PROPIA = (typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_SUPABASE_URL : undefined)?.replace(/\/+$/, '');
const esFotoPropia = (u: unknown): u is string => esHttps(u) && (!BASE_PROPIA || u.startsWith(`${BASE_PROPIA}/storage/v1/`));
const esColor = (c: unknown): c is ColorAviso => typeof c === 'string' && (COLORES_AVISO as readonly string[]).includes(c);
const esAlinear = (a: unknown): a is Alineacion => a === 'izquierda' || a === 'centro';
const txt = (x: unknown) => (typeof x === 'string' ? x.slice(0, MAX_TEXTO_BLOQUE) : '');

/**
 * Lee lo que vino de la base (puede ser null, de una versión vieja o estar roto) y devuelve
 * un contenido seguro, o null si no hay nada que mostrar con formato.
 */
export function leerContenido(crudo: unknown): ContenidoAviso | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const lista = (crudo as { bloques?: unknown }).bloques;
  if (!Array.isArray(lista)) return null;
  const bloques: BloqueAviso[] = [];
  for (const b of lista.slice(0, MAX_BLOQUES)) {
    if (!b || typeof b !== 'object') continue;
    const x = b as Record<string, unknown>;
    const color = esColor(x.color) ? x.color : undefined;
    const alinear = esAlinear(x.alinear) ? x.alinear : undefined;
    switch (x.t) {
      case 'titulo':
      case 'subtitulo':
        bloques.push({ t: x.t, texto: txt(x.texto), color, alinear });
        break;
      case 'texto':
        bloques.push({ t: 'texto', texto: txt(x.texto), negrita: x.negrita === true, cursiva: x.cursiva === true, color, alinear });
        break;
      case 'lista':
        bloques.push({ t: 'lista', texto: txt(x.texto), numerada: x.numerada === true });
        break;
      case 'imagen':
        if (esFotoPropia(x.url)) bloques.push({ t: 'imagen', url: x.url, pie: txt(x.pie).slice(0, 200) || undefined });
        break;
      case 'destacado':
        bloques.push({ t: 'destacado', texto: txt(x.texto), color: color ?? 'celeste' });
        break;
      case 'boton':
        if (esHttps(x.url)) bloques.push({ t: 'boton', texto: txt(x.texto).slice(0, 60), url: x.url });
        break;
      case 'separador':
        bloques.push({ t: 'separador' });
        break;
    }
  }
  return bloques.length ? { v: 1, bloques } : null;
}

/** Un tramo de un texto con **negrita** (los asteriscos no se ven). */
export type Tramo = { texto: string; negrita: boolean };

export function partirNegritas(texto: string): Tramo[] {
  const partes = texto.split('**');
  // Un ** sin pareja (el último) no deja nada en negrita: se muestra tal cual.
  if (partes.length % 2 === 0) {
    const ultima = partes.pop() as string;
    partes[partes.length - 1] += `**${ultima}`;
  }
  const tramos: Tramo[] = [];
  partes.forEach((parte, i) => {
    if (parte) tramos.push({ texto: parte, negrita: i % 2 === 1 });
  });
  return tramos;
}

export const sinMarcas = (texto: string) => texto.replace(/\*\*/g, '');

export function itemsDeLista(texto: string): string[] {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** El mismo contenido como texto simple: para `cuerpo`, la lista y la notificación. */
export const aTextoPlano = (c: ContenidoAviso): string => textoPlanoCompleto(c).slice(0, LIMITE_AVISO);

function textoPlanoCompleto(c: ContenidoAviso): string {
  const partes: string[] = [];
  for (const b of c.bloques) {
    if (b.t === 'titulo' || b.t === 'subtitulo' || b.t === 'texto' || b.t === 'destacado') {
      const t = sinMarcas(b.texto).trim();
      if (t) partes.push(t);
    } else if (b.t === 'lista') {
      const items = itemsDeLista(sinMarcas(b.texto));
      if (items.length) partes.push(items.map((it, i) => (b.numerada ? `${i + 1}. ${it}` : `- ${it}`)).join('\n'));
    } else if (b.t === 'boton') {
      partes.push(`${b.texto.trim() ? `${b.texto.trim()}: ` : ''}${b.url}`);
    }
  }
  return partes.join('\n\n');
}

export const portadaDe = (c: ContenidoAviso | null): string | null => c?.bloques.find((b): b is Extract<BloqueAviso, { t: 'imagen' }> => b.t === 'imagen')?.url ?? null;

/** Revisa antes de guardar. Devuelve el mensaje para la persona, o null si está bien. */
export function validarContenido(c: ContenidoAviso): string | null {
  if (!c.bloques.length) return 'Escribí algo en el aviso.';
  if (c.bloques.length > MAX_BLOQUES) return `El aviso puede tener hasta ${MAX_BLOQUES} partes.`;
  if (c.bloques.filter((b) => b.t === 'imagen').length > MAX_IMAGENES) return `Podés poner hasta ${MAX_IMAGENES} fotos por aviso.`;
  for (const b of c.bloques) {
    if (b.t === 'imagen' && !esFotoPropia(b.url)) return 'Una de las fotos no se subió desde la app. Sacala y volvé a subirla.';
    if (b.t === 'boton') {
      if (!b.texto.trim()) return 'Al botón de enlace le falta el texto.';
      if (!esHttps(b.url.trim())) return 'El enlace del botón tiene que empezar con https:// (y no puede pasar de 2000 letras ni llevar usuario o clave).';
    }
    if ((b.t === 'titulo' || b.t === 'subtitulo' || b.t === 'destacado') && !b.texto.trim()) return 'Hay un título o recuadro vacío: escribile algo o sacalo.';
    if (b.t === 'texto' && !b.texto.trim()) return 'Hay un texto vacío: escribilo o sacalo.';
    if (b.t === 'lista' && !itemsDeLista(b.texto).length) return 'Hay una lista vacía: escribí un punto por línea o sacala.';
  }
  // Un aviso viejo partido en varias partes suma algún salto de línea de más: se da un pequeño margen.
  if (textoPlanoCompleto(c).length > LIMITE_AVISO + 20) return `El texto del aviso es demasiado largo: el máximo es ${LIMITE_AVISO} letras en total. Acortalo o dividilo en dos avisos.`;
  // La base guarda hasta 60.000 caracteres de contenido: se deja margen.
  if (new TextEncoder().encode(JSON.stringify(c)).length > 50000) return 'El aviso es demasiado largo o tiene demasiadas partes. Acortalo o dividilo en dos avisos.';
  // Un aviso puede ser solo un afiche (con su título): no hace falta texto si hay foto.
  if (!textoPlanoCompleto(c).trim() && !c.bloques.some((b) => b.t === 'imagen')) return 'Escribí algo de texto en el aviso.';
  return null;
}

/** Parte un texto largo en trozos que entren en una parte, cortando en un salto de línea o un espacio. */
export function partirLargo(t: string, max = MAX_TEXTO_BLOQUE): string[] {
  const trozos: string[] = [];
  let resto = t;
  while (resto.length > max) {
    let corte = Math.max(resto.lastIndexOf('\n', max), resto.lastIndexOf(' ', max));
    if (corte < max / 2) corte = max;
    trozos.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) trozos.push(resto);
  return trozos;
}

/** Un contenido de partida para un aviso viejo (solo texto), para poder editarlo con el editor nuevo. */
export function desdeTextoPlano(cuerpo: string, imagenUrl?: string | null): ContenidoAviso {
  const bloques: BloqueAviso[] = [];
  if (imagenUrl && esHttps(imagenUrl)) bloques.push({ t: 'imagen', url: imagenUrl });
  // Con muchos párrafos se juntan (sin perder nada) para no pasar el máximo de partes.
  const parrafos = cuerpo.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const juntar = parrafos.length > MAX_BLOQUES - 5;
  let acumulado = '';
  for (const p of parrafos) {
    if (juntar && acumulado && acumulado.length + p.length + 2 <= MAX_TEXTO_BLOQUE) acumulado += `\n\n${p}`;
    else {
      if (acumulado) for (const t of partirLargo(acumulado)) bloques.push({ t: 'texto', texto: t });
      acumulado = p;
    }
    if (!juntar) {
      for (const t of partirLargo(acumulado)) bloques.push({ t: 'texto', texto: t });
      acumulado = '';
    }
  }
  if (acumulado) for (const t of partirLargo(acumulado)) bloques.push({ t: 'texto', texto: t });
  return { v: 1, bloques };
}

/** Mueve una parte una posición arriba (-1) o abajo (+1). Devuelve una lista nueva. */
export function moverBloque<T>(lista: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return lista;
  const copia = lista.slice();
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

/**
 * Pone o saca la **negrita** de lo elegido en un texto. Si lo elegido ya está entre ** **
 * (o los incluye), se los saca; si no, se los pone. Con nada elegido no cambia nada.
 */
export function alternarNegrita(texto: string, desde: number, hasta: number): { texto: string; desde: number; hasta: number } {
  const a = Math.min(texto.length, Math.max(0, Math.min(desde, hasta)));
  const b = Math.min(texto.length, Math.max(0, Math.max(desde, hasta)));
  if (a === b) return { texto, desde: a, hasta: b };
  // Si ya había negritas adentro, se sacan antes de envolver (no se invierten).
  const elegido = texto.slice(a, b);
  const limpio = elegido.replace(/\*\*/g, '');
  if (elegido.length >= 4 && elegido.startsWith('**') && elegido.endsWith('**') && !elegido.slice(2, -2).includes('**')) {
    return { texto: texto.slice(0, a) + elegido.slice(2, -2) + texto.slice(b), desde: a, hasta: b - 4 };
  }
  if (!elegido.includes('**') && texto.slice(a - 2, a) === '**' && texto.slice(b, b + 2) === '**') {
    return { texto: texto.slice(0, a - 2) + elegido + texto.slice(b + 2), desde: a - 2, hasta: b - 2 };
  }
  return { texto: `${texto.slice(0, a)}**${limpio}**${texto.slice(b)}`, desde: a, hasta: a + limpio.length + 4 };
}

/** Lado más largo de una foto de aviso: alcanza de sobra para un celular y pesa una fracción. */
export const LADO_MAX_FOTO = 1600;
/** Foto que se acepta del teléfono antes de achicarla (las de cámara pesan 3 a 12 MB). */
export const MAX_FOTO_ORIGINAL = 40 * 1024 * 1024;

/** Tamaño al que hay que achicar una foto (null si ya entra). Conserva la proporción. */
export function tamanoAchicado(ancho: number, alto: number, max = LADO_MAX_FOTO): { width: number; height: number } | null {
  if (!(ancho > 0) || !(alto > 0) || Math.max(ancho, alto) <= max) return null;
  const f = max / Math.max(ancho, alto);
  return { width: Math.max(1, Math.round(ancho * f)), height: Math.max(1, Math.round(alto * f)) };
}
