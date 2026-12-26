/** Lo que ve el estudiante de sus propias sugerencias al CEQ. */
export type EstadoSugerencia = 'recibida' | 'en_revision' | 'respondida';

export const TEXTO_ESTADO_SUGERENCIA: Record<EstadoSugerencia, string> = {
  recibida: 'Recibida',
  en_revision: 'En revisión',
  respondida: 'Respondida',
};

/** El tope diario de la base cuenta juntas las sugerencias y los reportes de Curie. */
export const TOPE_SUGERENCIAS = 'Ya mandaste muchas sugerencias o reportes hoy. Probá de nuevo mañana.';
export const esTopeSugerencias = (mensaje: string | null | undefined) => /ya mandaste muchas sugerencias hoy/i.test(mensaje ?? '');

type ConEstado = { estado: EstadoSugerencia; respuesta: string | null; created_at: string };

/** Las más nuevas primero. */
export function ordenarSugerencias<T extends ConEstado>(lista: T[]): T[] {
  return [...lista].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * La respuesta que ve el estudiante: solo cuando el CEQ la marcó como respondida.
 * Un borrador guardado con "Marcar en revisión" no se muestra.
 */
export function respuestaVisible(x: ConEstado): string | null {
  const r = (x.respuesta ?? '').trim();
  return x.estado === 'respondida' && r ? r : null;
}

/** Cuántas tienen respuesta del CEQ a la vista. */
export function respondidas(lista: ConEstado[]): number {
  return lista.filter((x) => respuestaVisible(x) != null).length;
}

/** Texto de la tarjeta "¿Qué podemos mejorar?" según lo que ya mandó. */
export function detalleSugerencias(lista: ConEstado[]): string {
  if (!lista.length) return 'Mandale tu sugerencia o reclamo al CEQ.';
  const r = respondidas(lista);
  if (r) return r === 1 ? 'El CEQ respondió tu sugerencia.' : `El CEQ respondió ${r} de tus sugerencias.`;
  return lista.length === 1 ? 'Tu sugerencia está en manos del CEQ.' : `Tus ${lista.length} sugerencias están en manos del CEQ.`;
}
