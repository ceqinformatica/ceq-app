/**
 * Lista de carreras del estudiante (tabla carreras_estudiante, migración 20261231050000).
 * Mientras esa migración no esté aplicada, la lista queda en una sola carrera (la del perfil) y
 * `disponibleVariasCarreras` dice que no: la app no ofrece agregar otra que después no se podría guardar.
 */
import { conCuenta, supabase } from '../lib/supabase';
import { armarLista, conNombres, type CarreraCargada } from '../lib/mis-carreras';
import type { Perfil } from '../lib/tipos-db';
import { db, idDemo, MODO_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

const demoFilas: { id: string; carrera_id: string; plan_id: string; anio_ingreso: number | null }[] = [];

/** La tabla todavía no existe en la base (migración sin aplicar). */
const sinTabla = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /carreras_estudiante/i.test(e.message ?? '') && /does not exist|schema cache|Could not find/i.test(e.message ?? ''));

export interface MisCarreras { lista: CarreraCargada[]; disponible: boolean }

export async function cargarMisCarreras(perfil: Pick<Perfil, 'carrera_id' | 'plan_id' | 'anio_ingreso'> | null): Promise<MisCarreras> {
  if (MODO_DEMO) {
    return { lista: conNombres(armarLista(perfil, demoFilas), db.carreras, db.planes), disponible: true };
  }
  const { data, error } = await supabase.from('carreras_estudiante').select('*').order('created_at');
  if (error && !sinTabla(error)) throw error;
  const filas = error ? null : data;
  const lista = armarLista(perfil, filas);
  if (lista.length === 0) return { lista, disponible: !error };
  const carreras = await supabase.from('carreras').select('id, nombre').in('id', [...new Set(lista.map((c) => c.carreraId))]);
  const planes = await supabase.from('planes').select('id, nombre').in('id', lista.map((c) => c.planId));
  if (carreras.error) throw carreras.error;
  if (planes.error) throw planes.error;
  return { lista: conNombres(lista, carreras.data ?? [], planes.data ?? []), disponible: !error };
}

/**
 * Planes de la lista de carreras, para saber qué clases son tuyas. Vacío si la tabla no existe (cuenta solo
 * el plan a la vista) y null si no se pudo leer. La base solo devuelve las filas de la cuenta con sesión.
 */
export async function planesDeMiLista(): Promise<Set<string> | null> {
  if (MODO_DEMO) return new Set(demoFilas.map((f) => f.plan_id));
  const { data, error } = await supabase.from('carreras_estudiante').select('plan_id');
  if (error) return sinTabla(error) ? new Set() : null;
  return new Set((data ?? []).map((f) => f.plan_id));
}

/**
 * ¿Se puede guardar más de una carrera? (migración aplicada). Solo dice que no si la tabla no existe:
 * un error de conexión se lanza, para no saltear sin querer la pregunta "¿Llevás otra carrera?".
 */
export async function hayVariasCarreras(): Promise<boolean> {
  if (MODO_DEMO) return true;
  const { error } = await supabase.from('carreras_estudiante').select('id').limit(1);
  if (!error) return true;
  if (sinTabla(error)) return false;
  throw error;
}

/**
 * Antes de cambiar de carrera o de agregar otra: la que está a la vista tiene que estar en la lista, o al
 * pasar a otra se perdería el camino de vuelta. Si la tabla no existe no hace nada. Devuelve el error, o null.
 */
export async function asegurarActivaEnLista(miCuenta: Cuenta, uid: string, perfil: Pick<Perfil, 'carrera_id' | 'plan_id' | 'anio_ingreso'> | null): Promise<string | null> {
  if (!perfil?.carrera_id || !perfil.plan_id) return null;
  if (MODO_DEMO) return guardarEnLista(miCuenta, uid, [{ carrera_id: perfil.carrera_id, plan_id: perfil.plan_id, anio_ingreso: perfil.anio_ingreso }]);
  const { data, error } = await supabase.from('carreras_estudiante').select('id').eq('usuario_id', uid).eq('plan_id', perfil.plan_id).maybeSingle();
  if (error) return sinTabla(error) ? null : 'No se pudo revisar tus carreras. Probá de nuevo.';
  if (data) return null;
  return guardarEnLista(miCuenta, uid, [{ carrera_id: perfil.carrera_id, plan_id: perfil.plan_id, anio_ingreso: perfil.anio_ingreso }]);
}

interface Nueva { carrera_id: string; plan_id: string; anio_ingreso: number | null }

/** Agrega carreras a la lista (o actualiza el año si ese plan ya estaba). Devuelve el texto del error, o null. */
export async function guardarEnLista(miCuenta: Cuenta, uid: string, nuevas: Nueva[]): Promise<string | null> {
  if (nuevas.length === 0) return null;
  if (MODO_DEMO) {
    for (const n of nuevas) if (!demoFilas.some((f) => f.plan_id === n.plan_id)) demoFilas.push({ id: idDemo(), ...n });
    return null;
  }
  const { error } = await conCuenta(miCuenta).from('carreras_estudiante').upsert(nuevas.map((n) => ({ usuario_id: uid, ...n })), { onConflict: 'usuario_id,plan_id' });
  if (!error) return null;
  if (sinTabla(error)) return 'Todavía no se puede guardar más de una carrera. Probá más tarde.';
  return /máximo/i.test(error.message) ? error.message : 'No se pudo guardar la carrera. Probá de nuevo.';
}

/** Saca una carrera de la lista (la activa no se puede sacar). Lo cargado en sus materias se conserva. */
export async function quitarDeLista(miCuenta: Cuenta, id: string): Promise<string | null> {
  if (MODO_DEMO) {
    const i = demoFilas.findIndex((f) => f.id === id);
    if (i >= 0) demoFilas.splice(i, 1);
    return null;
  }
  const { error } = await conCuenta(miCuenta).from('carreras_estudiante').delete().eq('id', id);
  return error ? 'No se pudo quitar. Probá de nuevo.' : null;
}

/**
 * Saca de la lista los planes que esta misma alta guardó y que la persona después cambió por otros, para que
 * no quede una carrera que no eligió. Devuelve el error, o null.
 */
export async function descartarDeLista(miCuenta: Cuenta, uid: string, planes: string[]): Promise<string | null> {
  if (planes.length === 0) return null;
  if (MODO_DEMO) {
    for (const p of planes) {
      const i = demoFilas.findIndex((f) => f.plan_id === p);
      if (i >= 0) demoFilas.splice(i, 1);
    }
    return null;
  }
  const { error } = await conCuenta(miCuenta).from('carreras_estudiante').delete().eq('usuario_id', uid).in('plan_id', planes);
  return error ? 'No se pudo guardar la carrera. Probá de nuevo.' : null;
}

/**
 * Cuando "Cambiar carrera o plan" reemplaza la carrera de ahora, la lista la sigue. La base ya lo hace sola al
 * cambiar el perfil (migración 20261231090000), también con la app vieja o si se corta la señal acá: esto
 * solo deja la lista igual si esa migración no está. Es de mejor esfuerzo.
 */
export async function reemplazarEnLista(miCuenta: Cuenta, uid: string, planViejo: string | null, nueva: Nueva): Promise<void> {
  if (MODO_DEMO) {
    const i = demoFilas.findIndex((f) => f.plan_id === planViejo);
    if (i >= 0) demoFilas[i] = { ...demoFilas[i], ...nueva };
    else await guardarEnLista(miCuenta, uid, [nueva]);
    return;
  }
  if (planViejo) {
    const { data } = await supabase.from('carreras_estudiante').select('id, anio_ingreso').eq('usuario_id', uid).eq('plan_id', planViejo).maybeSingle();
    if (data) {
      await conCuenta(miCuenta).from('carreras_estudiante').update({ carrera_id: nueva.carrera_id, plan_id: nueva.plan_id }).eq('id', data.id);
      return;
    }
  }
  await guardarEnLista(miCuenta, uid, [nueva]);
}
