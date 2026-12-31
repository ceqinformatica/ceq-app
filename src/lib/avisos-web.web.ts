/**
 * Las notificaciones de la versión web para estudiantes: activarlas en este navegador, dejar de recibirlas al cerrar la
 * sesión y saber cuál se tocó. Las recibe y las muestra el encargado de la página (`trabajador`, en
 * scripts/web-estudiantes.mjs) y las manda supabase/functions/notificaciones-web.
 */
import { ES_COMPUTADORA } from './almacen-web';
import { INSTALACION } from './app-web';
import type { Cuenta } from './cuenta-abierta';
import { avisoDeLaDireccion, mismaClave, situacionAvisos, type SituacionAvisos } from './navegador';
import type { EstadoRegistro } from './notificaciones';
import { conLimite } from './reintento';
import { conCuenta, supabase } from './supabase';
import { WEB_ESTUDIANTES } from './version-web';

/** El encargado recién queda listo cuando guardó la app entera: la primera vez, con mala señal, tarda. */
const LIMITE_ENCARGADO_MS = 30_000;

const puede = WEB_ESTUDIANTES && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const situacionDeAvisos = (): SituacionAvisos => (WEB_ESTUDIANTES
  ? situacionAvisos({ ...INSTALACION, computadora: ES_COMPUTADORA, puede, permiso: puede ? Notification.permission : 'default' })
  : 'no_puede');

const oyentes = new Set<() => void>();
/** Se activaron o se bloquearon: las pantallas que ya están abiertas lo vuelven a mirar. */
export function alCambiarAvisos(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

/**
 * La versión nueva del encargado espera a que se cierre la app, y recargar no alcanza. El que estaba puede ser uno que
 * no sabe mostrar notificaciones: las recibiría y no se vería nada. Antes de anotar, que entre el nuevo.
 */
async function encargadoAlDia(): Promise<ServiceWorkerRegistration> {
  const encargado = await navigator.serviceWorker.ready;
  await encargado.update().catch(() => {});
  const nuevo = encargado.installing ?? encargado.waiting;
  if (nuevo) {
    await new Promise<void>((bien, mal) => {
      const mirar = () => {
        if (nuevo.state === 'installed') nuevo.postMessage('ceq.entrar');
        else if (nuevo.state === 'activated') bien();
        else if (nuevo.state === 'redundant') mal(new Error('La versión nueva no pudo entrar'));
      };
      nuevo.addEventListener('statechange', mirar);
      mirar();
    });
  }
  return encargado;
}

/** Se terminó la sesión sin pasar por "Cerrar sesión" (salió en la app, o la cerró el servidor): se suelta solo acá. */
let soltando: Promise<unknown> = Promise.resolve();
export function soltarNavegador(): void {
  if (puede) soltando = soltar().catch(() => {});
}
/** Deja de recibir y cierra las que quedaron a la vista, que son de esa persona. No necesita al servidor. */
async function soltar(): Promise<{ endpoint: string | null; suelto: boolean }> {
  const encargado = await navigator.serviceWorker.getRegistration();
  for (const n of (await encargado?.getNotifications?.()) ?? []) n.close();
  const anotado = await encargado?.pushManager.getSubscription();
  return { endpoint: anotado?.endpoint ?? null, suelto: anotado ? await anotado.unsubscribe().catch(() => false) : true };
}

let enCurso: Promise<EstadoRegistro> | null = null;
/**
 * Deja este navegador anotado a nombre de la cuenta abierta. Con `pedirPermiso` sale el cartel del navegador: hay que
 * llamarla directo desde el toque en un botón, sin esperar nada antes, o Safari no lo muestra.
 */
export async function anotarNavegador({ pedirPermiso }: { pedirPermiso: boolean }): Promise<EstadoRegistro> {
  if (pedirPermiso && situacionDeAvisos() === 'sin_activar') {
    await Notification.requestPermission();
    oyentes.forEach((f) => f());
  }
  const situacion = situacionDeAvisos();
  if (situacion === 'sin_activar' || situacion === 'bloqueados') return 'sin_permiso';
  if (situacion !== 'activos') return 'no_disponible';
  // De a una, y sin reusar la anterior: pudo salir con la sesión de antes.
  const anterior = enCurso;
  const esta: Promise<EstadoRegistro> = (async () => {
    await anterior;
    return anotar().catch(() => 'error' as const);
  })().finally(() => { if (enCurso === esta) enCurso = null; });
  return (enCurso = esta);
}

async function anotar(): Promise<EstadoRegistro> {
  const { data: publica, error: sinClave } = await supabase.rpc('clave_web_publica');
  if (sinClave || !publica) return 'error';
  // Si recién se cerró otra sesión, que termine de soltarse: si no, se llevaría lo que se anota ahora.
  await soltando;
  let anotado = await (await conLimite(navigator.serviceWorker.ready, LIMITE_ENCARGADO_MS)).pushManager.getSubscription();
  // Si el CEQ cambió la clave, lo anotado con la anterior ya no recibe nada.
  if (anotado && !mismaClave(anotado.options.applicationServerKey, publica)) {
    await anotado.unsubscribe();
    anotado = null;
  }
  // Si ya estaba anotado, el encargado sabe mostrarlas: la versión nueva entra como siempre, al cerrar la app.
  anotado ??= await (await conLimite(encargadoAlDia(), LIMITE_ENCARGADO_MS)).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publica });
  const { endpoint, keys } = anotado.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return 'error';
  const { data: porLaApp, error } = await supabase.rpc('registrar_navegador', {
    p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_plataforma: INSTALACION.iphone ? 'iphone' : 'android',
  });
  if (error) return 'error';
  return porLaApp ? 'por_la_app' : 'activo';
}

/** Al cerrar la sesión: alcanza con que lo sepa el servidor o el navegador. Si ninguno de los dos, la sesión no se cierra. */
export async function olvidarNavegador(miCuenta: Cuenta): Promise<void> {
  if (!puede) return;
  // Si justo se estaba anotando, que termine antes: si no, quedaría anotado después de salir.
  if (enCurso) await conLimite(enCurso, 5000).catch(() => {});
  const { endpoint, suelto } = await soltar();
  if (!endpoint) return;
  const { error } = await conCuenta(miCuenta).rpc('quitar_navegador', { p_endpoint: endpoint });
  if (error && !suelto) throw error;
}

/* ------------------------------------------------------- la que se tocó */

type Tocada = { ruta: unknown; carrera: unknown };
let alTocar: ((t: Tocada) => void) | null = null;
/** Se tocó antes de que la app pudiera abrir pantallas (arrancando, con el PIN, sin sesión): espera acá. */
let esperando: Tocada | null = null;
const recibir = (t: Tocada) => (alTocar ? alTocar(t) : void (esperando = t));

if (WEB_ESTUDIANTES) {
  // La app se abrió tocando una notificación: viene en la dirección, y se saca para que recargar no la abra otra vez.
  const { tocada, resto } = avisoDeLaDireccion(window.location.search);
  if (tocada) {
    esperando = tocada;
    window.history.replaceState(window.history.state, '', window.location.pathname + resto + window.location.hash);
  }
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    if (e.data?.tipo === 'ceq.notificacion') recibir({ ruta: e.data.ruta, carrera: e.data.carrera });
  });
}

export function alTocarAviso(f: (ruta: unknown, carrera: unknown) => void): () => void {
  alTocar = (t) => f(t.ruta, t.carrera);
  if (esperando) {
    const t = esperando;
    esperando = null;
    alTocar(t);
  }
  return () => { alTocar = null; };
}
