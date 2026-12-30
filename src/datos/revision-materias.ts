/**
 * Panel: qué materias del plan 2018 ya revisó algún admin (tabla
 * revision_materias). La comparten todos los admins: solo ellos la leen y la
 * escriben (RLS con es_admin()). Quién y cuándo los pone la base.
 */
import { lanzar } from '../lib/errores';
import type { MarcaRevision } from '../lib/revision-materias';
import { conCuenta, supabase } from '../lib/supabase';
import { db, esperar, MODO_DEMO, UID_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

/** En modo demo las marcas viven en memoria. */
const demo = new Map<string, MarcaRevision>();

/** Las marcas, y si la base ya tiene la validación de la Secretaría (migración 20261221010000). */
export async function cargarRevisiones(): Promise<{ marcas: Map<string, MarcaRevision>; conValidacion: boolean }> {
  if (MODO_DEMO) {
    await esperar();
    return { marcas: new Map(demo), conValidacion: true };
  }
  let conValidacion = true;
  let r = await supabase.from('revision_materias').select('materia_id, revisada_por, revisada_en, validada_por, validada_en');
  if (r.error && /validada_(por|en)/.test(r.error.message)) {
    // Sin la migración nueva todavía: se ven y se marcan las revisadas, sin la validación.
    conValidacion = false;
    r = (await supabase.from('revision_materias').select('materia_id, revisada_por, revisada_en')) as typeof r;
  }
  lanzar(r.error);
  const filas = r.data ?? [];
  const ids = [...new Set(filas.flatMap((f) => [f.revisada_por, f.validada_por]).filter((x): x is string => !!x))];
  // El nombre de quien la marcó (un admin ve todos los perfiles). Sin nombre igual se muestra la marca.
  const nombres = new Map<string, string | null>();
  if (ids.length) {
    const p = await supabase.from('perfiles').select('id, nombre').in('id', ids);
    if (!p.error) for (const x of p.data ?? []) nombres.set(x.id, x.nombre);
  }
  const nombre = (id: string | null | undefined) => (id ? nombres.get(id) ?? null : null);
  const marcas = new Map(filas.map((f): [string, MarcaRevision] => [f.materia_id, {
    materiaId: f.materia_id, porId: f.revisada_por, porNombre: nombre(f.revisada_por), en: f.revisada_en,
    validada: f.validada_en ? { porId: f.validada_por ?? null, porNombre: nombre(f.validada_por), en: f.validada_en } : null,
  }]));
  return { marcas, conValidacion };
}

/**
 * Anota (o quita) que la Secretaría validó la materia. La materia tiene que
 * estar marcada como revisada. Quién y cuándo los pone la base: lo que se
 * manda en validada_en solo dice "sí" (cualquier fecha) o "no" (null).
 */
export async function validarSecretaria(miCuenta: Cuenta, id: string, validada: boolean): Promise<void> {
  if (MODO_DEMO) {
    await esperar(80);
    const m = demo.get(id);
    if (m) demo.set(id, { ...m, validada: validada ? { porId: UID_DEMO, porNombre: db.perfil.nombre, en: new Date().toISOString() } : null });
    return;
  }
  const r = await conCuenta(miCuenta).from('revision_materias').update({ validada_en: validada ? new Date().toISOString() : null }).eq('materia_id', id).select('materia_id');
  lanzar(r.error);
  if (!r.data?.length) throw new Error('Primero marcala como revisada.');
}

/** Marca como revisadas (si otro admin ya la marcó, queda su marca). */
export async function marcarRevisadas(miCuenta: Cuenta, ids: string[]): Promise<void> {
  if (!ids.length) return;
  if (MODO_DEMO) {
    await esperar(80);
    const en = new Date().toISOString();
    for (const id of ids) if (!demo.has(id)) demo.set(id, { materiaId: id, porId: UID_DEMO, porNombre: db.perfil.nombre, en });
    return;
  }
  const r = await conCuenta(miCuenta).from('revision_materias').upsert(ids.map((materia_id) => ({ materia_id })), { onConflict: 'materia_id', ignoreDuplicates: true });
  lanzar(r.error);
}

export async function desmarcarRevisada(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(80);
    demo.delete(id);
    return;
  }
  const r = await conCuenta(miCuenta).from('revision_materias').delete().eq('materia_id', id).select('materia_id');
  lanzar(r.error);
  // La base no deja desmarcar una materia confirmada con la Secretaría (quizás otro admin la confirmó recién).
  if (!r.data?.length) throw new Error('No se pudo desmarcar: puede que otro admin la haya confirmado con la Secretaría. Actualizá la lista.');
}
