/**
 * Textos de la app que el CEQ puede cambiar desde el panel: glosario y
 * recorrido de bienvenida. Sin dependencias de React ni de Supabase.
 * Si no hay nada guardado, se usan los de la app (glosario.ts, recorrido.ts).
 */
import { AVISO_CARNET_PAGO } from './carnet.ts';
import { fijarAjustesApp } from './ajustes-app.ts';
import { fijarContactos } from './contactos.ts';
import { GLOSARIO } from './glosario.ts';
import { PASOS_RECORRIDO, pasosVisibles, VERSION_RECORRIDO, type PasoRecorrido } from './recorrido.ts';
import { aPasoRecorrido, leerRecorridoPropio, type RecorridoPropio } from './recorrido-editable.ts';

export type TerminoGlosario = { termino: string; texto: string };
export type TextoPaso = { titulo: string; texto: string };

let glosarioGuardado: TerminoGlosario[] | null = null;
let pasosGuardados: Record<string, TextoPaso> = {};
let carnetGuardado: string | null = null;
let recorridoPropio: RecorridoPropio | null = null;

const cadena = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

/** Lo que llegó de la base: lo roto se ignora. */
export function fijarTextos(filas: { clave: string; valor: unknown }[] | null | undefined) {
  glosarioGuardado = null;
  pasosGuardados = {};
  carnetGuardado = null;
  recorridoPropio = null;
  fijarContactos(null);
  fijarAjustesApp(null);
  for (const f of filas ?? []) {
    if (f.clave === 'contactos') fijarContactos(f.valor);
    if (f.clave === 'ajustes') fijarAjustesApp(f.valor);
    if (f.clave === 'recorrido_pasos') recorridoPropio = leerRecorridoPropio(f.valor);
    if (f.clave === 'glosario' && Array.isArray(f.valor)) {
      const items = f.valor
        .map((x) => ({ termino: cadena((x as TerminoGlosario)?.termino, 80), texto: cadena((x as TerminoGlosario)?.texto, 600) }))
        .filter((x): x is TerminoGlosario => x.termino != null && x.texto != null);
      if (items.length) glosarioGuardado = items;
    }
    if (f.clave === 'carnet') carnetGuardado = cadena((f.valor as { aviso?: unknown } | null)?.aviso, 400);
    if (f.clave === 'recorrido' && f.valor && typeof f.valor === 'object' && !Array.isArray(f.valor)) {
      for (const [id, v] of Object.entries(f.valor as Record<string, unknown>)) {
        const titulo = cadena((v as TextoPaso)?.titulo, 80);
        const texto = cadena((v as TextoPaso)?.texto, 500);
        if (titulo && texto) pasosGuardados[id] = { titulo, texto };
      }
    }
  }
}

export const glosario = (): readonly TerminoGlosario[] => glosarioGuardado ?? GLOSARIO;

/** Los pasos del recorrido con los textos que cambió el CEQ (el orden, íconos y pestañas son fijos). */
export const pasosRecorrido = (): readonly PasoRecorrido[] =>
  recorridoPropio ? recorridoPropio.pasos.map(aPasoRecorrido) : PASOS_RECORRIDO.map((p) => (pasosGuardados[p.id] ? { ...p, ...pasosGuardados[p.id] } : p));

/**
 * Los pasos que se muestran de verdad. Si el recorrido propio se queda sin
 * ningún paso visible (por ejemplo, solo Curie con el asistente apagado), se
 * usan los originales: así la app nunca se cae por una configuración.
 */
export function pasosDelRecorrido(asistenteActivo: boolean): PasoRecorrido[] {
  const visibles = pasosVisibles(pasosRecorrido(), asistenteActivo);
  return visibles.length ? visibles : pasosVisibles(PASOS_RECORRIDO, asistenteActivo);
}

/** Recorrido armado desde el editor web (null = se usa el original de la app). */
export const recorridoPropioGuardado = (): RecorridoPropio | null => recorridoPropio;

/** Versión del recorrido: subirla desde el editor hace que todos lo vean de nuevo. */
export const versionRecorrido = (): number => Math.max(VERSION_RECORRIDO, recorridoPropio?.version ?? 0);

/** Explicación del costo y la validación del carnet (la que cambió el CEQ, o la original). */
export const avisoCarnet = (): string => carnetGuardado ?? AVISO_CARNET_PAGO;
export const hayAvisoCarnetPropio = () => carnetGuardado != null;

export function validarAvisoCarnet(texto: string): { aviso: string } | { error: string } {
  const aviso = cadena(texto, 400);
  return aviso ? { aviso } : { error: 'Escribí la explicación (hasta 400 letras).' };
}

export const hayGlosarioPropio = () => glosarioGuardado != null;

/**
 * Términos del glosario original que no están en el glosario propio del CEQ
 * (comparados sin mayúsculas ni tildes). Sirve para sumar los términos nuevos
 * de la app. Ojo: un término que el CEQ quitó o renombró a propósito vuelve a figurar como faltante; sumarlo es opcional.
 */
export function terminosQueFaltan(propio: readonly TerminoGlosario[], original: readonly TerminoGlosario[] = GLOSARIO): TerminoGlosario[] {
  const clave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const tiene = new Set(propio.map((t) => clave(t.termino)));
  return original.filter((t) => !tiene.has(clave(t.termino)));
}
export const hayTextoDePaso = (id: string) => pasosGuardados[id] != null;

/** Valida lo escrito en el panel. */
export function validarTermino(t: TerminoGlosario): { termino: TerminoGlosario } | { error: string } {
  const termino = cadena(t.termino, 80);
  const texto = cadena(t.texto, 600);
  if (!termino) return { error: 'Escribí el término (hasta 80 letras).' };
  if (!texto) return { error: 'Escribí la explicación (hasta 600 letras).' };
  return { termino: { termino, texto } };
}

export function validarPaso(t: TextoPaso): { paso: TextoPaso } | { error: string } {
  const titulo = cadena(t.titulo, 80);
  const texto = cadena(t.texto, 500);
  if (!titulo) return { error: 'Escribí el título (hasta 80 letras).' };
  if (!texto) return { error: 'Escribí el texto (hasta 500 letras).' };
  return { paso: { titulo, texto } };
}
