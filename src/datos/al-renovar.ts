import { supabase } from '../lib/supabase';
import { MODO_DEMO } from './demo';

/**
 * Avisa cuando Supabase renovó la sesión. Después de un corte es la primera señal
 * de que los pedidos vuelven a salir con la cuenta: hasta ahí, Supabase espera
 * hasta un minuto entre una renovación fallida y la siguiente. Solo escucha.
 */
const oyentes = new Set<() => void>();
let escuchando = false;

export function alRenovarSesion(avisar: () => void): () => void {
  if (!escuchando && !MODO_DEMO) {
    escuchando = true;
    supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'TOKEN_REFRESHED') oyentes.forEach((f) => f());
    });
  }
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}
