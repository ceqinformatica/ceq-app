/**
 * Reglas puras de la versión web para estudiantes (la que se abre desde el iPhone), sin React Native ni navegador,
 * para probarlas con node --test. Lo que toca el navegador está en `almacen-web.ts` y `app-web.web.ts`.
 */

/** Un iPhone o iPad. (iPadOS se presenta como una Mac: se lo reconoce porque se toca con los dedos.) */
export const esIphone = (agente: string, dedos = 0): boolean => /iPhone|iPod|iPad/.test(agente) || (/Macintosh/.test(agente) && dedos > 1);

/**
 * Apps que abren los enlaces en un navegador propio. Ahí Google no deja iniciar sesión y no se puede agregar la
 * página a la pantalla de inicio: hay que pasar a Safari.
 */
export function navegadorDeOtraApp(agente: string): string | null {
  if (/Instagram/i.test(agente)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB|MessengerForiOS/i.test(agente)) return 'Facebook';
  if (/TikTok|musical_ly|BytedanceWebview/i.test(agente)) return 'TikTok';
  if (/Snapchat/i.test(agente)) return 'Snapchat';
  if (/LinkedInApp/i.test(agente)) return 'LinkedIn';
  return null;
}

/* --------------------------------------------------- lo que queda guardado */

/** La mitad secreta de un pedido de enlace (PKCE). Sola no abre nada, y la pestaña que abre el correo la necesita. */
const esMitadDeEnlace = (clave: string) => clave.endsWith('-code-verifier');

/**
 * Dónde va cada dato: en una computadora donde no se pidió mantener la sesión, en la memoria de la pestaña. Cerrarla no
 * alcanza para borrarla: ver `pestanaReabierta`.
 */
export const vaEnLaPestana = (clave: string, temporal: boolean): boolean => temporal && !esMitadDeEnlace(clave);

/** Cuánto puede pasar entre salir de la página y empezar a cargarla otra vez para que sea una recarga. */
const MARGEN_RECARGA_MS = 5000;
/**
 * ¿La pestaña volvió después de cerrarse? Chrome y Firefox devuelven su memoria al reabrirla (Ctrl+Shift+T) o al
 * restaurar las ventanas, y en una computadora compartida la reabre otra persona. `salida` es la hora en que se dejó la
 * página y `carga` la hora en que empezó a cargarse: en una recarga son casi la misma (la salida puede ser un poco
 * después, si la red tarda). Sin hora de salida (se cortó la luz, se cerró de golpe) cuenta como cerrada.
 */
export function pestanaReabierta(salida: string | null, carga: number): boolean {
  const hora = Number(salida);
  if (!salida || !Number.isFinite(hora)) return true;
  const paso = carga - hora;
  return paso > MARGEN_RECARGA_MS || paso < -60_000;
}

/** Lo de un PIN: el PIN, sus intentos y la marca de que hay uno (ver pinGuardado). */
const esDePin = (clave: string) => /^(ceq\.conPin\.)?ceq_pin/.test(clave);

/**
 * Qué se borra del navegador al cerrar la sesión: todo lo de la app, menos el tema elegido, que no es de nadie.
 * El PIN de esta cuenta se conserva solo si se cerró desde la pantalla de bloqueo: si no, cualquiera con el teléfono
 * en la mano se lo sacaba saliendo y volviendo a entrar. El de otra cuenta no se toca nunca, por lo mismo.
 */
export function clavesParaBorrar(claves: readonly string[], { pinDe, conservarPin }: { pinDe: string | null; conservarPin: boolean }): string[] {
  return claves.filter((k) => {
    if (k === 'ceq.tema') return false;
    if (esDePin(k)) return !conservarPin && pinDe != null && k.endsWith(`.${pinDe}`);
    return k.startsWith('ceq') || k.startsWith('sb-');
  });
}

/**
 * Supabase avisa a todas las pestañas cuando una entra o sale. Con la sesión guardada en cada pestaña, un aviso de
 * otra no vale acá: solo cuenta lo que esta tiene guardado. `guardada` es la cuenta que tiene ahora, o null.
 */
export const avisoDeOtraPestana = (evento: string, uidAviso: string | null, guardada: string | null): boolean =>
  evento === 'SIGNED_OUT' ? guardada != null : uidAviso != null && uidAviso !== guardada;

/* ------------------------------------- enlaces que se abren en otro lado */

/**
 * El enlace del correo solo sirve en el navegador que lo pidió, y en el iPhone eso falla seguido: Gmail lo abre en su
 * propio navegador, y la app de la pantalla de inicio no comparte nada con Safari. En esos casos se muestra un código
 * para copiar, que se pega donde se pidió. Es el mismo dato que trae el enlace: sin lo que quedó guardado allá no abre nada.
 */
export const codigoParaPegar = (code: string, flujo: string | null | undefined): string => (flujo ? `${code}.${flujo}` : code);

/** Lo que se pegó: el código, o el enlace entero de la página. null si no es ninguno de los dos. */
export function leerCodigoPegado(texto: string): { code: string; flujo: string | null } | null {
  const limpio = texto.trim();
  const param = (n: string) => new RegExp(`[?&]${n}=([^&#\\s]+)`).exec(limpio)?.[1] ?? null;
  const [code, flujo] = param('code') ? [param('code')!, param('sb_flow_id')] : limpio.split('.');
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(code ?? '')) return null;
  if (flujo && !/^[A-Za-z0-9_-]{8,128}$/.test(flujo)) return null;
  return { code, flujo: flujo || null };
}

/** El error de Supabase cuando este navegador no fue el que pidió el enlace. (El enlace no se gasta.) */
export const pedidoEnOtroNavegador = (error: string | null | undefined): boolean => /code verifier not found/i.test(error ?? '');

/* ---------------------------------------------------------- notificaciones */

/** Cómo están las notificaciones en este navegador. Solo con 'activos' llegan; solo con 'sin_activar' sirve el botón. */
export type SituacionAvisos = 'activos' | 'sin_activar' | 'bloqueados' | 'falta_inicio' | 'otra_app' | 'computadora' | 'no_puede';

export function situacionAvisos(n: { computadora: boolean; iphone: boolean; enInicio: boolean; dentroDe: string | null; puede: boolean; permiso: string }): SituacionAvisos {
  // En una computadora la sesión es de paso, y puede ser de la facultad: los recordatorios de una persona no van ahí.
  if (n.computadora) return 'computadora';
  if (n.dentroDe) return 'otra_app';
  // El iPhone solo deja a una página que está en la pantalla de inicio.
  if (n.iphone && !n.enInicio) return 'falta_inicio';
  if (!n.puede) return 'no_puede';
  return n.permiso === 'granted' ? 'activos' : n.permiso === 'denied' ? 'bloqueados' : 'sin_activar';
}

/** Qué se le dice a la persona. Con 'activos' no hace falta decir nada. */
export function textoAvisos(situacion: SituacionAvisos, iphone: boolean): string {
  switch (situacion) {
    case 'activos': return '';
    case 'sin_activar': return 'Todavía no activaste las notificaciones en este celular.';
    case 'bloqueados': return iphone
      ? 'Portal FCQ tiene las notificaciones apagadas en este iPhone. Prendelas en Ajustes, Notificaciones, Portal FCQ.'
      : 'Este navegador tiene apagadas las notificaciones de Portal FCQ. Prendelas en los permisos de la página: se abren tocando el ícono que está al lado de la dirección.';
    case 'falta_inicio': return 'En el iPhone, las notificaciones llegan solo si agregás Portal FCQ a tu pantalla de inicio. Abrila desde ahí y activalas en Perfil.';
    case 'otra_app': return `Para recibir notificaciones, abrí Portal FCQ en ${iphone ? 'Safari' : 'Chrome'}.`;
    case 'computadora': return 'En una computadora no llegan notificaciones. Activalas desde tu celular. Lo que guardes lo ves en tu Agenda y en Inicio.';
    case 'no_puede': return iphone
      ? 'Para recibir notificaciones, tu iPhone necesita iOS 16.4 o más nuevo. Lo que guardes lo ves en tu Agenda y en Inicio.'
      : 'Este navegador no puede recibir notificaciones: probá con Chrome. Lo que guardes lo ves en tu Agenda y en Inicio.';
  }
}

/** ¿Este navegador se anotó con esta clave? (`guardada` es lo que devuelve el navegador; algunos no lo dicen.) */
export function mismaClave(guardada: ArrayBuffer | null | undefined, publica: string): boolean {
  if (!guardada) return true;
  const texto = btoa(String.fromCharCode(...new Uint8Array(guardada))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return texto === publica;
}

/** La notificación que abrió la app, si vino en la dirección (`?notificacion=/agenda&carrera=…`), y lo que queda sin eso. */
export function avisoDeLaDireccion(busqueda: string): { tocada: { ruta: string; carrera: string | null } | null; resto: string } {
  const p = new URLSearchParams(busqueda);
  const ruta = p.get('notificacion');
  if (!ruta) return { tocada: null, resto: busqueda };
  const carrera = p.get('carrera');
  p.delete('notificacion');
  p.delete('carrera');
  const resto = p.toString();
  return { tocada: { ruta, carrera }, resto: resto ? `?${resto}` : '' };
}

/* ------------------------------------------------------------------ textos */

/** Al guardar algo con aviso, cuando en este navegador no va a llegar. Puede llegarle a otro lado: no se afirma que no llega. */
export function textoSinAvisos(situacion: SituacionAvisos, iphone: boolean): string {
  if (situacion === 'computadora') return 'El aviso te llega al celular donde tengas activadas las notificaciones.';
  if (situacion === 'falta_inicio') return 'El aviso te llega si abrís Portal FCQ desde tu pantalla de inicio y ahí activás las notificaciones.';
  const aca = 'En esta página no están activadas las notificaciones: mirá en Perfil cómo activarlas.';
  // En Android la misma cuenta puede tener la app.
  return iphone ? aca : `${aca} Si tenés la app, el aviso te llega por ahí.`;
}

/** Los pasos del recorrido que prometen algo que la web no tiene, o que recién llega si se activa. Si el CEQ los reescribió en el panel, van como los dejó. */
export function pasoParaLaWeb<T extends { id: string; texto: string }>(paso: T): T {
  if (paso.id === 'agenda') return { ...paso, texto: paso.texto.replace('Te avisamos antes de cada fecha, y acá también está', 'Acá también está') };
  if (paso.id === 'perfil') return { ...paso, texto: paso.texto.replace('activar el desbloqueo con huella, manejar las notificaciones', 'activar las notificaciones, ponerle un PIN a la app') };
  return paso;
}
