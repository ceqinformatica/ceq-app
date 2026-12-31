/**
 * Dejar leído, después de abrir la app, lo que muestran las pantallas que se abren tocando algo: así entran con su
 * contenido puesto y no se llenan a mitad de camino. El caché se recibe de afuera, para probarlo con node --test.
 */
import type { crearCachePorCuenta } from './cache-por-cuenta.ts';

type Cache = Pick<ReturnType<typeof crearCachePorCuenta>, 'sellar' | 'esDeEstaCuenta' | 'leerYa' | 'leer' | 'guardar'>;

/** La clave con que guarda lo suyo cada pantalla, y cómo se pide si en este celular todavía no se abrió nunca. */
export type PorAdelantar = readonly (readonly [clave: string, cargar: () => Promise<unknown>])[];

/**
 * Lo guardado pasa a memoria. Lo que nunca se guardó se pide una sola vez y de a uno, para no competir con lo que se
 * está usando. Si cambia la cuenta, se corta: lo que falta es de otra persona. Si algo falla, se pide al entrar.
 */
export async function adelantarPantallas(cache: Cache, lista: PorAdelantar): Promise<void> {
  const deQuien = cache.sellar();
  const guardado = await Promise.all(lista.map(([clave]) => cache.leer(clave)));
  for (const [i, [clave, cargar]] of lista.entries()) {
    if (guardado[i] || cache.leerYa(clave)) continue;
    if (!cache.esDeEstaCuenta(deQuien)) return;
    const sello = cache.sellar();
    const valor = await cargar().catch(() => null);
    if (valor != null) await cache.guardar(clave, valor, sello);
  }
}
