/**
 * Lugares de la pantalla que el recorrido puede encerrar y que no son las
 * pestañas de abajo (esas se calculan con `zonaPestana`): los íconos de la
 * cabecera. Cada uno se registra con una función que lo mide en pantalla.
 * Sin React: la parte visual está en components/ObjetivoRecorrido.tsx.
 */
import type { Rect } from './recorrido.ts';

export type MedirObjetivo = () => Promise<Rect | null>;

const registrados = new Map<string, Set<MedirObjetivo>>();

/** Registra cómo medir un objetivo; devuelve la función para darlo de baja. */
export function registrarObjetivo(id: string, medir: MedirObjetivo): () => void {
  let set = registrados.get(id);
  if (!set) registrados.set(id, (set = new Set()));
  set.add(medir);
  return () => {
    set.delete(medir);
    if (!set.size) registrados.delete(id);
  };
}

export type Ventana = { ancho: number; alto: number };

const dentro = (r: Rect, v: Ventana) => {
  const cx = r.x + r.ancho / 2;
  const cy = r.y + r.alto / 2;
  return cx >= 0 && cx <= v.ancho && cy >= 0 && cy <= v.alto;
};

/**
 * Mide el objetivo (null si no está en pantalla o no tiene tamaño). Las cinco
 * pestañas están montadas a la vez y cada una tiene su cabecera: se miden todas
 * y se elige la que cae dentro de la ventana (sin ventana, la última registrada).
 */
export async function medirObjetivo(id: string, ventana?: Ventana): Promise<Rect | null> {
  const set = registrados.get(id);
  if (!set) return null;
  const medidas: Rect[] = [];
  for (const medir of [...set].reverse()) {
    try {
      const r = await medir();
      if (r && r.ancho > 0 && r.alto > 0) medidas.push(r);
    } catch {
      // Un objetivo que no se puede medir se saltea.
    }
  }
  if (!ventana) return medidas[0] ?? null;
  return medidas.find((r) => dentro(r, ventana)) ?? null;
}

const casiIgual = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.ancho - b.ancho) < 2 && Math.abs(a.alto - b.alto) < 2;

/**
 * Espera a que el objetivo aparezca (la pantalla puede estar abriéndose o la
 * pestaña deslizándose) y lo mide cuando la posición se repite en dos medidas seguidas.
 */
export async function medirObjetivoConEspera(id: string, ventana: Ventana, intentos = 12, cadaMs = 120, vigente: () => boolean = () => true): Promise<Rect | null> {
  let anterior: Rect | null = null;
  let iguales = 0;
  for (let i = 0; i < intentos; i++) {
    if (!vigente()) return null;
    const r = await medirObjetivo(id, ventana);
    if (r && anterior && casiIgual(r, anterior)) {
      if (++iguales >= 2) return r;
    } else iguales = 0;
    anterior = r;
    await new Promise((res) => setTimeout(res, cadaMs));
  }
  return anterior;
}

/** Hueco para el círculo: cuadrado centrado en el objetivo, con aire alrededor. */
export function huecoCircular(r: Rect, aire = 4): Rect {
  const lado = Math.max(r.ancho, r.alto) + aire * 2;
  return { x: r.x + r.ancho / 2 - lado / 2, y: r.y + r.alto / 2 - lado / 2, ancho: lado, alto: lado };
}
