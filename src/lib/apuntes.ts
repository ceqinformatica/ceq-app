/**
 * Apuntes y enlaces de una materia: revisar lo escrito antes de guardarlo. Son privados y no se mandan a Curie.
 * La base repite estas reglas (migración 20261231040000). Sin React Native, para node --test.
 */
import { esHttps } from './aviso-formato.ts';
import type { ApunteDb, TipoApunte } from './tipos-db.ts';

export const MAX_TITULO_APUNTE = 120;
export const MAX_NOTA = 1000;
export const MAX_ENLACE = 2000;

/** Lo que se guarda: un enlace no lleva texto y una nota no lleva enlace. */
export type DatosApunte = { tipo: TipoApunte; titulo: string; url: string | null; texto: string | null };

/** "https://www.drive.google.com/x" → "drive.google.com": adónde lleva, para mostrarlo. */
export function sitioDe(url: string): string {
  const host = /^https:\/\/([^/?#]+)/i.exec(url)?.[1] ?? '';
  return host.toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
}

/** Acepta la dirección con o sin "https://" adelante. Cualquier otra cosa (http, intent, javascript) no entra. */
export function leerEnlace(escrito: string): { url: string } | { error: string } {
  const t = escrito.trim();
  if (!t) return { error: 'Pegá el enlace.' };
  if (/^http:\/\//i.test(t)) return { error: 'Ese enlace no es seguro. Solo se pueden guardar los que empiezan con https://' };
  // "drive.google.com/x" sin nada adelante es una dirección; "mailto:x" o "intent://x" son otra cosa.
  const conProtocolo = /^https:\/\//i.test(t) ? `https://${t.slice(8)}` : /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t) ? null : `https://${t}`;
  const problema = { error: 'Ese enlace no es válido. Copialo completo desde el navegador o desde Drive.' };
  if (!conProtocolo || !esHttps(conProtocolo)) return problema;
  if (conProtocolo.length > MAX_ENLACE) return { error: 'Ese enlace es demasiado largo.' };
  const host = conProtocolo.slice(8).split(/[/?#]/)[0];
  if (!/^[^.:]+(\.[^.:]+)+(:\d{1,5})?$/.test(host)) return problema;
  return { url: conProtocolo };
}

/** Revisa el formulario. Sin nombre, un enlace queda con el del sitio ("drive.google.com"). */
export function armarApunte(f: { tipo: TipoApunte; titulo: string; enlace: string; nota: string }): { datos: DatosApunte } | { error: string; campo: 'titulo' | 'contenido' } {
  const titulo = f.titulo.trim().replace(/\s+/g, ' ').slice(0, MAX_TITULO_APUNTE);
  if (f.tipo === 'enlace') {
    const r = leerEnlace(f.enlace);
    if ('error' in r) return { error: r.error, campo: 'contenido' };
    return { datos: { tipo: 'enlace', titulo: titulo || sitioDe(r.url).slice(0, MAX_TITULO_APUNTE), url: r.url, texto: null } };
  }
  const texto = f.nota.trim();
  if (!titulo) return { error: 'Ponele un título.', campo: 'titulo' };
  if (!texto) return { error: 'Escribí el apunte.', campo: 'contenido' };
  if (texto.length > MAX_NOTA) return { error: `El apunte puede tener hasta ${MAX_NOTA} letras.`, campo: 'contenido' };
  return { datos: { tipo: 'nota', titulo, url: null, texto } };
}

/** Los de una materia: primero los enlaces y después las notas, cada grupo en el orden en que se cargaron. */
export const apuntesDe = (apuntes: readonly ApunteDb[], materiaId: string): ApunteDb[] =>
  apuntes.filter((a) => a.materia_id === materiaId)
    .sort((a, b) => Number(a.tipo === 'nota') - Number(b.tipo === 'nota') || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));

/** La base todavía no tiene la tabla (falta aplicar la migración): la sección no se muestra. */
export const faltaLaTabla = (e: { code?: string; message?: string } | null | undefined): boolean =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|relation .* does not exist/i.test(e.message ?? ''));

/** Lo más angosta que puede quedar una tarjeta sin que se corte el nombre, y cuánto asoma la que sigue. */
const TARJETA_MINIMA = 100;
const ASOMA = 0.55;

/**
 * El ancho de cada tarjeta cuando no entran todas en la fila y hay que deslizarla; null si entran.
 * `util` es el ancho del contenido y `margen` lo que falta hasta el borde de la pantalla: la fila llega
 * hasta ahí, con la última tarjeta cortada por la mitad para que se note que hay más.
 */
export function anchoDeslizable(util: number, margen: number, separacion: number, cantidad: number): number | null {
  const entran = Math.max(3, Math.floor((util + separacion) / (TARJETA_MINIMA + separacion)));
  if (cantidad <= entran) return null;
  const vista = util + margen;
  const enteras = Math.max(2, Math.floor((vista - ASOMA * TARJETA_MINIMA) / (TARJETA_MINIMA + separacion)));
  return Math.floor((vista - enteras * separacion) / (enteras + ASOMA));
}
