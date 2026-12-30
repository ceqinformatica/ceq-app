/**
 * Dónde se guardan las conversaciones con Curie: solo en este celular, una clave por conversación y separadas por cuenta.
 * Recibe el almacén (AsyncStorage) para poder probarlo sin el celular.
 */
import { crearCharlaCurie } from './charla-curie.ts';
import {
  charlaDeAntes, charlasDeMas, claveCharla, claveHistorial, generacionHistorial, ID_CHARLA_ANTERIOR, leerCharla, ordenarCharlas, prefijoCharlas, PREFIJO_HISTORIAL,
  puedeGuardarHistorial, subirGeneracionHistorial, textoCharla, type CharlaGuardada,
} from './historial-curie.ts';

export type Almacen = {
  getItem(clave: string): Promise<string | null>;
  setItem(clave: string, valor: string): Promise<void>;
  removeItem(clave: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiRemove(claves: string[]): Promise<void>;
};

export function crearHistorialCurie(almacen: Almacen, ahora: () => number = Date.now) {
  /** Lo que falta escribir. Es una sola: la conversación abierta. */
  let pendiente: { uid: string; charla: CharlaGuardada; generacion: number } | null = null;
  let espera: ReturnType<typeof setTimeout> | undefined;
  /** Las que ya se escribieron en esta entrada: la primera vez que se guarda una, se mira si sobran viejas. */
  let ultimaEscrita: string | null = null;

  /** Escribe ya lo que esté esperando. Al pasar la app atrás no se espera: el celular la puede cerrar. */
  async function guardarCharlaYa(): Promise<void> {
    clearTimeout(espera);
    const p = pendiente;
    pendiente = null;
    if (!p || !puedeGuardarHistorial(p.generacion)) return;
    const clave = claveCharla(p.uid, p.charla.id);
    const primera = ultimaEscrita !== clave;
    try { await almacen.setItem(clave, textoCharla(p.charla)); } catch { return; /* sin lugar: el chat sigue, no se guarda */ }
    ultimaEscrita = clave;
    // Si en el medio se cerró la sesión, ya no hay nada que ordenar.
    if (primera && puedeGuardarHistorial(p.generacion)) await cargarCharlasCurie(p.uid); // de paso convierte la de antes y saca las que sobran
  }

  /** La conversación abierta (ver lib/charla-curie). Se guarda sola en este celular, 400 ms después del último cambio. */
  const abierta = crearCharlaCurie({
    guardar: (uid, charla, generacion) => {
      // Si quedó algo de otra conversación, primero se escribe eso.
      if (pendiente && pendiente.charla.id !== charla.id) void guardarCharlaYa();
      pendiente = { uid, charla, generacion };
      clearTimeout(espera);
      espera = setTimeout(() => { void guardarCharlaYa(); }, 400);
    },
    ahora,
  });

  /** El historial de esa cuenta, de la más reciente a la más vieja. null = no se pudo leer (distinto de "no hay ninguna"). */
  async function cargarCharlasCurie(uid: string): Promise<CharlaGuardada[] | null> {
    const generacion = generacionHistorial();
    try {
      if (pendiente) await guardarCharlaYa();
      const { sinConvertir, ilegible } = await convertirLaDeAntes(uid, generacion);
      const prefijo = prefijoCharlas(uid);
      const claves = (await almacen.getAllKeys()).filter((k) => k.startsWith(prefijo));
      // De a una: si una no se puede leer, las demás se ven igual.
      const leidas = await Promise.all(claves.map(async (k) => ({ id: k.slice(prefijo.length), crudo: await almacen.getItem(k).catch(() => null) })));
      const buenas = leidas.flatMap(({ id, crudo }) => { const c = leerCharla(id, crudo); return c ? [{ ...c, letras: crudo!.length }] : []; });
      const rotas = leidas.filter((l) => l.crudo != null && !buenas.some((c) => c.id === l.id)).map((l) => l.id);
      const sobran = new Set(charlasDeMas(buenas));
      const fuera = [...rotas, ...sobran].map((id) => claveCharla(uid, id));
      if (fuera.length) await almacen.multiRemove(fuera).catch(() => {});
      const quedan: CharlaGuardada[] = buenas.filter((c) => !sobran.has(c.id)).map(({ letras: _, ...c }) => c);
      if (sinConvertir) quedan.push(sinConvertir);
      // Nada para mostrar, pero alguna está y no se pudo leer: no se dice "no hay ninguna".
      if (!quedan.length && (ilegible || leidas.some((l) => l.crudo == null))) return null;
      return ordenarCharlas(quedan);
    } catch {
      return null;
    }
  }

  /**
   * Antes había una sola conversación por cuenta: pasa a ser una más del historial. Se borra la vieja recién cuando la nueva quedó escrita.
   * `sinConvertir`: no se pudo escribir (el celular sin lugar); se muestra igual, para poder leerla o borrarla. `ilegible`: no se pudo leer.
   */
  async function convertirLaDeAntes(uid: string, generacion: number): Promise<{ sinConvertir: CharlaGuardada | null; ilegible: boolean }> {
    let c: CharlaGuardada | null = null;
    let leida = false;
    try {
      const crudo = await almacen.getItem(claveHistorial(uid));
      if (crudo == null) return { sinConvertir: null, ilegible: false };
      const clave = claveCharla(uid, ID_CHARLA_ANTERIOR);
      // Ya convertida, y quizás seguida después, pero la vieja no se llegó a borrar: no se escribe encima.
      const convertida = leerCharla(ID_CHARLA_ANTERIOR, await almacen.getItem(clave));
      leida = true;
      if (!convertida) {
        c = charlaDeAntes(crudo, ahora());
        // Si en el medio se cerró la sesión, no se vuelve a escribir.
        if (c && puedeGuardarHistorial(generacion)) await almacen.setItem(clave, textoCharla(c));
        c = null;
      }
      await almacen.removeItem(claveHistorial(uid));
    } catch { /* se prueba de nuevo la próxima vez */ }
    return { sinConvertir: c, ilegible: !leida };
  }

  async function borrarCharlaCurie(uid: string, id: string): Promise<void> {
    if (pendiente?.charla.id === id) pendiente = null;
    // La de antes puede seguir en su clave vieja: si quedara ahí, volvería a aparecer.
    if (id === ID_CHARLA_ANTERIOR) await almacen.removeItem(claveHistorial(uid));
    await almacen.removeItem(claveCharla(uid, id));
  }

  /** "Borrar todas": las de esta cuenta. */
  async function borrarCharlasDe(uid: string): Promise<void> {
    pendiente = null;
    const claves = (await almacen.getAllKeys()).filter((k) => k === claveHistorial(uid) || k.startsWith(prefijoCharlas(uid)));
    if (claves.length) await almacen.multiRemove(claves);
  }

  /** Al cerrar sesión o eliminar la cuenta: se borra el de todas las cuentas de este celular. */
  async function borrarTodosLosHistorialesCurie(): Promise<void> {
    subirGeneracionHistorial(); // antes de cualquier await: lo que esté por guardarse queda descartado
    pendiente = null;
    clearTimeout(espera);
    abierta.olvidar();
    // Si falla, se prueba otra vez y de a una: que una no se pueda borrar no deja las demás en el celular.
    // Las claves son las de la primera lista: lo que guarde quien entre después no se toca.
    let claves: string[] | null = null;
    for (const juntas of [true, false]) {
      try {
        claves ??= (await almacen.getAllKeys()).filter((k) => k.startsWith(PREFIJO_HISTORIAL));
        if (!claves.length) return;
        if (juntas) await almacen.multiRemove(claves);
        else await Promise.allSettled(claves.map((k) => almacen.removeItem(k)));
        return;
      } catch { /* sigue con el otro intento */ }
    }
  }

  return { abierta, guardarYa: guardarCharlaYa, cargar: cargarCharlasCurie, borrarUna: borrarCharlaCurie, borrarLasDe: borrarCharlasDe, borrarTodo: borrarTodosLosHistorialesCurie };
}
