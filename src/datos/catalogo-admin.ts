/**
 * Panel: carreras, planes, materias, correlativas, optativas y reglas de
 * firma. Las escrituras pasan por RLS (política "admin edita ...") y por la
 * función guardar_materia_admin, que guarda la materia con sus correlativas
 * y su regla en una sola transacción. Lo que se cambia lo ven todos los
 * estudiantes al abrir la pantalla, sin app nueva.
 */
import { lanzar } from '../lib/errores';
import { supabase } from '../lib/supabase';
import type { Carrera, GrupoOptativasDb, MateriaDb, Plan, PrerrequisitoDb, ReglaFirmaDb } from '../lib/tipos-db';
import type { MateriaParaGuardar, ReglaParaGuardar } from '../lib/catalogo-admin';
import { db, esperar, idDemo, MODO_DEMO } from './demo';

/* ---------------- Carreras ---------------- */

export async function cargarCarrerasAdmin(): Promise<{ carreras: Carrera[]; planes: Plan[] }> {
  if (MODO_DEMO) {
    await esperar();
    return { carreras: [...db.carreras], planes: [...db.planes] };
  }
  const [c, p] = await Promise.all([
    supabase.from('carreras').select('*').order('nombre'),
    supabase.from('planes').select('*').order('anio', { ascending: false }),
  ]);
  lanzar(c.error);
  lanzar(p.error);
  return { carreras: c.data ?? [], planes: p.data ?? [] };
}

export interface CarreraNueva { nombre: string; sigla: string | null; semestres: number; activa: boolean }

export async function guardarCarrera(id: string | null, c: CarreraNueva): Promise<string> {
  if (MODO_DEMO) {
    await esperar(150);
    if (id) Object.assign(db.carreras.find((x) => x.id === id) ?? {}, c);
    else {
      id = idDemo();
      db.carreras.push({ id, ...c, created_at: new Date().toISOString() });
    }
    return id;
  }
  if (id) {
    const { error } = await supabase.from('carreras').update(c).eq('id', id);
    lanzar(error);
    return id;
  }
  const { data, error } = await supabase.from('carreras').insert(c).select('id').single();
  lanzar(error);
  return (data as { id: string }).id;
}

/** Borrar una carrera borraría sus planes, materias y lo que cargaron los estudiantes: solo si no tiene planes. */
export async function borrarCarrera(id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    if (db.planes.some((p) => p.carrera_id === id)) throw new Error('Esta carrera tiene planes: borralos antes, o desactivala para esconderla.');
    db.carreras = db.carreras.filter((c) => c.id !== id);
    return;
  }
  const { count, error: e1 } = await supabase.from('planes').select('id', { count: 'exact', head: true }).eq('carrera_id', id);
  lanzar(e1);
  if (count) throw new Error('Esta carrera tiene planes: borralos antes, o desactivala para esconderla.');
  const { error } = await supabase.from('carreras').delete().eq('id', id);
  lanzar(error);
}

/* ---------------- Planes ---------------- */

export interface PlanNuevo { nombre: string; anio: number | null; vigente: boolean; unidad_avance: Plan['unidad_avance'] }

export async function guardarPlan(id: string | null, carreraId: string, p: PlanNuevo): Promise<string> {
  if (MODO_DEMO) {
    await esperar(150);
    if (id) Object.assign(db.planes.find((x) => x.id === id) ?? {}, p);
    else {
      id = idDemo();
      db.planes.push({ id, carrera_id: carreraId, ...p, created_at: new Date().toISOString() });
    }
    return id;
  }
  if (id) {
    const { error } = await supabase.from('planes').update(p).eq('id', id);
    lanzar(error);
    return id;
  }
  const { data, error } = await supabase.from('planes').insert({ carrera_id: carreraId, ...p }).select('id').single();
  lanzar(error);
  return (data as { id: string }).id;
}

/** Solo un plan vacío (sin materias): si no, se desactiva con "Vigente". */
export async function borrarPlan(id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    if (db.materias.some((m) => m.plan_id === id)) throw new Error('Este plan tiene materias: sacalas antes, o desmarcá "Vigente" para esconderlo.');
    db.planes = db.planes.filter((p) => p.id !== id);
    return;
  }
  const { count, error: e1 } = await supabase.from('materias').select('id', { count: 'exact', head: true }).eq('plan_id', id);
  lanzar(e1);
  if (count) throw new Error('Este plan tiene materias: sacalas antes, o desmarcá "Vigente" para esconderlo.');
  const { error } = await supabase.from('planes').delete().eq('id', id);
  lanzar(error);
}

export interface PlanAdmin {
  plan: Plan;
  carrera: Carrera | null;
  materias: MateriaDb[];
  grupos: GrupoOptativasDb[];
  prerrequisitos: PrerrequisitoDb[];
  reglas: ReglaFirmaDb[];
}

export async function cargarPlanAdmin(planId: string): Promise<PlanAdmin | null> {
  if (MODO_DEMO) {
    await esperar();
    const plan = db.planes.find((p) => p.id === planId);
    if (!plan) return null;
    const materias = db.materias.filter((m) => m.plan_id === planId);
    const ids = new Set(materias.map((m) => m.id));
    return {
      plan, carrera: db.carreras.find((c) => c.id === plan.carrera_id) ?? null, materias,
      grupos: db.grupos.filter((g) => g.plan_id === planId),
      prerrequisitos: db.prerrequisitos.filter((p) => ids.has(p.materia_id)),
      reglas: db.reglas.filter((r) => r.plan_id === planId),
    };
  }
  const { data: plan, error } = await supabase.from('planes').select('*').eq('id', planId).maybeSingle();
  lanzar(error);
  if (!plan) return null;
  const [c, m, g, r] = await Promise.all([
    supabase.from('carreras').select('*').eq('id', plan.carrera_id).maybeSingle(),
    supabase.from('materias').select('*').eq('plan_id', planId).order('semestre').order('orden').order('nombre'),
    supabase.from('grupos_optativas').select('*').eq('plan_id', planId).order('nombre'),
    supabase.from('reglas_firma').select('*').eq('plan_id', planId),
  ]);
  lanzar(c.error); lanzar(m.error); lanzar(g.error); lanzar(r.error);
  const materias = m.data ?? [];
  let prerrequisitos: PrerrequisitoDb[] = [];
  if (materias.length) {
    const p = await supabase.from('prerrequisitos').select('*').in('materia_id', materias.map((x) => x.id));
    lanzar(p.error);
    prerrequisitos = p.data ?? [];
  }
  return { plan, carrera: c.data ?? null, materias, grupos: g.data ?? [], prerrequisitos, reglas: r.data ?? [] };
}

/** Regla general del plan (la que usan las materias sin regla propia). */
export async function guardarReglaPlan(planId: string, regla: ReglaParaGuardar): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    const ex = db.reglas.find((r) => r.plan_id === planId && r.materia_id == null);
    if (ex) Object.assign(ex, regla);
    else db.reglas.push({ id: idDemo(), plan_id: planId, materia_id: null, ...regla });
    return;
  }
  const { data: ex, error: e1 } = await supabase.from('reglas_firma').select('id').eq('plan_id', planId).is('materia_id', null).maybeSingle();
  lanzar(e1);
  const { error } = ex
    ? await supabase.from('reglas_firma').update(regla).eq('id', (ex as { id: string }).id)
    : await supabase.from('reglas_firma').insert({ plan_id: planId, materia_id: null, ...regla });
  lanzar(error);
}

/* ---------------- Grupos de optativas ---------------- */

export async function guardarGrupo(id: string | null, planId: string, g: { nombre: string; cantidad_exigida: number }): Promise<void> {
  if (MODO_DEMO) {
    await esperar(120);
    if (id) Object.assign(db.grupos.find((x) => x.id === id) ?? {}, g);
    else db.grupos.push({ id: idDemo(), plan_id: planId, ...g });
    return;
  }
  const { error } = id ? await supabase.from('grupos_optativas').update(g).eq('id', id) : await supabase.from('grupos_optativas').insert({ plan_id: planId, ...g });
  lanzar(error);
}

/** Las materias del grupo dejan de ser optativas (on delete set null). */
export async function borrarGrupo(id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(120);
    db.grupos = db.grupos.filter((g) => g.id !== id);
    for (const m of db.materias) if (m.grupo_optativa_id === id) m.grupo_optativa_id = null;
    return;
  }
  const { error } = await supabase.from('grupos_optativas').delete().eq('id', id);
  lanzar(error);
}

/* ---------------- Materias ---------------- */

export async function guardarMateria(
  id: string | null,
  materia: MateriaParaGuardar,
  correlativas: { requiereId: string; tipo: 'firmada' | 'aprobada' }[],
  regla: ReglaParaGuardar | null,
): Promise<string> {
  if (MODO_DEMO) {
    await esperar(180);
    let mid = id;
    if (mid) Object.assign(db.materias.find((m) => m.id === mid) ?? {}, materia);
    else {
      mid = idDemo();
      db.materias.push({ id: mid, ...materia, codigo: materia.codigo });
    }
    db.prerrequisitos = db.prerrequisitos.filter((p) => p.materia_id !== mid).concat(
      correlativas.filter((c) => c.requiereId !== mid).map((c) => ({ materia_id: mid as string, requiere_id: c.requiereId, tipo: c.tipo })),
    );
    db.reglas = db.reglas.filter((r) => r.materia_id !== mid);
    if (regla) db.reglas.push({ id: idDemo(), plan_id: materia.plan_id, materia_id: mid, ...regla });
    return mid;
  }
  const { data, error } = await supabase.rpc('guardar_materia_admin', {
    p_id: id,
    p_materia: materia as unknown as Record<string, unknown>,
    p_pre: correlativas.map((c) => ({ requiere_id: c.requiereId, tipo: c.tipo })),
    p_regla: regla as unknown as Record<string, unknown> | null,
  });
  lanzar(error);
  return data as string;
}

/** Cuántos estudiantes tienen algo cargado en la materia. */
export async function estudiantesConMateria(materiaId: string): Promise<number> {
  if (MODO_DEMO) {
    await esperar(80);
    return db.estados.filter((e) => e.materia_id === materiaId).length;
  }
  const { data, error } = await supabase.rpc('materia_en_uso', { p_materia: materiaId });
  lanzar(error);
  return Number(data ?? 0);
}

/** Si algún estudiante la tiene cargada no se borra (se perdería lo que cargó). */
export async function borrarMateria(id: string): Promise<void> {
  const n = await estudiantesConMateria(id);
  if (n > 0) throw new Error(`${n} ${n === 1 ? 'estudiante la tiene' : 'estudiantes la tienen'} cargada: si borrás la materia pierden sus notas. Cambiale el nombre o el nivel en vez de borrarla.`);
  if (MODO_DEMO) {
    db.materias = db.materias.filter((m) => m.id !== id);
    db.prerrequisitos = db.prerrequisitos.filter((p) => p.materia_id !== id && p.requiere_id !== id);
    db.reglas = db.reglas.filter((r) => r.materia_id !== id);
    return;
  }
  const { error } = await supabase.from('materias').delete().eq('id', id);
  lanzar(error);
}
