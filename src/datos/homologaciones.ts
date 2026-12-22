/**
 * Homologación de materias: lectura para estudiantes y edición desde el panel.
 * Las escrituras pasan por RLS: solo una cuenta admin puede guardar.
 */
import { supabase } from '../lib/supabase';
import type { HomologacionDb, HomologacionNueva } from '../lib/homologaciones';
import { db, esperar, idDemo, MODO_DEMO } from './demo';
import { lanzar } from '../lib/errores';

/** Lo que ven los estudiantes: solo las publicadas. */
export async function cargarHomologaciones(): Promise<HomologacionDb[]> {
  if (MODO_DEMO) {
    await esperar(150);
    return db.homologaciones.filter((h) => h.publicado);
  }
  const { data, error } = await supabase.from('homologaciones').select('*').eq('publicado', true).order('orden').limit(5000);
  lanzar(error);
  return data ?? [];
}

/** Panel: todas, también las ocultas. */
export async function cargarHomologacionesAdmin(): Promise<HomologacionDb[]> {
  if (MODO_DEMO) {
    await esperar();
    return [...db.homologaciones];
  }
  const { data, error } = await supabase.from('homologaciones').select('*').order('orden').limit(5000);
  lanzar(error);
  return data ?? [];
}

export async function cargarHomologacion(id: string): Promise<HomologacionDb | null> {
  if (MODO_DEMO) {
    await esperar(100);
    return db.homologaciones.find((h) => h.id === id) ?? null;
  }
  const { data, error } = await supabase.from('homologaciones').select('*').eq('id', id).maybeSingle();
  lanzar(error);
  return data;
}

/** Crea (id null) o actualiza. Una fila nueva va al final de su carrera. */
export async function guardarHomologacion(id: string | null, fila: HomologacionNueva, publicado: boolean): Promise<string> {
  const datos = { ...fila, publicado };
  if (MODO_DEMO) {
    await esperar();
    if (id) {
      db.homologaciones = db.homologaciones.map((h) => (h.id === id ? { ...h, ...datos, updated_at: new Date().toISOString() } : h));
      return id;
    }
    const nueva: HomologacionDb = { ...datos, id: idDemo(), clave: null, orden: Math.max(0, ...db.homologaciones.map((h) => h.orden)) + 10, updated_at: new Date().toISOString() };
    db.homologaciones.push(nueva);
    return nueva.id;
  }
  if (id) {
    const { data, error } = await supabase.from('homologaciones').update(datos).eq('id', id).select('id');
    lanzar(error);
    if (!data?.length) throw new Error('Esta homologación ya no existe o no tenés permiso para editarla.');
    return id;
  }
  const { data: ultima } = await supabase.from('homologaciones').select('orden').eq('carrera', fila.carrera).order('orden', { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from('homologaciones').insert({ ...datos, clave: null, orden: (ultima?.orden ?? 0) + 10 }).select('id').single();
  lanzar(error);
  return data!.id;
}

export async function borrarHomologacion(id: string) {
  if (MODO_DEMO) {
    db.homologaciones = db.homologaciones.filter((h) => h.id !== id);
    return;
  }
  const { data, error } = await supabase.from('homologaciones').delete().eq('id', id).select('id');
  lanzar(error);
  if (!data?.length) throw new Error('No se pudo borrar: la fila ya no existe, es de la carga oficial (solo se oculta) o no tenés permiso.');
}
