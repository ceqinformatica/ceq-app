/**
 * Lo último que se cargó de cada pantalla, por cuenta: en memoria mientras la app está abierta y guardado en el
 * celular. El almacén se recibe de afuera, para probarlo con node --test (lo arma `datos/cache.ts`).
 */
import { claveCache, deserializar, PREFIJO_CACHE, serializar } from './cache.ts';
import { turnoDeCuenta } from './cuenta-abierta.ts';

export interface Almacen {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<unknown>;
  removeItem: (k: string) => Promise<unknown>;
  getAllKeys: () => Promise<readonly string[]>;
  multiRemove: (k: string[]) => Promise<unknown>;
}

/**
 * De quién y de cuándo es un dato. Se toma ANTES de pedirlo: si al llegar cambió la cuenta o se cerró la sesión,
 * no se guarda; y se guarda con la hora del pedido, porque un cambio hecho mientras viajaba no está adentro.
 */
export interface Sello { uid: string | null; turno: number; borrado: number; t: number }

export interface Guardado<T> { valor: T; guardado: number }

/** `soloMemoria`: el modo demostración no tiene cuenta ni guarda en el celular. */
export function crearCachePorCuenta(almacen: Almacen, soloMemoria = false) {
  let usuario: string | null = null;
  /** Sube con cada borrado: una escritura que empezó antes no se guarda. */
  let borrado = 0;
  /**
   * Leer del celular es asíncrono: una pantalla que se abría con datos ya vistos entraba vacía y se llenaba a
   * mitad de camino. Se guarda el texto y no el objeto, para que cada pantalla reciba su copia, igual que al
   * leer del celular.
   */
  const memoria = new Map<string, string>();
  const duenio = () => usuario ?? (soloMemoria ? 'demo' : null);

  function abrir<T>(texto: string): Guardado<T> {
    const { t, v } = JSON.parse(texto) as { t: number; v: string };
    return { valor: deserializar<T>(v), guardado: t };
  }

  const sellar = (): Sello => ({ uid: duenio(), turno: turnoDeCuenta(), borrado, t: Date.now() });
  /** ¿Sigue abierta la misma cuenta que cuando se tomó? */
  const esDeEstaCuenta = (s: Sello) => s.turno === turnoDeCuenta();
  /** ¿Se puede guardar? Además, que no se haya borrado todo y que el caché tenga el mismo dueño. */
  const vale = (s: Sello) => s.uid !== null && s.uid === duenio() && s.borrado === borrado && esDeEstaCuenta(s);

  /** Lo último guardado con esa clave, sin esperar: null si en esta sesión de la app todavía no se leyó ni se cargó. */
  function leerYa<T>(clave: string): Guardado<T> | null {
    const uid = duenio();
    const texto = uid ? memoria.get(claveCache(uid, clave)) : undefined;
    if (!texto) return null;
    try {
      return abrir<T>(texto);
    } catch {
      return null;
    }
  }

  async function leer<T>(clave: string): Promise<Guardado<T> | null> {
    if (!usuario || soloMemoria) return null;
    try {
      const s = sellar();
      const k = claveCache(usuario, clave);
      const texto = await almacen.getItem(k);
      // Mientras se leía cambió la cuenta o se borró todo: ya no es de nadie que esté mirando.
      if (!vale(s)) return null;
      // Si mientras se leía ya se guardó algo más nuevo, eso manda.
      const nuevo = memoria.get(k);
      if (nuevo) return abrir<T>(nuevo);
      if (!texto) return null;
      const g = abrir<T>(texto);
      memoria.set(k, texto);
      return g;
    } catch {
      return null;
    }
  }

  async function guardar(clave: string, valor: unknown, s: Sello): Promise<void> {
    if (!vale(s)) return;
    const k = claveCache(s.uid!, clave);
    try {
      // Dos pedidos de lo mismo: el que salió antes no pisa al que salió después, aunque llegue último.
      // (Una hora del futuro es de cuando el reloj del celular estaba mal: no cuenta.)
      const hay = memoria.get(k);
      const desde = hay ? (JSON.parse(hay) as { t: number }).t : 0;
      if (desde > s.t && desde <= Date.now()) return;
      const texto = JSON.stringify({ t: s.t, v: serializar(valor) });
      memoria.set(k, texto);
      if (soloMemoria) return;
      await almacen.setItem(k, texto);
      // Si se borró todo mientras se escribía, se saca esto también.
      if (s.borrado !== borrado) await almacen.removeItem(k);
    } catch {
      // Sin espacio o sin permiso: la app sigue andando, solo no queda guardado.
    }
  }

  /** Borra todo lo guardado (al cerrar sesión o eliminar la cuenta). */
  async function borrar(): Promise<void> {
    borrado++;
    memoria.clear();
    try {
      const claves = (await almacen.getAllKeys()).filter((k) => k.startsWith(PREFIJO_CACHE));
      if (claves.length) await almacen.multiRemove(claves);
    } catch {
      // Nada que hacer.
    }
  }

  return {
    usuario: () => usuario,
    fijarUsuario: (uid: string | null) => { usuario = uid; },
    sellar, esDeEstaCuenta, vale, leerYa, leer, guardar, borrar,
  };
}
