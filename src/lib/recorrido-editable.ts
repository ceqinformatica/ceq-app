/**
 * Recorrido de bienvenida armado desde el editor web: pasos que se pueden
 * agregar, ordenar y quitar, con su texto, la pantalla que se abre y lo que
 * se encierra (una pestaña de abajo o los íconos de Curie y del perfil).
 * Se guarda en textos_app con la clave 'recorrido_pasos'. Sin React ni Supabase.
 *
 * Seguridad: todo se valida al leer (largos, íconos y valores permitidos);
 * lo roto se ignora y la app usa el recorrido original.
 */
import type { FormaHueco, Icono, PasoRecorrido } from './recorrido.ts';

export const MAX_PASOS = 20;
export const MAX_TITULO = 80;
export const MAX_TEXTO = 500;

export const ICONOS: readonly Icono[] = ['sparkles', 'home', 'school', 'calculator', 'calendar', 'people', 'person-circle', 'megaphone', 'card', 'chatbubbles', 'bulb', 'star', 'heart', 'notifications', 'information-circle', 'help-circle', 'book'];

/** Pantallas del menú de abajo, en orden. */
export const PANTALLAS = [
  { ruta: '/', nombre: 'Inicio' },
  { ruta: '/carrera', nombre: 'Mi carrera' },
  { ruta: '/firma', nombre: 'Firma' },
  { ruta: '/agenda', nombre: 'Agenda' },
  { ruta: '/ceq', nombre: 'Facultad' },
] as const;

export type Resalta = 'nada' | 'pestana' | 'curie' | 'perfil';

/** Un paso tal como se edita: la pantalla se elige aparte de lo que se encierra. */
export type PasoEditable = {
  id: string;
  titulo: string;
  texto: string;
  icono: Icono;
  /** Pantalla que se abre (0 = Inicio … 4 = Facultad); null = se queda donde está. */
  pantalla: number | null;
  resalta: Resalta;
  forma: FormaHueco;
};

export type RecorridoPropio = { pasos: PasoEditable[]; version: number };

const ID = /^[a-z0-9_-]{1,30}$/;
const LIMPIAR = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const limpio = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(LIMPIAR, '').trim();
  return t && t.length <= max ? t : null;
};

/** Lo que se encierra solo tiene sentido con ciertas formas: la pestaña va redondeada y los íconos en círculo o redondeados. */
export function formaValida(resalta: Resalta, forma: FormaHueco): FormaHueco {
  if (resalta === 'pestana') return 'redondeado';
  if (resalta === 'nada') return 'redondeado';
  return forma === 'redondeado' ? 'redondeado' : 'circulo';
}

/** Arregla combinaciones imposibles (encerrar una pestaña sin elegir pantalla, etc.). */
export function normalizarPaso(p: PasoEditable): PasoEditable {
  const pantalla = p.pantalla != null && Number.isInteger(p.pantalla) && p.pantalla >= 0 && p.pantalla < PANTALLAS.length ? p.pantalla : null;
  const resalta: Resalta = p.resalta === 'pestana' && pantalla == null ? 'nada' : p.resalta;
  // Los íconos de arriba están en las pestañas: sin pantalla elegida se abre Inicio.
  const pantallaFinal = (resalta === 'curie' || resalta === 'perfil') && pantalla == null ? 0 : pantalla;
  return { ...p, pantalla: pantallaFinal, resalta, forma: formaValida(resalta, p.forma) };
}

export function validarPasoEditable(p: Partial<PasoEditable>): { paso: PasoEditable } | { error: string } {
  const titulo = limpio(p.titulo, MAX_TITULO);
  const texto = limpio(p.texto, MAX_TEXTO);
  if (!titulo) return { error: `Escribí el título (hasta ${MAX_TITULO} letras).` };
  if (!texto) return { error: `Escribí el texto (hasta ${MAX_TEXTO} letras).` };
  if (typeof p.id !== 'string' || !ID.test(p.id)) return { error: 'El paso no tiene un nombre interno válido.' };
  const icono = ICONOS.find((i) => i === p.icono);
  if (!icono) return { error: 'Elegí un ícono de la lista.' };
  const resalta: Resalta = p.resalta === 'pestana' || p.resalta === 'curie' || p.resalta === 'perfil' ? p.resalta : 'nada';
  const forma: FormaHueco = p.forma === 'circulo' ? 'circulo' : 'redondeado';
  const pantalla = typeof p.pantalla === 'number' ? p.pantalla : null;
  return { paso: normalizarPaso({ id: p.id, titulo, texto, icono, pantalla, resalta, forma }) };
}

/** Lo que llegó de la base: si algo está roto se descarta ese paso; sin ningún paso válido, no hay recorrido propio. */
export function leerRecorridoPropio(valor: unknown): RecorridoPropio | null {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const v = valor as { pasos?: unknown; version?: unknown };
  if (!Array.isArray(v.pasos)) return null;
  const vistos = new Set<string>();
  const pasos: PasoEditable[] = [];
  for (const x of v.pasos.slice(0, MAX_PASOS)) {
    if (!x || typeof x !== 'object') continue;
    const r = validarPasoEditable(x as Partial<PasoEditable>);
    if ('paso' in r && !vistos.has(r.paso.id)) {
      vistos.add(r.paso.id);
      pasos.push(r.paso);
    }
  }
  if (!pasos.length) return null;
  const version = Number(v.version);
  return { pasos, version: Number.isInteger(version) && version >= 0 && version < 1e9 ? version : 0 };
}

/** El paso como lo usa la app (ruta, pestaña y hueco). */
export function aPasoRecorrido(p: PasoEditable): PasoRecorrido {
  const n = normalizarPaso(p);
  const base: PasoRecorrido = { id: n.id, titulo: n.titulo, texto: n.texto, icono: n.icono };
  if (n.pantalla != null) base.ruta = PANTALLAS[n.pantalla].ruta;
  if (n.resalta === 'pestana' && n.pantalla != null) base.pestana = n.pantalla;
  if (n.resalta === 'curie' || n.resalta === 'perfil') {
    base.objetivo = n.resalta;
    base.forma = n.forma;
  }
  return base;
}

/** El paso de la app como se edita. */
export function aEditable(p: PasoRecorrido): PasoEditable {
  const resalta: Resalta = p.pestana != null ? 'pestana' : p.objetivo ?? 'nada';
  const idx = p.pestana ?? (p.ruta ? PANTALLAS.findIndex((x) => x.ruta === p.ruta) : -1);
  return normalizarPaso({ id: p.id, titulo: p.titulo, texto: p.texto, icono: p.icono, pantalla: idx >= 0 ? idx : null, resalta, forma: p.forma ?? 'circulo' });
}

/** Nombre interno nuevo que no choca con los que ya hay. */
export function idNuevo(existentes: readonly string[]): string {
  const usados = new Set(existentes);
  for (let i = existentes.length + 1; i < existentes.length + 1000; i++) {
    const id = `paso${i}`;
    if (!usados.has(id)) return id;
  }
  return `paso${Date.now()}`;
}

export function pasoEnBlanco(existentes: readonly string[]): PasoEditable {
  return { id: idNuevo(existentes), titulo: 'Nuevo paso', texto: 'Contá acá qué se puede hacer en esta parte de la app.', icono: 'information-circle', pantalla: null, resalta: 'nada', forma: 'redondeado' };
}

export function moverPaso<T>(lista: readonly T[], i: number, delta: -1 | 1): T[] | null {
  const j = i + delta;
  if (i < 0 || j < 0 || i >= lista.length || j >= lista.length) return null;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

/** Lo que se guarda: nada propio = se borra la clave y vuelve el recorrido original. */
export function valorRecorridoGuardable(pasos: readonly PasoEditable[], version: number): RecorridoPropio | null {
  const lista = pasos.slice(0, MAX_PASOS).map(normalizarPaso);
  return lista.length ? { pasos: lista, version } : null;
}
