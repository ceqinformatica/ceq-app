/** Lo que ve el estudiante de sus propias sugerencias al CEQ. */
export type EstadoSugerencia = 'recibida' | 'en_revision' | 'respondida';

export const TEXTO_ESTADO_SUGERENCIA: Record<EstadoSugerencia, string> = {
  recibida: 'Recibida',
  en_revision: 'En revisión',
  respondida: 'Respondida',
};

type ConEstado = { estado: EstadoSugerencia; respuesta: string | null; created_at: string };

/** Las más nuevas primero. */
export function ordenarSugerencias<T extends ConEstado>(lista: T[]): T[] {
  return [...lista].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Cuántas tienen respuesta escrita del CEQ. */
export function respondidas(lista: ConEstado[]): number {
  return lista.filter((x) => x.estado === 'respondida' && (x.respuesta ?? '').trim() !== '').length;
}

/** Texto de la tarjeta "¿Qué podemos mejorar?" según lo que ya mandó. */
export function detalleSugerencias(lista: ConEstado[]): string {
  if (!lista.length) return 'Mandale tu sugerencia o reclamo al CEQ.';
  const r = respondidas(lista);
  if (r) return `El CEQ respondió ${r === 1 ? '1 de tus sugerencias' : `${r} de tus sugerencias`}.`;
  return lista.length === 1 ? 'Tu sugerencia está en manos del CEQ.' : `Tus ${lista.length} sugerencias están en manos del CEQ.`;
}
