/**
 * Historial del chat con Curie: se guarda solo en este celular, separado por cuenta
 * (nunca en el servidor). Se borra a mano, al cerrar sesión y al eliminar la cuenta.
 * Cada conversación va en su propia clave: `ceq.curie.historial.<cuenta>.<conversación>`.
 * La clave sin conversación es la de antes, cuando había una sola: se convierte la primera vez que se lee.
 * La parte pura (validar, recortar, fechas y títulos) se puede probar sin React ni AsyncStorage.
 */
import { respuestaBasica } from './curie.ts';

export const PREFIJO_HISTORIAL = 'ceq.curie.historial.';
export const MAX_MENSAJES_GUARDADOS = 40;
const MAX_TEXTO = 6000;
const MAX_FUENTES = 7;

export type FuenteGuardada = { n: number; titulo: string; url: string | null; texto: string };
export type MensajeGuardado =
  | { id: number; de: 'yo'; texto: string; en?: number }
  | { id: number; de: 'bot'; texto: string; aviso?: boolean; fuentes?: FuenteGuardada[]; automatica?: boolean; conDatos?: boolean; soloTextos?: boolean; reportada?: boolean; en?: number; ir?: { ruta: string; nombre: string; funcion?: 'finales_fechas' | 'homologaciones' | 'calendario' | 'tramites' } };

const FUNCIONES = new Set(['finales_fechas', 'homologaciones', 'calendario', 'tramites']);
const esTexto = (x: unknown): x is string => typeof x === 'string';

function fuenteValida(x: unknown): FuenteGuardada | null {
  if (!x || typeof x !== 'object') return null;
  const f = x as Record<string, unknown>;
  if (!esTexto(f.titulo) || !esTexto(f.texto) || typeof f.n !== 'number') return null;
  const url = esTexto(f.url) && /^https:\/\//.test(f.url) ? f.url : null;
  return { n: f.n, titulo: f.titulo.slice(0, 300), texto: f.texto.slice(0, MAX_TEXTO), url };
}

/** La conversación única de antes, como se guardaba. */
export function leerHistorial(crudo: string | null): MensajeGuardado[] {
  if (!crudo) return [];
  try {
    const datos: unknown = JSON.parse(crudo);
    return Array.isArray(datos) ? mensajesValidos(datos) : [];
  } catch { return []; }
}

/** Lo roto o raro se ignora, sin romper el chat. */
function mensajesValidos(datos: unknown[]): MensajeGuardado[] {
  const salida: MensajeGuardado[] = [];
  for (const x of datos) {
    if (!x || typeof x !== 'object') continue;
    const m = x as Record<string, unknown>;
    if (typeof m.id !== 'number' || !esTexto(m.texto) || !m.texto) continue;
    const texto = m.texto.slice(0, MAX_TEXTO);
    const en = typeof m.en === 'number' && Number.isFinite(m.en) ? m.en : undefined;
    if (m.de === 'yo') { salida.push({ id: m.id, de: 'yo', texto, ...(en != null ? { en } : {}) }); continue; }
    if (m.de !== 'bot') continue;
    const bot: MensajeGuardado = { id: m.id, de: 'bot', texto };
    if (m.aviso === true) bot.aviso = true;
    if (m.automatica === true) bot.automatica = true;
    if (m.conDatos === true) bot.conDatos = true;
    if (m.soloTextos === true) bot.soloTextos = true;
    if (m.reportada === true) bot.reportada = true;
    if (en != null) bot.en = en;
    if (Array.isArray(m.fuentes)) {
      const fs = m.fuentes.slice(0, MAX_FUENTES).map(fuenteValida).filter((f): f is FuenteGuardada => f != null);
      if (fs.length) bot.fuentes = fs;
    }
    const ir = m.ir as Record<string, unknown> | undefined;
    if (ir && esTexto(ir.ruta) && /^\/(?!\/)/.test(ir.ruta) && esTexto(ir.nombre)) {
      bot.ir = { ruta: ir.ruta, nombre: ir.nombre.slice(0, 80), ...(esTexto(ir.funcion) && FUNCIONES.has(ir.funcion) ? { funcion: ir.funcion as 'tramites' } : {}) };
    }
    salida.push(bot);
  }
  return salida.slice(-MAX_MENSAJES_GUARDADOS);
}

/** Lo que se guarda: solo los últimos mensajes. */
export function textoHistorial(mensajes: MensajeGuardado[]): string {
  return JSON.stringify(mensajes.slice(-MAX_MENSAJES_GUARDADOS));
}

export const claveHistorial = (uid: string) => `${PREFIJO_HISTORIAL}${uid}`;

export const prefijoCharlas = (uid: string) => `${PREFIJO_HISTORIAL}${uid}.`;
export const claveCharla = (uid: string, id: string) => `${prefijoCharlas(uid)}${id}`;

/** Una conversación guardada. `ultimo` es la hora del último mensaje: por ahí se ordena la lista. */
export type CharlaGuardada = { id: string; titulo: string; inicio: number; ultimo: number; mensajes: MensajeGuardado[] };

export const MAX_CHARLAS = 30;
/** Tope de todas juntas, en letras. El almacén de Android tiene unos 6 MB para toda la app: el chat no puede llenarlo. */
export const MAX_LETRAS_CHARLAS = 1_500_000;
const MAX_TITULO = 90;

/** El identificador ordena por inicio y no se repite aunque dos conversaciones empiecen en el mismo instante. */
export const nuevoIdCharla = (ahora: number, azar: number = Math.random()) => `${ahora}-${Math.floor(azar * 0xffffff).toString(36)}`;
/** El de la conversación única de antes. Es fijo: si la conversión se corta a la mitad y se repite, no queda duplicada. */
export const ID_CHARLA_ANTERIOR = 'anterior';

/**
 * Cómo se llama una conversación en la lista: la primera pregunta. Un "hola" o un "gracias" solo le da nombre si no hay otra cosa.
 * `previo` es el título que ya tenía: se conserva aunque esa pregunta ya no esté entre los últimos mensajes.
 */
export function tituloCharla(mensajes: MensajeGuardado[], previo?: string): string {
  const esCharla = (t: string) => respuestaBasica(t) != null;
  if (previo && !esCharla(previo)) return previo;
  const preguntas = mensajes.filter((m) => m.de === 'yo').map((m) => m.texto.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const t = preguntas.find((p) => !esCharla(p)) ?? (previo || preguntas[0]);
  if (!t) return 'Conversación';
  const letras = Array.from(t);
  const corto = letras.length > MAX_TITULO ? `${letras.slice(0, MAX_TITULO - 1).join('').trimEnd()}…` : t;
  return corto.replace(/^([¿¡\s]*)(\p{Ll})/u, (_, signos: string, l: string) => signos + l.toUpperCase());
}

export function textoCharla(c: CharlaGuardada): string {
  return JSON.stringify({ ...c, mensajes: c.mensajes.slice(-MAX_MENSAJES_GUARDADOS) });
}

const esHora = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;

/** Lo leído del celular. null si está roto o no tiene ninguna pregunta: esa conversación no se muestra. */
export function leerCharla(id: string, crudo: string | null): CharlaGuardada | null {
  if (!crudo) return null;
  let d: Record<string, unknown>;
  try { d = JSON.parse(crudo); } catch { return null; }
  if (!d || typeof d !== 'object' || !Array.isArray(d.mensajes)) return null;
  const mensajes = mensajesValidos(d.mensajes);
  if (!mensajes.length) return null;
  const horas = mensajes.map((m) => m.en).filter(esHora);
  const inicio = esHora(d.inicio) ? d.inicio : horas[0] ?? 0;
  const ultimo = esHora(d.ultimo) ? d.ultimo : horas[horas.length - 1] ?? inicio;
  return { id, titulo: tituloCharla(mensajes, esTexto(d.titulo) ? d.titulo.slice(0, MAX_TITULO) : undefined), inicio, ultimo, mensajes };
}

/** La conversación única que se guardaba antes, como una más del historial. Los mensajes viejos pueden no tener hora. */
export function charlaDeAntes(crudo: string | null, ahora: number): CharlaGuardada | null {
  const mensajes = leerHistorial(crudo);
  if (!mensajes.length) return null;
  const horas = mensajes.map((m) => m.en).filter(esHora);
  return { id: ID_CHARLA_ANTERIOR, titulo: tituloCharla(mensajes), inicio: horas[0] ?? ahora, ultimo: horas[horas.length - 1] ?? ahora, mensajes };
}

/** De la más reciente a la más vieja. */
export const ordenarCharlas = <T extends { ultimo: number }>(charlas: T[]): T[] => [...charlas].sort((a, b) => b.ultimo - a.ultimo);

/** Las que sobran: pasadas las 30, o cuando entre todas ocupan demasiado. Salen las más viejas; la más reciente queda siempre. */
export function charlasDeMas(charlas: { id: string; ultimo: number; letras: number }[]): string[] {
  let total = 0;
  return ordenarCharlas(charlas).filter((c, i) => { total += c.letras; return i > 0 && (i >= MAX_CHARLAS || total > MAX_LETRAS_CHARLAS); }).map((c) => c.id);
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "Hoy", "Ayer", "Miércoles 23 de diciembre" o, si es de otro año, "Miércoles 23 de diciembre de 2026". */
export function diaCharla(en: number, ahora: number): string {
  const f = new Date(en);
  const hoy = new Date(ahora);
  if (mismoDia(f, hoy)) return 'Hoy';
  if (mismoDia(f, new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1))) return 'Ayer';
  return `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}${f.getFullYear() === hoy.getFullYear() ? '' : ` de ${f.getFullYear()}`}`;
}

/** Lo que va debajo del título en la lista. La hora solo ayuda en las de hoy y ayer. */
export function cuandoCharla(en: number, ahora: number): string {
  if (en <= 0) return 'Sin fecha';
  const dia = diaCharla(en, ahora);
  if (dia !== 'Hoy' && dia !== 'Ayer') return dia;
  const f = new Date(en);
  return `${dia}, ${f.getHours()}:${String(f.getMinutes()).padStart(2, '0')}`;
}

/**
 * Las fechas que se ven dentro de una conversación, por el mensaje que las lleva arriba. "Hoy tenés 2 clases" solo valía el día
 * en que se dijo: con la fecha a la vista se entiende. Si todo es de hoy, no se muestra ninguna.
 */
export function fechasDeCharla(mensajes: { id: number; en?: number }[], ahora: number = Date.now()): Map<number, string> {
  const fechas = new Map<number, string>();
  const hoy = new Date(ahora);
  if (mensajes.every((m) => m.en == null || mismoDia(new Date(m.en), hoy))) return fechas;
  let previo: Date | null = null;
  for (const m of mensajes) {
    if (m.en == null) continue;
    const f = new Date(m.en);
    if (!previo || !mismoDia(previo, f)) fechas.set(m.id, diaCharla(m.en, ahora));
    previo = f;
  }
  return fechas;
}

/**
 * Cada borrado general (cerrar sesión, eliminar la cuenta) sube este número de forma síncrona.
 * Una pantalla que cargó con un número viejo ya no puede volver a escribir su conversación.
 */
let generacionAlmacen = 0;
export const generacionHistorial = () => generacionAlmacen;
export const subirGeneracionHistorial = () => { generacionAlmacen++; };
export const puedeGuardarHistorial = (generacion: number | undefined) => generacion === undefined || generacion === generacionAlmacen;
