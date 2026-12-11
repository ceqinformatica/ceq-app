/**
 * Mensajes al entrar o crear la cuenta con correo, en castellano. Supabase los
 * devuelve en inglés; los que no se reconocen pasan por `textoError`, que traduce
 * los de red y los técnicos. Sin dependencias de Supabase, para probarlo.
 */
import { textoError } from './errores.ts';

export const CORREO_SIN_CONFIRMAR = 'Confirmá tu correo antes de entrar. Revisá tu bandeja y la carpeta de spam.';

export function traducirErrorAcceso(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return CORREO_SIN_CONFIRMAR;
  if (m.includes('already registered')) return 'Ese correo ya tiene una cuenta.';
  if (m.includes('rate limit') || m.includes('for security purposes') || m.includes('too many requests'))
    return 'Hiciste muchos intentos seguidos. Esperá un minuto y probá de nuevo.';
  if (m.includes('weak password') || m.includes('password should') || m.includes('password must'))
    return 'La contraseña debe tener al menos 6 caracteres.';
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'Revisá el correo: no parece válido.';
  return textoError(msg, 'No se pudo completar. Probá de nuevo.');
}
