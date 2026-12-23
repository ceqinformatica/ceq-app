/**
 * Vista previa del editor web: la app de ejemplo (modo demo) se muestra dentro
 * de un marco y el editor le manda el borrador por postMessage. Acá están el
 * protocolo y la lógica pura (sin React ni Supabase) para poder probarlos.
 *
 * Seguridad: el borrador solo se acepta si el mensaje viene de la ventana que
 * contiene a la vista previa y del mismo origen, y solo cambia textos de
 * pantalla en la copia de ejemplo; nunca toca la base.
 */
import { FUNCIONES, TEXTOS, type AjustesApp } from './ajustes-app.ts';
import type { PasoEditable } from './recorrido-editable.ts';

export const ORIGEN_MENSAJE = 'ceq-editor';

export type FilaBorrador = { clave: string; valor: unknown };

/** Del editor a la vista previa. */
export type MensajeAPrevia =
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'borrador'; filas: FilaBorrador[] }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'ir'; ruta: string }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'tema'; oscuro: boolean }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'recorrido'; paso: number | null }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'editar'; activo: boolean };

/** De la vista previa al editor. */
export type MensajeDePrevia =
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'listo' }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'ruta'; ruta: string }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'paso'; paso: number | null }
  | { origen: typeof ORIGEN_MENSAJE; tipo: 'toque'; texto: string; ruta: string };

/** Rutas a las que el editor puede mandar la vista previa. */
const RUTAS_PERMITIDAS = new Set(['/', '/carrera', '/firma', '/agenda', '/ceq', '/perfil', '/avisos', '/tramites', '/asistente', '/calendario']);

export function rutaPermitida(ruta: unknown): ruta is string {
  return typeof ruta === 'string' && RUTAS_PERMITIDAS.has(ruta);
}

export function esMensajeAPrevia(x: unknown): x is MensajeAPrevia {
  if (!x || typeof x !== 'object') return false;
  const m = x as Record<string, unknown>;
  if (m.origen !== ORIGEN_MENSAJE) return false;
  switch (m.tipo) {
    case 'borrador':
      return Array.isArray(m.filas) && m.filas.length <= 20 && m.filas.every((f) => f && typeof f === 'object' && typeof (f as FilaBorrador).clave === 'string');
    case 'ir':
      return rutaPermitida(m.ruta);
    case 'tema':
    case 'editar':
      return typeof (m.tipo === 'tema' ? m.oscuro : m.activo) === 'boolean';
    case 'recorrido':
      return m.paso === null || (typeof m.paso === 'number' && Number.isInteger(m.paso) && m.paso >= 0 && m.paso < 100);
    default:
      return false;
  }
}

export function esMensajeDePrevia(x: unknown): x is MensajeDePrevia {
  if (!x || typeof x !== 'object') return false;
  const m = x as Record<string, unknown>;
  if (m.origen !== ORIGEN_MENSAJE) return false;
  switch (m.tipo) {
    case 'listo':
      return true;
    case 'ruta':
      return typeof m.ruta === 'string' && m.ruta.length < 200;
    case 'paso':
      return m.paso === null || (typeof m.paso === 'number' && Number.isInteger(m.paso));
    case 'toque':
      return typeof m.texto === 'string' && m.texto.length < 2000 && typeof m.ruta === 'string' && m.ruta.length < 200;
    default:
      return false;
  }
}

/** ¿Esta página es la vista previa del editor? Solo dentro de un marco y con ?editor=1. */
export function esVistaPrevia(search: string, dentroDeMarco: boolean): boolean {
  if (!dentroDeMarco) return false;
  try {
    return new URLSearchParams(search).get('editor') === '1';
  } catch {
    return false;
  }
}

/* ---------------- Qué se tocó en la vista previa ---------------- */

export type Elemento =
  | { tipo: 'texto'; id: string }
  | { tipo: 'paso'; indice: number }
  | { tipo: 'pestana'; id: string };

const norm = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Grupo de textos que corresponde a cada pantalla (para desempatar títulos iguales, como "Avisos del CEQ"). */
function grupoDeRuta(ruta: string): string | null {
  if (ruta === '/') return 'Inicio';
  if (ruta === '/ceq') return 'Pestaña CEQ';
  if (ruta === '/carrera' || ruta === '/agenda' || ruta === '/perfil') return 'Otras pantallas';
  return null;
}

/**
 * Qué parte editable es el texto que se tocó en la vista previa: un nombre de
 * pestaña, un título de la app o un paso del recorrido (si está a la vista).
 * `valores` son los textos actuales del borrador (con los originales donde no hay cambio).
 */
export function elementoDeTexto(
  texto: string,
  ruta: string,
  valores: Readonly<Record<string, string>>,
  pasos: readonly Pick<PasoEditable, 'titulo' | 'texto'>[],
  pasoVisible: number | null,
): Elemento | null {
  const t = norm(texto);
  if (!t) return null;
  // El cartel del recorrido: el título o el texto del paso que se está viendo.
  if (pasoVisible != null && pasos[pasoVisible]) {
    const p = pasos[pasoVisible];
    if (norm(p.titulo) === t || norm(p.texto) === t) return { tipo: 'paso', indice: pasoVisible };
  }
  const coinciden = TEXTOS.filter((d) => norm(valores[d.id] ?? d.defecto) === t);
  if (!coinciden.length) return null;
  const grupo = grupoDeRuta(ruta);
  const mejor = coinciden.find((d) => d.grupo === grupo) ?? coinciden[0];
  return mejor.id.startsWith('pestana.') ? { tipo: 'pestana', id: mejor.id } : { tipo: 'texto', id: mejor.id };
}

/** Valores actuales de cada texto editable según un borrador de ajustes. */
export function valoresDeTextos(a: Pick<AjustesApp, 'textos'>): Record<string, string> {
  const v: Record<string, string> = {};
  for (const d of TEXTOS) v[d.id] = a.textos[d.id] ?? d.defecto;
  return v;
}

/** Cantidad de cambios sin publicar, para el botón del editor. */
export function contarCambios(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

export const FUNCIONES_IDS = FUNCIONES.map((f) => f.id);

/* ---------------- Pasos del recorrido: lista del editor vs. lista que ve la app ---------------- */

/**
 * La app saltea el paso de Curie cuando el asistente está apagado: el número
 * de paso que ve la vista previa no es el de la lista del editor.
 */
export function indiceVisible(pasos: readonly { id: string }[], i: number, asistenteActivo: boolean): number | null {
  if (i < 0 || i >= pasos.length) return null;
  const visibles = pasos.filter((p) => p.id !== 'curie' || asistenteActivo);
  const k = visibles.indexOf(pasos[i]);
  return k >= 0 ? k : null;
}

/** El inverso: de un número de paso de la vista previa al de la lista del editor. */
export function indiceEditable(pasos: readonly { id: string }[], k: number, asistenteActivo: boolean): number | null {
  const visibles = pasos.filter((p) => p.id !== 'curie' || asistenteActivo);
  const paso = visibles[k];
  return paso ? pasos.indexOf(paso) : null;
}
