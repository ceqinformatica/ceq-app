/**
 * Personalización de la app desde el panel, sin tocar código: qué funciones
 * se muestran, los textos de los títulos principales y las redes del CEQ.
 * Se guarda en textos_app con la clave 'ajustes'. Sin dependencias de React ni de Supabase.
 *
 * Seguridad: solo se pueden apagar funciones de la lista de abajo (nunca las
 * reglas académicas) y cada texto tiene un largo máximo; lo roto se ignora y
 * se usa el valor original de la app.
 */
import { enlaceValido } from './contactos.ts';

/** Funciones que el CEQ puede mostrar u ocultar. Apagar una solo oculta el acceso: no borra datos. */
export const FUNCIONES = [
  { id: 'asistente', titulo: 'Asistente Curie', detalle: 'La fila "Preguntale a Curie" de la pestaña "Más", el acceso de la cabecera y el botón flotante de chat' },
  { id: 'finales_fechas', titulo: 'Fechas de finales', detalle: 'La fila con los horarios oficiales de finales' },
  { id: 'homologaciones', titulo: 'Materias homologables', detalle: 'La fila de homologación y convalidación de materias' },
  { id: 'tutorias', titulo: 'Tutorías', detalle: 'Los accesos de Inicio y de la pestaña "Más" para buscar y ofrecer clases particulares entre estudiantes' },
  { id: 'calendario', titulo: 'Calendario académico', detalle: 'La fila del calendario de la facultad en la pestaña "Más"' },
  { id: 'tramites', titulo: 'Guía de trámites', detalle: 'El acceso y la lista de trámites de la pestaña "Más"' },
  { id: 'sugerencias', titulo: 'Sugerencias al CEQ', detalle: 'El botón para mandar sugerencias' },
] as const;
/** Las filas de la pestaña "Más" que se pueden reordenar (trámites, sugerencias y tutorías tienen su lugar fijo arriba). */
export const ORDENABLES = ['asistente', 'finales_fechas', 'homologaciones', 'calendario'] as const;
export type IdFuncion = (typeof FUNCIONES)[number]['id'];

/** Textos que se pueden cambiar. `defecto` es lo que dice la app si el CEQ no escribió nada. */
export const TEXTOS = [
  { id: 'pestana.inicio', grupo: 'Pestañas de abajo', donde: 'Nombre de la primera pestaña', defecto: 'Inicio', max: 10 },
  { id: 'pestana.carrera', grupo: 'Pestañas de abajo', donde: 'Nombre de la segunda pestaña', defecto: 'Mi carrera', max: 10 },
  { id: 'pestana.firma', grupo: 'Pestañas de abajo', donde: 'Nombre de la tercera pestaña', defecto: 'Firma', max: 10 },
  { id: 'pestana.agenda', grupo: 'Pestañas de abajo', donde: 'Nombre de la cuarta pestaña', defecto: 'Agenda', max: 10 },
  { id: 'pestana.ceq', grupo: 'Pestañas de abajo', donde: 'Nombre de la quinta pestaña', defecto: 'Más', max: 10 },
  { id: 'ceq.titulo', grupo: 'Pestaña Más', donde: 'Título de la pantalla "Más" (la pestaña de abajo no cambia)', defecto: 'Más', max: 40 },
  { id: 'ceq.subtitulo', grupo: 'Pestaña Más', donde: 'Subtítulo bajo el título', defecto: 'CEQ, Representación Estudiantil y trámites', max: 60 },
  { id: 'ceq.servicios', grupo: 'Pestaña Más', donde: 'Título del bloque de accesos', defecto: 'Servicios', max: 30 },
  { id: 'ceq.avisos', grupo: 'Pestaña Más', donde: 'Título de los avisos', defecto: 'Avisos del CEQ', max: 30 },
  { id: 'ceq.tramites', grupo: 'Pestaña Más', donde: 'Título de la guía de trámites', defecto: 'Guía de trámites', max: 30 },
  { id: 'ceq.contacto', grupo: 'Pestaña Más', donde: 'Título del bloque de contacto', defecto: 'Contacto', max: 30 },
  { id: 'ceq.encuesta', grupo: 'Pestaña Más', donde: 'Título de la encuesta', defecto: 'Encuesta', max: 30 },
  { id: 'carrera.titulo', grupo: 'Otras pantallas', donde: 'Título de la pantalla Mi carrera (la pestaña de abajo no cambia)', defecto: 'Mi carrera', max: 30 },
  { id: 'agenda.titulo', grupo: 'Otras pantallas', donde: 'Título de la pantalla Agenda (la pestaña de abajo no cambia)', defecto: 'Agenda', max: 30 },
  { id: 'perfil.titulo', grupo: 'Otras pantallas', donde: 'Título del perfil', defecto: 'Mi perfil', max: 30 },
  { id: 'perfil.seguridad', grupo: 'Otras pantallas', donde: 'Título de seguridad en el perfil', defecto: 'Seguridad', max: 30 },
  { id: 'inicio.hoy', grupo: 'Inicio', donde: 'Título de las clases de hoy', defecto: 'Hoy', max: 30 },
  { id: 'inicio.fechas', grupo: 'Inicio', donde: 'Título de las próximas fechas', defecto: 'Próximas fechas', max: 30 },
  { id: 'inicio.firma', grupo: 'Inicio', donde: 'Título de las firmas en curso', defecto: 'Firma en curso', max: 30 },
  { id: 'inicio.facultad', grupo: 'Inicio', donde: 'Título de las novedades de la facultad', defecto: 'En la facultad', max: 30 },
  { id: 'inicio.avisos', grupo: 'Inicio', donde: 'Título de los avisos', defecto: 'Avisos del CEQ', max: 30 },
] as const;
export type IdTexto = (typeof TEXTOS)[number]['id'];

export type Red = { etiqueta: string; enlace: string };
export const MAX_REDES = 8;
/** orden: cómo se acomodan las filas de la pestaña "Más" (vacío = el original). */
export type AjustesApp = { apagadas: IdFuncion[]; textos: Partial<Record<IdTexto, string>>; redes: Red[]; orden: IdFuncion[] };

const VACIOS: AjustesApp = { apagadas: [], textos: {}, redes: [], orden: [] };
let guardados: AjustesApp = VACIOS;
let hayGuardados = false;

const idsFuncion = new Set<string>(FUNCIONES.map((f) => f.id));
const defectoTexto = new Map<string, (typeof TEXTOS)[number]>(TEXTOS.map((t) => [t.id, t]));

function limpiarRed(x: unknown): Red | null {
  if (!x || typeof x !== 'object') return null;
  const { etiqueta, enlace } = x as Partial<Red>;
  const e = typeof etiqueta === 'string' ? etiqueta.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim() : '';
  const u = typeof enlace === 'string' ? enlace.trim() : '';
  return e && e.length <= 40 && enlaceValido(u) ? { etiqueta: e, enlace: u } : null;
}

/** Lo que llegó de la base: lo roto se ignora. */
export function fijarAjustesApp(valor: unknown) {
  guardados = VACIOS;
  hayGuardados = false;
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return;
  const v = valor as { apagadas?: unknown; textos?: unknown; redes?: unknown; orden?: unknown };
  const apagadas = Array.isArray(v.apagadas) ? [...new Set(v.apagadas.filter((x): x is IdFuncion => typeof x === 'string' && idsFuncion.has(x)))] : [];
  const textos: Partial<Record<IdTexto, string>> = {};
  if (v.textos && typeof v.textos === 'object' && !Array.isArray(v.textos)) {
    for (const [id, t] of Object.entries(v.textos as Record<string, unknown>)) {
      const def = defectoTexto.get(id);
      if (def && typeof t === 'string') {
        const r = validarTextoApp(def.id, t);
        if ('texto' in r) textos[def.id] = r.texto;
      }
    }
  }
  const redes = Array.isArray(v.redes) ? v.redes.slice(0, MAX_REDES).map(limpiarRed).filter((r): r is Red => r != null) : [];
  const orden = Array.isArray(v.orden) ? [...new Set(v.orden.filter((x): x is IdFuncion => typeof x === 'string' && idsFuncion.has(x)))] : [];
  guardados = { apagadas, textos, redes, orden };
  hayGuardados = true;
}

export const ajustesApp = (): AjustesApp => guardados;
export const hayAjustesPropios = () => hayGuardados;

/** Las funciones en el orden elegido; las que no figuran van al final en su orden original. */
export function funcionesOrdenadas(orden: readonly IdFuncion[] = guardados.orden): IdFuncion[] {
  const todas = FUNCIONES.map((f) => f.id);
  return [...orden.filter((id) => todas.includes(id)), ...todas.filter((id) => !orden.includes(id))];
}

/** Mueve una fila de servicios arriba o abajo entre las ordenables; devuelve el orden nuevo o null si no se puede. */
export function moverFuncion(orden: readonly IdFuncion[], id: IdFuncion, delta: -1 | 1): IdFuncion[] | null {
  const completo = funcionesOrdenadas(orden);
  const fila = completo.filter((x) => (ORDENABLES as readonly string[]).includes(x));
  const i = fila.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= fila.length) return null;
  const a = completo.indexOf(fila[i]);
  const b = completo.indexOf(fila[j]);
  [completo[a], completo[b]] = [completo[b], completo[a]];
  return completo;
}

export const funcionActiva = (id: IdFuncion): boolean => !guardados.apagadas.includes(id);

/** El texto que cambió el CEQ, o el original de la app. */
export function textoApp(id: IdTexto): string {
  return guardados.textos[id] ?? defectoTexto.get(id)!.defecto;
}
export const hayTextoPropio = (id: IdTexto) => guardados.textos[id] != null;

export function validarTextoApp(id: IdTexto, valor: string): { texto: string } | { error: string } {
  const def = defectoTexto.get(id);
  const t = valor.replace(/[\r\n]+/g, ' ').replace(/[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim();
  if (!def) return { error: 'Ese texto no se puede cambiar.' };
  if (!t) return { error: 'Escribí el texto, o usá "Volver al original".' };
  if (t.length > def.max) return { error: `Es muy largo: hasta ${def.max} letras.` };
  return { texto: t };
}

export function validarRed(r: Partial<Red>): { red: Red } | { error: string } {
  const etiqueta = (r.etiqueta ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim();
  const enlace = (r.enlace ?? '').trim();
  if (!etiqueta) return { error: 'Escribí el nombre (por ejemplo, Instagram).' };
  if (etiqueta.length > 40) return { error: 'El nombre es muy largo: hasta 40 letras.' };
  if (!enlaceValido(enlace)) return { error: 'El enlace no es válido: copialo completo, empezando con https://' };
  return { red: { etiqueta, enlace } };
}

/** Lo que se guarda: sin nada propio se borra la clave y vuelve todo al original. */
export function valorGuardable(a: AjustesApp): AjustesApp | null {
  const textos = Object.fromEntries(Object.entries(a.textos).filter(([, v]) => v)) as Partial<Record<IdTexto, string>>;
  const orden = a.orden.length && a.orden.join() !== FUNCIONES.map((f) => f.id).join() ? a.orden : [];
  if (!a.apagadas.length && !Object.keys(textos).length && !a.redes.length && !orden.length) return null;
  return { apagadas: a.apagadas, textos, redes: a.redes, orden };
}
