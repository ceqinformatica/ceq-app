/**
 * Panel: qué materias del plan 2018 ya revisó algún admin (tabla
 * revision_materias). La comparten todos los admins: solo ellos la leen y la
 * escriben (RLS con es_admin()). Quién y cuándo los pone la base.
 */
import { lanzar } from '../lib/errores';
import type { MarcaRevision } from '../lib/revision-materias';
import { supabase } from '../lib/supabase';
import { db, esperar, MODO_DEMO, UID_DEMO } from './demo';

/** En modo demo las marcas viven en memoria. */
const demo = new Map<string, MarcaRevision>();

export async function cargarRevisiones(): Promise<Map<string, MarcaRevision>> {
  if (MODO_DEMO) {
    await esperar();
    return new Map(demo);
  }
  const r = await supabase.from('revision_materias').select('materia_id, revisada_por, revisada_en');
  lanzar(r.error);
  const filas = r.data ?? [];
  const ids = [...new Set(filas.map((f) => f.revisada_por).filter((x): x is string => !!x))];
  // El nombre de quien la marcó (un admin ve todos los perfiles). Sin nombre igual se muestra la marca.
  const nombres = new Map<string, string | null>();
  if (ids.length) {
    const p = await supabase.from('perfiles').select('id, nombre').in('id', ids);
    if (!p.error) for (const x of p.data ?? []) nombres.set(x.id, x.nombre);
  }
  return new Map(filas.map((f) => [f.materia_id, { materiaId: f.materia_id, porId: f.revisada_por, porNombre: f.revisada_por ? nombres.get(f.revisada_por) ?? null : null, en: f.revisada_en }]));
}

/** Marca como revisadas (si otro admin ya la marcó, queda su marca). */
export async function marcarRevisadas(ids: string[]): Promise<void> {
  if (!ids.length) return;
  if (MODO_DEMO) {
    await esperar(80);
    const en = new Date().toISOString();
    for (const id of ids) if (!demo.has(id)) demo.set(id, { materiaId: id, porId: UID_DEMO, porNombre: db.perfil.nombre, en });
    return;
  }
  const r = await supabase.from('revision_materias').upsert(ids.map((materia_id) => ({ materia_id })), { onConflict: 'materia_id', ignoreDuplicates: true });
  lanzar(r.error);
}

export async function desmarcarRevisada(id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(80);
    demo.delete(id);
    return;
  }
  const r = await supabase.from('revision_materias').delete().eq('materia_id', id);
  lanzar(r.error);
}
