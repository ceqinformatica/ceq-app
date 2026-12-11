/**
 * Mensajes al entrar o crear la cuenta con correo, en castellano. Supabase los
 * devuelve en inglés; los que no se reconocen pasan por `textoError`, que traduce
 * los de red y los técnicos. Sin dependencias de Supabase, para probarlo.
 */
import { esErrorDeRed, SIN_CONEXION, textoError } from './errores.ts';

export const CORREO_SIN_CONFIRMAR = 'Confirmá tu correo antes de entrar. Revisá tu bandeja y la carpeta de spam.';

const GENERICO = 'No se pudo completar. Probá de nuevo.';
const CONTACTO = 'informatica@ceq-una.com';

export function traducirErrorAcceso(msg: string): string {
  const m = msg.toLowerCase();
  if (esErrorDeRed(msg)) return SIN_CONEXION;
  if (m.includes('invalid login') || m.includes('invalid credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return CORREO_SIN_CONFIRMAR;
  if (m.includes('already registered') || m.includes('already exists')) return 'Ese correo ya tiene una cuenta.';
  const segundos = /after (\d+) seconds?/.exec(m)?.[1];
  if (segundos) return `Por seguridad, esperá ${segundos} segundos y probá de nuevo.`;
  if (m.includes('rate limit') || m.includes('too many requests') || m.includes('for security purposes'))
    return 'Hiciste muchos intentos seguidos. Esperá un rato y probá de nuevo.';
  if (m.includes('should be different')) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  const largo = /password.*at least (\d+) characters?/.exec(m)?.[1];
  if (largo) return `La contraseña debe tener al menos ${largo} caracteres.`;
  if (m.includes('weak password') || m.includes('weak_password') || m.includes('password should') || m.includes('password must'))
    return 'La contraseña es muy débil. Probá con una más larga que combine letras y números.';
  if (m.includes('error sending') || m.includes('sending confirmation') || m.includes('sending magic link') || m.includes('sending recovery'))
    return `No pudimos mandar el correo. Probá de nuevo en un rato o escribí a ${CONTACTO}.`;
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return `Por ahora no se pueden crear cuentas nuevas. Escribí a ${CONTACTO}.`;
  if (m.includes('invalid email') || m.includes('unable to validate email') || m.includes('email address') && m.includes('invalid'))
    return 'Revisá el correo: no parece válido.';
  if (m.includes('user not found')) return 'No encontramos una cuenta con ese correo.';
  // Supabase Auth responde siempre en inglés: lo que no se reconoce no se muestra crudo.
  const t = textoError(msg, GENERICO);
  return t === msg.trim() ? GENERICO : t;
}
