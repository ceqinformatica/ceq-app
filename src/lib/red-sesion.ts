/**
 * Reglas puras para los pedidos a Supabase cuando la red anda mal (sin React
 * Native, para probarlas con node --test). Las usa el `fetch` de `supabase.ts`.
 */

/**
 * Cuánto se espera la renovación de la sesión. Con señal que no responde el
 * pedido no termina nunca, y la biblioteca de Supabase deja esperando a todos
 * los demás. Cortarlo es seguro: el servidor acepta otra vez el mismo token de
 * renovación si el nuevo no llegó a usarse.
 */
export const LIMITE_RENOVACION_MS = 15000;

/** ¿Es el pedido que renueva la sesión? */
export function esRenovacionDeSesion(url: string): boolean {
  return /\/auth\/v1\/token\?(?:.*&)?grant_type=refresh_token(?:&|$)/.test(url);
}

/**
 * ¿Este pedido de datos sale sin la sesión, aunque hay una abierta? Pasa cuando la
 * sesión guardada venció y todavía no se pudo renovar: la biblioteca manda la clave
 * pública, y el servidor contesta como a un desconocido ("sin permiso" o vacío).
 * No hay que tomar esa respuesta como los datos del estudiante.
 */
export function saleSinSesion(url: string, autorizacion: string | null | undefined, clavePublica: string, haySesion: boolean): boolean {
  if (!haySesion || !/\/(?:rest|storage|functions)\/v1\//.test(url)) return false;
  return !autorizacion || autorizacion === `Bearer ${clavePublica}`;
}

/** ¿Es un pedido a la base? (Con `esEscritura` en falso, uno que solo lee.) */
export const esLecturaDeDatos = (url: string) => /\/rest\/v1\//.test(url);

function datoDelToken(token: string | null | undefined, cual: 'sub' | 'session_id'): string | null {
  try {
    const dato = (JSON.parse(atob((token ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>)[cual];
    return typeof dato === 'string' ? dato : null;
  } catch {
    return null;
  }
}
/** De quién es la sesión con la que sale el pedido (el `sub` del token). null si no se puede leer. */
export const cuentaDelToken = (autorizacion: string | null | undefined) => datoDelToken(autorizacion, 'sub');
/** Qué sesión es. Renovarla la conserva; confirmar la contraseña abre otra de la misma cuenta. */
export const sesionDelToken = (token: string | null | undefined) => datoDelToken(token, 'session_id');

/**
 * La barrera de los guardados: por qué este no puede salir, o null si puede. `empezo`: la cuenta con la que
 * empezó (null: nadie la puso). Se mira también el token, que es con lo que decide el servidor.
 */
export function motivoParaNoGuardar(empezo: string | null, abierta: string | null, autorizacion: string | null | undefined): string | null {
  if (!empezo) return 'Este guardado no dice de qué cuenta es: usá conCuenta.';
  const delToken = cuentaDelToken(autorizacion);
  if (empezo !== abierta || (delToken !== null && delToken !== empezo)) return 'Se cambió de cuenta antes de terminar de guardar.';
  return null;
}
