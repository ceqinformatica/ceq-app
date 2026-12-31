import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { almacenWeb } from './almacen-web';
import { WEB_ESTUDIANTES } from './version-web';

/**
 * Almacenamiento cifrado para la sesión de Supabase.
 *
 * SecureStore guarda valores chicos (unos 2 KB), y una sesión puede ser más
 * grande, así que la partimos en trozos. En la web no hay nada equivalente: usa
 * localStorage, y en la versión para estudiantes lo que decide `almacen-web`.
 */
const TROZO = 1800;
const clave = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

/**
 * Formato: `${k}__n` guarda "g<generación>:<cantidad>" y los trozos viven en
 * `${k}__g<generación>_<i>`. Se escribe primero la generación nueva, después se
 * apunta a ella y recién entonces se borra la vieja: si la app se cierra a
 * mitad, queda la sesión anterior completa en vez de una mezcla rota.
 * (Se sigue leyendo el formato viejo: `__n` numérico y trozos `__<i>`.)
 */
const parsear = (n: string): { gen: string | null; cantidad: number } => {
  const m = /^g(\w+):(\d+)$/.exec(n);
  return m ? { gen: m[1], cantidad: Number(m[2]) } : { gen: null, cantidad: Number(n) };
};
const claveTrozo = (k: string, gen: string | null, i: number) => (gen ? `${k}__g${gen}_${i}` : `${k}__${i}`);

/** El de la web. El editor del panel sigue como siempre. */
const web = () => (WEB_ESTUDIANTES ? almacenWeb : globalThis.localStorage);

let contador = 0;

// Una operación a la vez por clave, para que dos escrituras seguidas no se pisen.
const colas = new Map<string, Promise<unknown>>();
function enCola<T>(k: string, tarea: () => Promise<T>): Promise<T> {
  const previa = colas.get(k) ?? Promise.resolve();
  const actual = previa.then(tarea, tarea);
  const marca = actual.catch(() => undefined);
  colas.set(k, marca);
  void marca.then(() => { if (colas.get(k) === marca) colas.delete(k); });
  return actual;
}

async function borrarGeneracion(k: string, n: string | null) {
  if (n == null) return;
  const { gen, cantidad } = parsear(n);
  for (let i = 0; i < cantidad; i++) await SecureStore.deleteItemAsync(claveTrozo(k, gen, i));
}

export const almacenSeguro = {
  getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return Promise.resolve(web()?.getItem(key) ?? null);
    const k = clave(key);
    return enCola(k, async () => {
      const n = await SecureStore.getItemAsync(`${k}__n`);
      if (n == null) return null;
      const { gen, cantidad } = parsear(n);
      const partes: string[] = [];
      for (let i = 0; i < cantidad; i++) {
        const p = await SecureStore.getItemAsync(claveTrozo(k, gen, i));
        if (p == null) return null;
        partes.push(p);
      }
      return partes.join('');
    });
  },
  setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') return Promise.resolve(web()?.setItem(key, value));
    const k = clave(key);
    return enCola(k, async () => {
      const anterior = await SecureStore.getItemAsync(`${k}__n`);
      const gen = `${Date.now().toString(36)}${(contador++).toString(36)}`;
      const cantidad = Math.ceil(value.length / TROZO);
      try {
        for (let i = 0; i < cantidad; i++) {
          await SecureStore.setItemAsync(claveTrozo(k, gen, i), value.slice(i * TROZO, (i + 1) * TROZO));
        }
        await SecureStore.setItemAsync(`${k}__n`, `g${gen}:${cantidad}`);
      } catch (e) {
        await borrarGeneracion(k, `g${gen}:${cantidad}`).catch(() => undefined);
        throw e;
      }
      await borrarGeneracion(k, anterior).catch(() => undefined);
    });
  },
  removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') return Promise.resolve(web()?.removeItem(key));
    const k = clave(key);
    return enCola(k, async () => {
      const n = await SecureStore.getItemAsync(`${k}__n`);
      await SecureStore.deleteItemAsync(`${k}__n`);
      await borrarGeneracion(k, n);
    });
  },
};
