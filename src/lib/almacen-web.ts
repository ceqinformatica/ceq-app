/**
 * Lo que la versión web para estudiantes guarda en el navegador. En un iPhone queda guardado, como en la app. En una
 * computadora, que puede ser de otra persona o de la facultad, la sesión y los datos viven en la pestaña, salvo que se
 * pida mantener la sesión al entrar. Si la pestaña se cierra y se reabre, se borran antes de que la app los lea; hasta
 * entonces los tiene el navegador, así que lo seguro es cerrar la sesión, y eso es lo que se le dice a la persona.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PREFIJO_CACHE } from './cache';
import { CLAVE_ENLACE, leerEstadoEnlace } from './enlace-pin';
import { clavesParaBorrar, esIphone, pestanaReabierta, vaEnLaPestana } from './navegador';
import { WEB_ESTUDIANTES } from './version-web';

/** Se maneja con mouse: ahí cualquiera puede abrir las herramientas del navegador, y un PIN no protege nada. */
export const ES_COMPUTADORA = WEB_ESTUDIANTES && typeof window !== 'undefined'
  && !esIphone(navigator.userAgent, navigator.maxTouchPoints) && Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);

/** '1': la sesión de esta pestaña es temporal; '0': se pidió mantenerla. */
const TEMPORAL = 'ceq.web.temporal';
/** La hora en que se dejó la página, para reconocer una recarga (ver `pestanaReabierta`). */
const SALIDA = 'ceq.web.salida';
const esSesion = (clave: string) => /^sb-.+-auth-token$/.test(clave);

/** En una computadora, si al entrar no se pidió mantener la sesión. Cada pestaña decide lo suyo. */
export const sesionTemporal = (): boolean => ES_COMPUTADORA && sessionStorage.getItem(TEMPORAL) === '1';
export function mantenerSesion(si: boolean) {
  if (ES_COMPUTADORA) sessionStorage.setItem(TEMPORAL, si ? '0' : '1');
}

/** Si esta pestaña se cerró y volvió, saca lo que era temporal. Devuelve si sacó algo. Corre antes de que Supabase lea la sesión. */
function olvidarSiSeCerro(carga: number): boolean {
  const seCerro = sesionTemporal() && pestanaReabierta(sessionStorage.getItem(SALIDA), carga);
  sessionStorage.removeItem(SALIDA);
  if (!seCerro) return false;
  for (const k of clavesParaBorrar(Object.keys(sessionStorage), { pinDe: null, conservarPin: true })) sessionStorage.removeItem(k);
  mantenerSesion(false);
  return true;
}
if (ES_COMPUTADORA) {
  olvidarSiSeCerro(Date.now() - performance.now());
  window.addEventListener('pagehide', () => sessionStorage.setItem(SALIDA, String(Date.now())));
  // Volvió entera, como estaba (con Atrás, por ejemplo), sin cargarse de nuevo.
  window.addEventListener('pageshow', (e) => { if (e.persisted && olvidarSiSeCerro(Date.now())) window.location.reload(); });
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
  // La sesión que otra pestaña pidió mantener no es la de esta: queda como está.
  const hayOtra = sesionTemporal() && Object.keys(localStorage).some(esSesion);
  for (const area of hayOtra ? [sessionStorage] : [localStorage, sessionStorage]) for (const k of clavesParaBorrar(Object.keys(area), opciones)) area.removeItem(k);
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
