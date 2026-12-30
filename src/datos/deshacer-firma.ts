/**
 * Copia de cómo estaban las notas y la asistencia de una materia cuando se
 * guardó la firma, para poder deshacer los cambios de después. Queda en el
 * celular (separada por usuario, se borra al cerrar sesión), así el botón
 * Deshacer sigue ahí aunque se salga de la app.
 */
import { borrarParcial, guardarAsistencia, guardarParcial } from './academico';
import { esDeEstaCuenta, exigirCuenta, guardarCache, leerCache, selloDeAhora, usuarioCache, type Sello } from './cache';
import type { CopiaFirma, PlanDeshacer } from '../lib/deshacer-firma';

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

/** `sello`: tomado al empezar. Si en el medio se cambió de cuenta, la copia no queda en la nueva. */
export async function guardarCopiaFirma(materiaId: string, copia: CopiaFirma, sello: Sello): Promise<void> {
  if (!esDeEstaCuenta(sello)) return;
  enMemoria.set(claveMemoria(materiaId), copia);
  await guardarCache(clave(materiaId), copia, selloDeAhora(sello));
}

export async function borrarCopiaFirma(materiaId: string, sello: Sello): Promise<void> {
  if (!esDeEstaCuenta(sello)) return;
  enMemoria.set(claveMemoria(materiaId), null);
  await guardarCache(clave(materiaId), null, selloDeAhora(sello));
}

/** Vuelve a poner las notas y la asistencia de la copia. */
export async function aplicarDeshacer(materiaId: string, plan: PlanDeshacer, sello: Sello): Promise<void> {
  if (!plan.deshacible) throw new Error('Este cambio incluye tu Recu o tu Regu: para deshacerlo, editá esa evaluación.');
  // Primero se borran las nuevas, así no se pasa del tope de evaluaciones al restaurar.
  for (const id of plan.borrar) {
    exigirCuenta(sello);
    await borrarParcial(materiaId, id, false);
  }
  for (const e of plan.restaurar) {
    exigirCuenta(sello);
    await guardarParcial(materiaId, e.id, {
      nombre: e.nombre, componente: e.componente, ponderacion: e.ponderacion, porcentaje: e.porcentaje,
      puntaje_obtenido: e.puntaje_obtenido, puntaje_total: e.puntaje_total, rendida: e.rendida, falto: !!e.falto, fecha: e.fecha,
    }, null, false);
  }
  for (const a of plan.asistencias) {
    exigirCuenta(sello);
    await guardarAsistencia(materiaId, a.componente, a.valor);
  }
}
