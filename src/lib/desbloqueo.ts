/**
 * Con qué se abre la app cuando está bloqueada (además del PIN propio).
 *
 * - 'biometria': la huella o el rostro que el sistema le presta a la app.
 * - 'pantalla': el PIN, patrón o contraseña del dispositivo. Es para los que no
 *   le prestan huella ni rostro a las apps: por ejemplo, las tablets que
 *   reconocen la cara solo para su propia pantalla.
 */
export type ModoDesbloqueo = 'biometria' | 'pantalla';

/** Lo que el dispositivo ofrece en este momento. */
export interface OpcionesDispositivo {
  /** Hay huella o rostro registrados y las apps los pueden usar. */
  disponible: boolean;
  /** Tiene PIN, patrón o contraseña de pantalla. */
  bloqueoPantalla: boolean;
}

/** '1' es lo que se guardaba siempre: así nadie que ya usa la huella nota el cambio. */
const GUARDADO: Record<ModoDesbloqueo, string> = { biometria: '1', pantalla: 'pantalla' };

export const valorModo = (modo: ModoDesbloqueo): string => GUARDADO[modo];

export function modoGuardado(valor: string | null | undefined): ModoDesbloqueo | null {
  if (valor === GUARDADO.biometria) return 'biometria';
  if (valor === GUARDADO.pantalla) return 'pantalla';
  return null;
}

/** Qué se puede activar en Mi perfil: primero la biometría; si no hay, el bloqueo de pantalla. */
export function modoParaActivar(d: OpcionesDispositivo): ModoDesbloqueo | null {
  if (d.disponible) return 'biometria';
  return d.bloqueoPantalla ? 'pantalla' : null;
}

/**
 * Qué se ofrece en la pantalla de bloqueo.
 * `usar`: se muestra el botón de la huella, el rostro o el bloqueo de pantalla.
 * `perdido`: era la única forma de entrar y el dispositivo ya no la tiene, así
 * que se ofrece confirmar la cuenta.
 */
export function metodoAlAbrir(modo: ModoDesbloqueo | null, d: OpcionesDispositivo, conPin: boolean): { usar: boolean; perdido: boolean } {
  if (!modo) return { usar: false, perdido: false };
  const sirve = d.disponible || (modo === 'pantalla' && d.bloqueoPantalla);
  return { usar: sirve || !conPin, perdido: !sirve && !conPin };
}
