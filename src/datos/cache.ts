/**
 * Lo último que se cargó de cada pantalla, guardado en el celular para poder
 * usar la app sin internet (malla, firma, agenda, carnet, avisos, trámites).
 * Va separado por usuario y se borra al cerrar sesión. Las reglas están en
 * `lib/cache-por-cuenta.ts`.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { crearCachePorCuenta, type Sello } from '../lib/cache-por-cuenta';
import { MODO_DEMO } from './demo';

const cache = crearCachePorCuenta(AsyncStorage, MODO_DEMO);

export type { Sello };
/** Se toma ANTES de pedir los datos que después se van a guardar. */
export const sellar = cache.sellar;
/** ¿Lo que se pidió con ese sello es de la cuenta abierta ahora? */
export const esDeEstaCuenta = cache.esDeEstaCuenta;
/** Para lo que cambió la persona en la pantalla: de la misma cuenta, con la hora de ahora. */
export const selloDeAhora = (s: Sello): Sello => ({ ...s, t: Date.now() });
/** Antes de cada paso de un guardado largo: si se cambió de cuenta, el resto no se escribe en la nueva. */
export function exigirCuenta(s: Sello) {
  if (!cache.esDeEstaCuenta(s)) throw new Error('Se cerró la sesión antes de terminar.');
}
export const leerCacheYa = cache.leerYa;
export const leerCache = cache.leer;
export const guardarCache = cache.guardar;
export const borrarCache = cache.borrar;
/** De quién es el caché ahora (para separar lo que se guarda en memoria). */
export const usuarioCache = cache.usuario;
/** Lo llama la sesión: sin usuario no se lee ni se guarda nada. */
export const fijarUsuarioCache = cache.fijarUsuario;
