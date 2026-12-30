/**
 * Lo último que se cargó de cada pantalla, guardado en el celular para poder
 * usar la app sin internet (malla, firma, agenda, carnet, avisos, trámites).
 * Va separado por usuario y se borra al cerrar sesión.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { claveCache, deserializar, PREFIJO_CACHE, serializar } from '../lib/cache';
import { MODO_DEMO } from './demo';

let usuario: string | null = null;
/** Sube con cada borrado: una escritura que empezó antes no se guarda. */
let generacion = 0;

/**
 * Lo mismo, en memoria mientras la app está abierta. Leer del celular es asíncrono: una pantalla que se
 * abría con datos ya vistos entraba vacía y se llenaba a mitad de camino. Se guarda el texto y no el
 * objeto, para que cada pantalla reciba su copia, igual que al leer del celular.
 */
const memoria = new Map<string, string>();
/** En el modo demostración no hay cuenta: queda solo en memoria, para verlo igual que en la app. */
const duenio = () => usuario ?? (MODO_DEMO ? 'demo' : null);

function abrir<T>(texto: string): { valor: T; guardado: number } {
  const { t, v } = JSON.parse(texto) as { t: number; v: string };
  return { valor: deserializar<T>(v), guardado: t };
}

/** Lo último guardado con esa clave, sin esperar: null si en esta sesión de la app todavía no se leyó ni se cargó. */
export function leerCacheYa<T>(clave: string): { valor: T; guardado: number } | null {
  const uid = duenio();
  const texto = uid ? memoria.get(claveCache(uid, clave)) : undefined;
  if (!texto) return null;
  try {
    return abrir<T>(texto);
  } catch {
    return null;
  }
}

/** De quién es el caché ahora (para separar lo que se guarda en memoria). */
export const usuarioCache = () => usuario;

/** Lo llama la sesión: sin usuario no se lee ni se guarda nada. */
export function fijarUsuarioCache(uid: string | null) {
  usuario = uid;
}

export async function leerCache<T>(clave: string): Promise<{ valor: T; guardado: number } | null> {
  if (!usuario || MODO_DEMO) return null;
  try {
    const gen = generacion;
    const k = claveCache(usuario, clave);
    const texto = await AsyncStorage.getItem(k);
    if (!texto) return null;
    // Si mientras se leía ya se guardó algo más nuevo (o se borró todo), eso manda.
    if (gen === generacion && !memoria.has(k)) memoria.set(k, texto);
    return abrir<T>(texto);
  } catch {
    return null;
  }
}

export async function guardarCache(clave: string, valor: unknown): Promise<void> {
  const uid = duenio();
  if (!uid) return;
  const gen = generacion;
  const k = claveCache(uid, clave);
  try {
    const texto = JSON.stringify({ t: Date.now(), v: serializar(valor) });
    if (gen !== generacion) return;
    memoria.set(k, texto);
    if (MODO_DEMO) return;
    await AsyncStorage.setItem(k, texto);
    // Si se borró todo mientras se escribía, se saca esto también.
    if (gen !== generacion) await AsyncStorage.removeItem(k);
  } catch {
    // Sin espacio o sin permiso: la app sigue andando, solo no queda guardado.
  }
}

/** Borra todo lo guardado (al cerrar sesión o eliminar la cuenta). */
export async function borrarCache(): Promise<void> {
  generacion++;
  memoria.clear();
  try {
    const claves = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIJO_CACHE));
    if (claves.length) await AsyncStorage.multiRemove(claves);
  } catch {
    // Nada que hacer.
  }
}
