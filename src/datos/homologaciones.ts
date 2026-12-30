/**
 * Homologación de materias: lectura para estudiantes y edición desde el panel.
 * Las escrituras pasan por RLS: solo una cuenta admin puede guardar.
 */
import { conCuenta, supabase } from '../lib/supabase';
import type { HomologacionDb, HomologacionNueva } from '../lib/homologaciones';
import { db, esperar, idDemo, MODO_DEMO } from './demo';
import { lanzar } from '../lib/errores';
import type { Cuenta } from '../lib/cuenta-abierta';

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
export async function guardarHomologacion(miCuenta: Cuenta, id: string | null, fila: HomologacionNueva, publicado: boolean): Promise<string> {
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
    const { data, error } = await conCuenta(miCuenta).from('homologaciones').update(datos).eq('id', id).select('id');
    lanzar(error);
    if (!data?.length) throw new Error('Esta fila ya no existe o no tenés permiso para editarla.');
    return id;
  }
  const { data: ultima } = await supabase.from('homologaciones').select('orden').eq('carrera', fila.carrera).order('orden', { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await conCuenta(miCuenta).from('homologaciones').insert({ ...datos, clave: null, orden: (ultima?.orden ?? 0) + 10 }).select('id').single();
  lanzar(error);
  return data!.id;
}

export async function borrarHomologacion(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    db.homologaciones = db.homologaciones.filter((h) => h.id !== id);
    return;
  }
  const { data, error } = await conCuenta(miCuenta).from('homologaciones').delete().eq('id', id).select('id');
  lanzar(error);
  if (!data?.length) throw new Error('No se pudo borrar: la fila ya no existe, es de la carga oficial (solo se oculta) o no tenés permiso.');
}

/** Materias y correlativas del plan de destino de una carrera (por sigla y año del plan), para calcular "qué me habilitan". */
export async function cargarPlanDestino(sigla: string, anio: string): Promise<{ materias: { id: string; nombre: string; semestre: number; optativa: boolean }[]; prerrequisitos: { materiaId: string; requiereId: string }[]; hay: boolean }> {
  const vacio = { materias: [], prerrequisitos: [], hay: false };
  const n = Number(anio.replace(/\D/g, ''));
  if (!Number.isFinite(n) || !n) return vacio;
  if (MODO_DEMO) {
    await esperar(100);
    const carrera = db.carreras.find((c) => (c.sigla ?? '').toUpperCase() === sigla.toUpperCase());
    const plan = db.planes.find((p) => p.carrera_id === carrera?.id && p.anio === n);
    if (!plan) return vacio;
    const materias = db.materias.filter((m) => m.plan_id === plan.id);
    const ids = new Set(materias.map((m) => m.id));
    return {
      hay: true,
      materias: materias.map((m) => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, optativa: m.grupo_optativa_id != null })),
      prerrequisitos: db.prerrequisitos.filter((p) => ids.has(p.materia_id)).map((p) => ({ materiaId: p.materia_id, requiereId: p.requiere_id })),
    };
  }
  const { data: carrera, error: e1 } = await supabase.from('carreras').select('id').ilike('sigla', sigla).eq('activa', true).order('id').limit(1).maybeSingle();
  lanzar(e1);
  if (!carrera) return vacio;
  const { data: plan, error: e2 } = await supabase.from('planes').select('id').eq('carrera_id', carrera.id).eq('anio', n).order('id').limit(1).maybeSingle();
  lanzar(e2);
  if (!plan) return vacio;
  const { data: materias, error: e3 } = await supabase.from('materias').select('id, nombre, semestre, grupo_optativa_id').eq('plan_id', plan.id).limit(500);
  lanzar(e3);
  const ids = (materias ?? []).map((m) => m.id);
  let pre: { materia_id: string; requiere_id: string }[] = [];
  if (ids.length) {
    const r = await supabase.from('prerrequisitos').select('materia_id, requiere_id').in('materia_id', ids).limit(5000);
    lanzar(r.error);
    pre = r.data ?? [];
  }
  return { hay: true, materias: (materias ?? []).map((m) => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, optativa: m.grupo_optativa_id != null })), prerrequisitos: pre.map((p) => ({ materiaId: p.materia_id, requiereId: p.requiere_id })) };
}
