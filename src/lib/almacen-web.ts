/**
 * Lo que la versión web para estudiantes guarda en el navegador. En un iPhone queda guardado, como en la app. En una
 * computadora, que puede ser de otra persona o de la facultad, la sesión y los datos viven en la pestaña y se borran al
 * cerrarla, salvo que se pida mantener la sesión al entrar.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PREFIJO_CACHE } from './cache';
import { CLAVE_ENLACE, leerEstadoEnlace } from './enlace-pin';
import { clavesParaBorrar, esIphone, vaEnLaPestana } from './navegador';
import { WEB_ESTUDIANTES } from './version-web';

/** Se maneja con mouse: ahí cualquiera puede abrir las herramientas del navegador, y un PIN no protege nada. */
export const ES_COMPUTADORA = WEB_ESTUDIANTES && typeof window !== 'undefined'
  && !esIphone(navigator.userAgent, navigator.maxTouchPoints) && Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);

/** '1': la sesión de esta pestaña es temporal; '0': se pidió mantenerla. */
const TEMPORAL = 'ceq.web.temporal';
const esSesion = (clave: string) => /^sb-.+-auth-token$/.test(clave);

/** En una computadora, si al entrar no se pidió mantener la sesión. Cada pestaña decide lo suyo. */
export const sesionTemporal = (): boolean => ES_COMPUTADORA && sessionStorage.getItem(TEMPORAL) === '1';
export function mantenerSesion(si: boolean) {
  if (ES_COMPUTADORA) sessionStorage.setItem(TEMPORAL, si ? '0' : '1');
}
// Al abrir en una computadora sin una sesión que se haya pedido mantener: la de esta pestaña es temporal, y lo que
// haya quedado de quien cerró la pestaña sin cerrar la sesión se borra. (No los pedidos de enlaces: puede ser esta la
// pestaña que abrió el correo.)
if (ES_COMPUTADORA && !Object.keys(localStorage).some(esSesion)) {
  if (sessionStorage.getItem(TEMPORAL) == null) mantenerSesion(false);
  for (const k of clavesParaBorrar(Object.keys(localStorage), { pinDe: null, conservarPin: true })) if (k.startsWith('ceq')) localStorage.removeItem(k);
}

const lugar = (clave: string) => (vaEnLaPestana(clave, sesionTemporal()) ? sessionStorage : localStorage);

/** Leer y guardar en el lugar que corresponde. */
export const almacenWeb = {
  getItem: (k: string): string | null => lugar(k).getItem(k),
  setItem: (k: string, v: string) => {
    const area = lugar(k);
    try {
      area.setItem(k, v);
    } catch (e) {
      // Safari da unos 5 MB: la sesión no se puede perder porque lo guardado de las pantallas ocupó todo.
      if (k.startsWith(PREFIJO_CACHE)) throw e;
      for (const c of Object.keys(area)) if (c.startsWith(PREFIJO_CACHE)) area.removeItem(c);
      area.setItem(k, v);
    }
  },
  removeItem: (k: string) => { lugar(k).removeItem(k); },
};

/** El almacén de los datos de la persona (lo guardado de cada pantalla, los chats con Curie). En el celular es el de siempre. */
export const almacenPersonal = !WEB_ESTUDIANTES ? AsyncStorage : {
  getItem: async (k: string) => almacenWeb.getItem(k),
  setItem: async (k: string, v: string) => almacenWeb.setItem(k, v),
  removeItem: async (k: string) => almacenWeb.removeItem(k),
  getAllKeys: async () => Object.keys(sesionTemporal() ? sessionStorage : localStorage),
  multiRemove: async (ks: string[]) => ks.forEach((k) => almacenWeb.removeItem(k)),
};

/** La sesión se cerró: no queda nada de la persona en este navegador (ver `clavesParaBorrar`). */
export function limpiarNavegador(opciones: { pinDe: string | null; conservarPin: boolean }) {
  if (!WEB_ESTUDIANTES) return;
  for (const area of [localStorage, sessionStorage]) for (const k of clavesParaBorrar(Object.keys(area), opciones)) area.removeItem(k);
  // La próxima persona que entre en esta computadora tampoco la mantiene si no lo pide.
  mantenerSesion(false);
}

/**
 * ¿El enlace para recuperar el PIN se abrió en un navegador que no es el que lo pidió? Uno ya usado acá no cuenta: ese
 * se ignora, como en el celular.
 */
export function enlaceDeOtroNavegador(code: string, flujo: string | null): boolean {
  if (!WEB_ESTUDIANTES || leerEstadoEnlace(localStorage.getItem(CLAVE_ENLACE)).usados.includes(code)) return false;
  return !Object.keys(localStorage).some((k) => k.endsWith(flujo ? `-flow-${flujo}-code-verifier` : '-code-verifier'));
}
