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

/** Mide el objetivo (null si no está en pantalla o no tiene tamaño). El último registrado manda. */
export async function medirObjetivo(id: string): Promise<Rect | null> {
  const set = registrados.get(id);
  if (!set) return null;
  const ultimo = [...set].at(-1);
  if (!ultimo) return null;
  try {
    const r = await ultimo();
    return r && r.ancho > 0 && r.alto > 0 ? r : null;
  } catch {
    return null;
  }
}

/** Espera a que el objetivo aparezca (la pantalla puede estar abriéndose) y lo mide. */
export async function medirObjetivoConEspera(id: string, intentos = 8, cadaMs = 150, vigente: () => boolean = () => true): Promise<Rect | null> {
  for (let i = 0; i < intentos; i++) {
    if (!vigente()) return null;
    const r = await medirObjetivo(id);
    if (r) return r;
    await new Promise((res) => setTimeout(res, cadaMs));
  }
  return null;
}

/** Hueco para el círculo: cuadrado centrado en el objetivo, con aire alrededor. */
export function huecoCircular(r: Rect, aire = 4): Rect {
  const lado = Math.max(r.ancho, r.alto) + aire * 2;
  return { x: r.x + r.ancho / 2 - lado / 2, y: r.y + r.alto / 2 - lado / 2, ancho: lado, alto: lado };
}
