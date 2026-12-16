/**
 * Copia de cómo estaban las notas y la asistencia de una materia cuando se
 * guardó la firma, para poder deshacer los cambios de después. Queda en el
 * celular (separada por usuario, se borra al cerrar sesión), así el botón
 * Deshacer sigue ahí aunque se salga de la app.
 */
import { borrarParcial, guardarAsistencia, guardarParcial } from './academico';
import { guardarCache, leerCache } from './cache';
import type { CopiaFirma, PlanDeshacer } from '../lib/deshacer-firma';

const clave = (materiaId: string) => `deshacer-firma:${materiaId}`;
// También en memoria: en modo demo (y si el celular no deja guardar) dura mientras la app está abierta.
const enMemoria = new Map<string, CopiaFirma | null>();

export async function leerCopiaFirma(materiaId: string): Promise<CopiaFirma | null> {
  if (enMemoria.has(materiaId)) return enMemoria.get(materiaId) ?? null;
  const guardada = await leerCache<CopiaFirma | null>(clave(materiaId));
  return guardada?.valor ?? null;
}

export async function guardarCopiaFirma(materiaId: string, copia: CopiaFirma): Promise<void> {
  enMemoria.set(materiaId, copia);
  await guardarCache(clave(materiaId), copia);
}

export async function borrarCopiaFirma(materiaId: string): Promise<void> {
  enMemoria.set(materiaId, null);
  await guardarCache(clave(materiaId), null);
}

/** Vuelve a poner las notas y la asistencia de la copia. */
export async function aplicarDeshacer(materiaId: string, plan: PlanDeshacer): Promise<void> {
  if (!plan.deshacible) throw new Error('Este cambio incluye tu Recu o tu Regu: para deshacerlo, editá esa evaluación.');
  for (const e of plan.restaurar) {
    await guardarParcial(materiaId, e.id, {
      nombre: e.nombre, componente: e.componente, ponderacion: e.ponderacion, porcentaje: e.porcentaje,
      puntaje_obtenido: e.puntaje_obtenido, puntaje_total: e.puntaje_total, rendida: e.rendida, falto: !!e.falto, fecha: e.fecha,
    }, null, false);
  }
  for (const id of plan.borrar) await borrarParcial(materiaId, id, false);
  for (const a of plan.asistencias) await guardarAsistencia(materiaId, a.componente, a.valor);
}
