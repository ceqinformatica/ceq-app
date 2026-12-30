/**
 * Copia de cómo estaban las notas y la asistencia de una materia cuando se
 * guardó la firma, para poder deshacer los cambios de después. Queda en el
 * celular (separada por usuario, se borra al cerrar sesión), así el botón
 * Deshacer sigue ahí aunque se salga de la app.
 */
import { borrarParcial, guardarAsistencia, guardarParcial } from './academico';
import { guardarCache, leerCache, sellar, usuarioCache } from './cache';
import type { CopiaFirma, PlanDeshacer } from '../lib/deshacer-firma';
import { sigueAbierta, type Cuenta } from '../lib/cuenta-abierta';

const clave = (materiaId: string) => `deshacer-firma:${materiaId}`;
// También en memoria: en modo demo (y si el celular no deja guardar) dura mientras la app está abierta.
// Separada por usuario: si se cambia de cuenta sin cerrar la app no se ve la copia de otra persona.
const enMemoria = new Map<string, CopiaFirma | null>();
const claveMemoria = (materiaId: string) => `${usuarioCache() ?? 'demo'}:${materiaId}`;

/** Al cerrar sesión: no queda nada en memoria de la cuenta anterior. */
export function olvidarCopiasEnMemoria() {
  enMemoria.clear();
}

export async function leerCopiaFirma(materiaId: string): Promise<CopiaFirma | null> {
  if (enMemoria.has(claveMemoria(materiaId))) return enMemoria.get(claveMemoria(materiaId)) ?? null;
  const guardada = await leerCache<CopiaFirma | null>(clave(materiaId));
  return guardada?.valor ?? null;
}

export async function guardarCopiaFirma(miCuenta: Cuenta, materiaId: string, copia: CopiaFirma): Promise<void> {
  if (!sigueAbierta(miCuenta)) return;
  enMemoria.set(claveMemoria(materiaId), copia);
  await guardarCache(clave(materiaId), copia, sellar());
}

export async function borrarCopiaFirma(miCuenta: Cuenta, materiaId: string): Promise<void> {
  if (!sigueAbierta(miCuenta)) return;
  enMemoria.set(claveMemoria(materiaId), null);
  await guardarCache(clave(materiaId), null, sellar());
}

/** Vuelve a poner las notas y la asistencia de la copia. */
export async function aplicarDeshacer(miCuenta: Cuenta, materiaId: string, plan: PlanDeshacer): Promise<void> {
  if (!plan.deshacible) throw new Error('Este cambio incluye tu Recu o tu Regu: para deshacerlo, editá esa evaluación.');
  // Primero se borran las nuevas, así no se pasa del tope de evaluaciones al restaurar.
  for (const id of plan.borrar) await borrarParcial(miCuenta, materiaId, id, false);
  for (const e of plan.restaurar) {
    await guardarParcial(miCuenta, materiaId, e.id, {
      nombre: e.nombre, componente: e.componente, ponderacion: e.ponderacion, porcentaje: e.porcentaje,
      puntaje_obtenido: e.puntaje_obtenido, puntaje_total: e.puntaje_total, rendida: e.rendida, falto: !!e.falto, fecha: e.fecha,
    }, null, false);
  }
  for (const a of plan.asistencias) await guardarAsistencia(miCuenta, materiaId, a.componente, a.valor);
}
