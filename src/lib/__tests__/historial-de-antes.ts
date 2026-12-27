import type { MensajeGuardado } from '../historial-curie.ts';

/** Cómo se guardaba la conversación única, antes del historial: la lista de mensajes sola. La app ya no lo escribe, solo lo lee. */
export const textoHistorial = (mensajes: MensajeGuardado[]): string => JSON.stringify(mensajes);
