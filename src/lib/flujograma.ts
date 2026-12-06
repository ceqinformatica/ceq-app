/**
 * Flujograma de correlativas: dada una materia, arma el camino de lo que
 * necesita (hacia arriba) y de lo que habilita (hacia abajo), y calcula dónde
 * va cada caja. Funciones puras para poder probarlas con `npm test`.
 */
import type { Materia, Prerrequisito } from './progreso';

export interface NodoFlujo {
  id: string;
  /** 0 = la materia elegida; negativo = lo que necesita; positivo = lo que habilita. */
  generacion: number;
}

export interface Flujo {
  foco: string;
  nodos: NodoFlujo[];
  /** Flechas: de la materia que se pide hacia la que la pide. */
  aristas: { desde: string; hacia: string; tipo: 'firmada' | 'aprobada' }[];
}

/** Cuántas generaciones se muestran hacia cada lado (más haría la pantalla ilegible). */
export const GENERACIONES = 2;

/** Recorre el grafo desde `inicio` por anchura, devolviendo la distancia mínima a cada materia. */
function recorrer(inicio: string, vecinos: (id: string) => string[], maxima: number): Map<string, number> {
  const dist = new Map<string, number>([[inicio, 0]]);
  let frontera = [inicio];
  for (let d = 1; d <= maxima && frontera.length; d++) {
    const sig: string[] = [];
    for (const id of frontera) {
      for (const v of vecinos(id)) {
        if (dist.has(v)) continue; // también corta ciclos
        dist.set(v, d);
        sig.push(v);
      }
    }
    frontera = sig;
  }
  return dist;
}

export function armarFlujo(focoId: string, materias: Materia[], prerrequisitos: Prerrequisito[], generaciones = GENERACIONES): Flujo {
  const existe = new Set(materias.map((m) => m.id));
  const pre = prerrequisitos.filter((p) => existe.has(p.materiaId) && existe.has(p.requiereId));
  const arriba = recorrer(focoId, (id) => pre.filter((p) => p.materiaId === id).map((p) => p.requiereId), generaciones);
  const abajo = recorrer(focoId, (id) => pre.filter((p) => p.requiereId === id).map((p) => p.materiaId), generaciones);

  const gen = new Map<string, number>([[focoId, 0]]);
  for (const [id, d] of arriba) if (id !== focoId) gen.set(id, -d);
  for (const [id, d] of abajo) if (id !== focoId && !gen.has(id)) gen.set(id, d);

  // Orden estable: por generación, luego nivel de la malla y nombre.
  const info = new Map(materias.map((m) => [m.id, m]));
  const nodos = [...gen.entries()]
    .map(([id, generacion]) => ({ id, generacion }))
    .sort((a, b) =>
      a.generacion - b.generacion ||
      (info.get(a.id)?.semestre ?? 0) - (info.get(b.id)?.semestre ?? 0) ||
      (info.get(a.id)?.nombre ?? '').localeCompare(info.get(b.id)?.nombre ?? '', 'es'),
    );
  const aristas = pre
    .filter((p) => gen.has(p.materiaId) && gen.has(p.requiereId) && (gen.get(p.requiereId) as number) < (gen.get(p.materiaId) as number))
    .map((p) => ({ desde: p.requiereId, hacia: p.materiaId, tipo: p.tipo }));
  return { foco: focoId, nodos, aristas };
}

/** Lo que una materia pide además de lo que ya se ve en el flujo (para el "también pide"). */
export function tambienPide(id: string, flujo: Flujo, materias: Materia[], prerrequisitos: Prerrequisito[]): string[] {
  const enFlujo = new Set(flujo.nodos.map((n) => n.id));
  const nombre = new Map(materias.map((m) => [m.id, m.nombre]));
  return prerrequisitos
    .filter((p) => p.materiaId === id && !enFlujo.has(p.requiereId) && nombre.has(p.requiereId))
    .map((p) => nombre.get(p.requiereId) as string);
}

export interface CajaFlujo {
  id: string;
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface DisenoFlujo {
  cajas: CajaFlujo[];
  alto: number;
}

export const ALTO_CAJA = 66;
const SEPARACION = 8;
const SEPARACION_FILAS = 34;

/**
 * Posiciona las cajas: una franja por generación, hasta `maxColumnas` cajas
 * por fila (si hay más, la franja baja a otra fila). Las filas quedan centradas.
 */
export function disenar(flujo: Flujo, ancho: number, anchoMinimo = 104): DisenoFlujo {
  const porGeneracion = new Map<number, string[]>();
  for (const n of flujo.nodos) porGeneracion.set(n.generacion, [...(porGeneracion.get(n.generacion) ?? []), n.id]);
  const maxColumnas = Math.max(1, Math.min(4, Math.floor((ancho + SEPARACION) / (anchoMinimo + SEPARACION))));
  const mayor = Math.max(...[...porGeneracion.values()].map((v) => v.length));
  const columnas = Math.min(maxColumnas, mayor);
  const w = (ancho - SEPARACION * (columnas - 1)) / columnas;

  const cajas: CajaFlujo[] = [];
  let y = 0;
  const generaciones = [...porGeneracion.keys()].sort((a, b) => a - b);
  generaciones.forEach((g, i) => {
    const ids = porGeneracion.get(g) as string[];
    for (let desde = 0; desde < ids.length; desde += columnas) {
      const fila = ids.slice(desde, desde + columnas);
      const usado = fila.length * w + (fila.length - 1) * SEPARACION;
      const x0 = (ancho - usado) / 2;
      fila.forEach((id, j) => cajas.push({ id, x: x0 + j * (w + SEPARACION), y, ancho: w, alto: ALTO_CAJA }));
      y += ALTO_CAJA + (desde + columnas < ids.length ? SEPARACION : 0);
    }
    if (i < generaciones.length - 1) y += SEPARACION_FILAS;
  });
  return { cajas, alto: y };
}
