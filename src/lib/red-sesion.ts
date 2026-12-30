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
