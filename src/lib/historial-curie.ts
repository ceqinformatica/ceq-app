/**
 * Historial del chat con Curie: se guarda solo en este celular, separado por cuenta
 * (nunca en el servidor). Se borra a mano, al cerrar sesión y al eliminar la cuenta.
 * La parte pura (validar y recortar) se puede probar sin React ni AsyncStorage.
 */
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

/** Lo leído del celular: lo roto o raro se ignora, sin romper el chat. */
export function leerHistorial(crudo: string | null): MensajeGuardado[] {
  if (!crudo) return [];
  let datos: unknown;
  try { datos = JSON.parse(crudo); } catch { return []; }
  if (!Array.isArray(datos)) return [];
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

const mismoDia = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * "Hoy tenés 2 clases" o "tu examen es mañana" solo valen el día en que se dijeron:
 * las respuestas de agenda de otro día (o sin fecha) se descartan, junto con la pregunta que las originó.
 */
export function sinRespuestasVencidas(mensajes: MensajeGuardado[], ahora: number): MensajeGuardado[] {
  const fuera = new Set<number>();
  mensajes.forEach((m, i) => {
    if (m.de !== 'bot' || m.ir?.ruta !== '/agenda') return;
    if (m.en != null && mismoDia(m.en, ahora)) return;
    fuera.add(i);
    if (i > 0 && mensajes[i - 1].de === 'yo') fuera.add(i - 1);
  });
  return mensajes.filter((_, i) => !fuera.has(i));
}

/**
 * Cada borrado general (cerrar sesión, eliminar la cuenta) sube este número de forma síncrona.
 * Una pantalla que cargó con un número viejo ya no puede volver a escribir su conversación.
 */
let generacionAlmacen = 0;
export const generacionHistorial = () => generacionAlmacen;
export const subirGeneracionHistorial = () => { generacionAlmacen++; };
export const puedeGuardarHistorial = (generacion: number | undefined) => generacion === undefined || generacion === generacionAlmacen;
