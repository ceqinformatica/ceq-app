/**
 * Piezas puras de la ficha de una materia (auditoría externa del 16 y 17/12).
 * Sin React ni Supabase, para probarlas con node --test.
 */
import type { EstadoMateria } from './progreso.ts';

/**
 * Espera una promesa hasta `ms` milisegundos. Si no termina, falla con un
 * error de red ("timeout"), que se muestra como "Sin conexión". Ojo: el pedido
 * puede seguir y llegar al servidor después, así que quien la usa tiene que
 * revisar cómo quedó antes de volver a intentarlo.
 */
export function conLimiteDeTiempo<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/**
 * "Deshacer" la recursada se ofrece mientras haya respaldo y la materia esté
 * cursando (semestre normal) o firmada (semestre opuesto con la firma
 * conservada), en cualquier pestaña: no depende de por dónde se navegó.
 */
export function muestraDeshacerRecursada(actual: { puedeDeshacerRecursada?: boolean; estado?: EstadoMateria } | null | undefined): boolean {
  return !!actual?.puedeDeshacerRecursada && (actual.estado === 'cursando' || actual.estado === 'firmada');
}

/**
 * "Parciales y firma" según el estado guardado: una materia pendiente o cursando se ve
 * como tal (así Deshacer y los avisos no cambian al ir y volver de "Final").
 */
export const vistaDeParciales = (estado: EstadoMateria | null | undefined): 'pendiente' | 'cursando' | 'firmada' =>
  estado === 'firmada' || estado === 'aprobada' ? 'firmada' : estado ?? 'pendiente';

/**
 * Qué se pierde al sacar una materia de Aprobada (a Pendiente o a Cursando),
 * dicho antes de confirmar: la nota deja de contar en el promedio y en el
 * avance; si había finales aprobados se borran; con Pendiente también se
 * borra la firma, si había una.
 */
export function textoAlDejarAprobada(p: {
  nuevo: EstadoMateria;
  notaFinal: number | null | undefined;
  finalesAprobados: number;
  conFirma: boolean;
}): string | null {
  if (p.nuevo === 'aprobada') return null;
  const partes: string[] = [];
  partes.push(p.notaFinal != null
    ? `Tu nota ${p.notaFinal} deja de contar en tu promedio y en tu avance de la carrera.`
    : 'La materia deja de contar en tu avance de la carrera.');
  if (p.finalesAprobados > 0) {
    partes.push(p.finalesAprobados === 1
      ? 'Se borra el final aprobado que cargaste; los aplazos se conservan.'
      : 'Se borran los finales aprobados que cargaste; los aplazos se conservan.');
  }
  if (p.nuevo === 'pendiente' && p.conFirma) partes.push('También se borra tu firma (el % y el semestre en que firmaste).');
  if (p.nuevo === 'cursando' && p.conFirma) partes.push('También se borra el semestre en que firmaste.');
  return partes.join(' ');
}

/**
 * Qué parte se ve cuando cambia el estado guardado. Si la persona está en "Final" y la materia pasa a firmada
 * (escribió ahí su porcentaje), se queda en "Final": lo que quería ver es cuánto necesita.
 */
export function vistaAlCambiarEstado(p: { antes: EstadoMateria | 'finales'; estado: EstadoMateria; seminario: boolean; irAFinales: boolean; vieneAPonerNota: boolean }): EstadoMateria | 'finales' {
  if (p.seminario) return p.estado;
  if (p.irAFinales || (p.antes === 'finales' && p.estado === 'firmada')) return 'finales';
  if (p.estado === 'aprobada') return p.vieneAPonerNota ? 'firmada' : 'finales';
  return p.estado;
}
