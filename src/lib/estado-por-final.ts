/**
 * Qué le pasa a la materia cuando cambian sus finales. Es la misma regla que
 * `recalcular_final` en la base (migración 20261211040000); la usa el modo demo.
 * - Con algún final aprobado (nota ≥ 2, no de una cursada anterior): aprobada con
 *   la mejor nota, recordando el estado de antes (y la nota, si estaba aprobada a mano).
 * - Sin ninguno: vuelve a ese estado; si no había registro, la fila se quita (null).
 */
export type EstadoAntesFinal = 'cursando' | 'firmada' | 'pendiente' | 'sin_registro' | 'aprobada';

export type FilaEstado = {
  estado: string;
  nota_final: number | null;
  nota_desde_final?: boolean;
  estado_antes_final?: EstadoAntesFinal | null;
  nota_antes_final?: number | null;
};

/** Nota a mano que vuelve: entera de 2 a 5; una vieja con decimales se redondea desde 0,5 (Art. 58). */
export function notaQueVuelve(nota: number | null | undefined): number | null {
  if (nota == null || nota < 2) return null;
  return Math.min(5, Math.floor(nota + 0.5));
}

export function estadoPorFinal(fila: FilaEstado | null, notasFinales: number[]): FilaEstado | null {
  const mejor = Math.max(0, ...notasFinales);
  if (mejor >= 2) {
    if (!fila) return { estado: 'aprobada', nota_final: mejor, nota_desde_final: true, estado_antes_final: 'sin_registro', nota_antes_final: null };
    if (fila.nota_desde_final) return { ...fila, estado: 'aprobada', nota_final: mejor };
    const aMano = fila.estado === 'aprobada';
    return {
      ...fila,
      estado: 'aprobada',
      nota_final: mejor,
      nota_desde_final: true,
      estado_antes_final: aMano ? 'aprobada' : (fila.estado as EstadoAntesFinal),
      nota_antes_final: aMano ? fila.nota_final : null,
    };
  }
  if (!fila || !fila.nota_desde_final) return fila;
  if (fila.estado_antes_final === 'sin_registro') return null;
  const antes = fila.estado_antes_final;
  const estado = antes === 'cursando' || antes === 'pendiente' || antes === 'aprobada' ? antes : 'firmada';
  return {
    ...fila,
    estado,
    nota_final: antes === 'aprobada' ? notaQueVuelve(fila.nota_antes_final) : null,
    nota_desde_final: false,
    estado_antes_final: null,
    nota_antes_final: null,
  };
}
