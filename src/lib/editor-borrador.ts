/**
 * Borrador del editor web: lo que se está armando antes de publicar. Todo lo
 * que decide qué se guarda está acá (sin React ni Supabase) para probarlo.
 */
import { TEXTOS, validarRed, validarTextoApp, valorGuardable, type AjustesApp, type IdTexto } from './ajustes-app.ts';
import type { FilaBorrador } from './editor-previa.ts';
import { PASOS_RECORRIDO, pasosVisibles, VERSION_RECORRIDO } from './recorrido.ts';
import { aEditable, aPasoRecorrido, normalizarPaso, valorRecorridoGuardable, validarPasoEditable, type PasoEditable } from './recorrido-editable.ts';

export type Borrador = {
  ajustes: AjustesApp;
  pasos: PasoEditable[];
  /** Versión del recorrido que está publicada. */
  versionPublicada: number;
  /** Al publicar, que todos vean de nuevo el recorrido. */
  verDeNuevo: boolean;
};

const defectoTexto = new Map<string, string>(TEXTOS.map((t) => [t.id, t.defecto]));

/** Los ajustes sin lo que todavía no sirve (textos vacíos o iguales al original, redes a medio escribir). */
export function ajustesLimpios(a: AjustesApp): AjustesApp {
  const textos: Partial<Record<IdTexto, string>> = {};
  for (const [id, v] of Object.entries(a.textos)) {
    if (typeof v !== 'string') continue;
    const r = validarTextoApp(id as IdTexto, v);
    if ('texto' in r && r.texto !== defectoTexto.get(id)) textos[id as IdTexto] = r.texto;
  }
  const redes = a.redes.map((r) => validarRed(r)).flatMap((r) => ('red' in r ? [r.red] : []));
  return { apagadas: a.apagadas, textos, redes, orden: a.orden };
}

/** Cosas que impiden publicar (algo escrito a medias). */
export function erroresDelBorrador(b: Borrador): string[] {
  const errores: string[] = [];
  for (const t of TEXTOS) {
    const v = b.ajustes.textos[t.id];
    if (v === undefined || v === t.defecto) continue;
    const r = validarTextoApp(t.id, v);
    if ('error' in r) errores.push(`${t.donde}: ${r.error}`);
  }
  b.ajustes.redes.forEach((r, i) => {
    const v = validarRed(r);
    if ('error' in v) errores.push(`Red ${i + 1}: ${v.error}`);
  });
  b.pasos.forEach((p, i) => {
    const v = validarPasoEditable(p);
    if ('error' in v) errores.push(`Paso ${i + 1}: ${v.error}`);
  });
  if (!b.pasos.length) errores.push('El recorrido necesita al menos un paso.');
  else if (!pasosVisibles(b.pasos.map(aPasoRecorrido), !b.ajustes.apagadas.includes('asistente')).length) errores.push('Con Curie apagado, el recorrido quedaría sin ningún paso: agregá otro.');
  return errores;
}

export const PASOS_ORIGINALES: readonly PasoEditable[] = PASOS_RECORRIDO.map(aEditable);

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Pasos válidos y normalizados (los que están a medio escribir no se mandan a la vista previa ni se guardan). */
export function pasosValidos(pasos: readonly PasoEditable[]): PasoEditable[] {
  return pasos.flatMap((p) => {
    const r = validarPasoEditable(p);
    return 'paso' in r ? [normalizarPaso(r.paso)] : [];
  });
}

/** Qué se guardaría de cada parte; null = volver al original. */
export function valoresAGuardar(b: Borrador): { ajustes: AjustesApp | null; recorrido: { pasos: PasoEditable[]; version: number } | null } {
  const pasos = pasosValidos(b.pasos);
  const version = b.verDeNuevo ? b.versionPublicada + 1 : b.versionPublicada;
  // Solo se vuelve a "nada guardado" si no hay que recordar una versión mayor (si no, retrocedería y quien ya vio esa versión no la vería de nuevo).
  const esOriginal = igual(pasos, PASOS_ORIGINALES) && version <= VERSION_RECORRIDO;
  return { ajustes: valorGuardable(ajustesLimpios(b.ajustes)), recorrido: esOriginal ? null : valorRecorridoGuardable(pasos, version) };
}

/** Partes que cambiaron respecto de lo publicado, con su nombre para mostrar. */
export function partesCambiadas(actual: Borrador, publicado: Borrador): string[] {
  const a = ajustesLimpios(actual.ajustes);
  const p = ajustesLimpios(publicado.ajustes);
  const partes: string[] = [];
  if (!igual(a.textos, p.textos)) partes.push('Textos y títulos');
  if (!igual(a.apagadas, p.apagadas) || !igual(a.orden, p.orden)) partes.push('Qué se muestra');
  if (!igual(a.redes, p.redes)) partes.push('Redes');
  if (!igual(pasosValidos(actual.pasos), pasosValidos(publicado.pasos)) || actual.verDeNuevo) partes.push('Recorrido');
  return partes;
}

/** Lo que se le manda a la vista previa para que se vea el borrador. */
export function filasDeBorrador(b: Borrador): FilaBorrador[] {
  const v = valoresAGuardar(b);
  const filas: FilaBorrador[] = [];
  if (v.ajustes) filas.push({ clave: 'ajustes', valor: v.ajustes });
  if (v.recorrido) filas.push({ clave: 'recorrido_pasos', valor: v.recorrido });
  return filas;
}
