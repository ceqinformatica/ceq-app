/**
 * Edición del catálogo académico desde el panel: formularios, validación y
 * conversiones. Funciones puras (sin React ni Supabase) para probarlas con
 * `npm test`.
 */
import type { MateriaDb, PrerrequisitoDb, ReglaFirmaDb } from './tipos-db.ts';

/** Semanas de clase de un semestre (la carga horaria semestral = semanal × 15). */
export const SEMANAS_SEMESTRE = 15;

export interface FormularioMateria {
  nombre: string;
  codigo: string;
  /** Nivel (1 a 20). */
  semestre: string;
  creditos: string;
  /** Horas semanales de teoría, resolución de problemas y práctica de laboratorio. */
  horasT: string;
  horasRP: string;
  horasLab: string;
  /** Horas extra del semestre (pasantías, trabajo de grado): se suman al total. */
  horasExtra: string;
  tieneLab: boolean;
  grupoId: string | null;
  orden: string;
  notas: string;
}

export interface FormularioRegla {
  minimoTeoria: string;
  minimoLab: string;
  minimoAsistencia: string;
  minimoAsistenciaLab: string;
  modo: 'separado' | 'combinado';
  pesoLab: string;
  pesoLabPromedio: string;
  notas: string;
}

export interface CorrelativaForm { requiereId: string; tipo: 'firmada' | 'aprobada' }

/** "" → null; coma o punto decimal; null si no es un número válido. */
export function aNumero(t: string): number | null {
  const v = t.trim().replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const texto = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

export function formularioDeMateria(m: MateriaDb | null, plan: { semestre?: number } = {}): FormularioMateria {
  if (!m) return { nombre: '', codigo: '', semestre: String(plan.semestre ?? 1), creditos: '', horasT: '', horasRP: '', horasLab: '', horasExtra: '', tieneLab: false, grupoId: null, orden: '', notas: '' };
  const tipos = (m.horas_teoria ?? 0) + (m.horas_rp ?? 0) + (m.horas_lab ?? 0);
  const conTipos = m.horas_teoria != null || m.horas_rp != null || m.horas_lab != null;
  // Lo que sobra de la carga total sobre las horas semanales × 15 son horas extra (pasantía, tesis).
  const extra = conTipos && m.horas != null ? Math.max(0, m.horas - tipos * SEMANAS_SEMESTRE) : 0;
  return {
    nombre: m.nombre, codigo: m.codigo ?? '', semestre: String(m.semestre), creditos: texto(m.creditos),
    horasT: texto(m.horas_teoria), horasRP: texto(m.horas_rp), horasLab: texto(m.horas_lab),
    horasExtra: extra ? String(extra) : (!conTipos && m.horas != null ? String(m.horas) : ''), tieneLab: m.tiene_laboratorio, grupoId: m.grupo_optativa_id, orden: String(m.orden), notas: m.notas ?? '',
  };
}

export function formularioDeRegla(r: ReglaFirmaDb | null, base: ReglaFirmaDb | null): FormularioRegla {
  const x = r ?? base;
  return {
    minimoTeoria: texto(x?.minimo_teoria ?? 50), minimoLab: texto(x?.minimo_laboratorio ?? 60),
    minimoAsistencia: texto(x?.minimo_asistencia ?? 60), minimoAsistenciaLab: texto(x?.minimo_asistencia_lab ?? 100),
    modo: x?.modo_laboratorio ?? 'separado', pesoLab: texto(x?.peso_laboratorio), pesoLabPromedio: texto(x?.peso_lab_promedio), notas: r?.notas ?? '',
  };
}

export interface MateriaParaGuardar {
  plan_id: string; nombre: string; codigo: string | null; semestre: number; horas: number | null; creditos: number | null;
  tiene_laboratorio: boolean; grupo_optativa_id: string | null; orden: number;
  horas_teoria: number | null; horas_rp: number | null; horas_lab: number | null; notas: string | null;
}

export interface ReglaParaGuardar {
  minimo_teoria: number; minimo_laboratorio: number | null; minimo_asistencia: number; minimo_asistencia_lab: number | null;
  modo_laboratorio: 'separado' | 'combinado'; peso_laboratorio: number | null; peso_lab_promedio: number | null; notas: string | null;
}

const entero = (n: number) => Number.isInteger(n);

function porcentaje(t: string, nombre: string, obligatorio: boolean): { valor: number | null } | { error: string } {
  const n = aNumero(t);
  if (n == null) return obligatorio ? { error: `${nombre}: escribí un número de 0 a 100.` } : { valor: null };
  if (n < 0 || n > 100) return { error: `${nombre} tiene que estar entre 0 y 100.` };
  return { valor: n };
}

export function validarMateria(f: FormularioMateria, planId: string): { materia: MateriaParaGuardar } | { error: string } {
  const nombre = f.nombre.trim();
  if (!nombre) return { error: 'Escribí el nombre de la materia.' };
  const semestre = aNumero(f.semestre);
  if (semestre == null || !entero(semestre) || semestre < 1 || semestre > 20) return { error: 'El nivel tiene que ser un número entero de 1 a 20.' };
  const creditos = aNumero(f.creditos);
  if (f.creditos.trim() && (creditos == null || creditos < 0 || creditos > 999)) return { error: 'Los créditos tienen que ser un número (o dejalos vacíos).' };
  const horas: (number | null)[] = [];
  for (const [t, n] of [[f.horasT, 'Horas de teoría'], [f.horasRP, 'Horas de resolución de problemas'], [f.horasLab, 'Horas de laboratorio'], [f.horasExtra, 'Horas extra']] as const) {
    const v = aNumero(t);
    if (t.trim() && (v == null || !entero(v) || v < 0 || v > (n === 'Horas extra' ? 5000 : 100))) return { error: `${n}: escribí un número entero (o dejalo vacío).` };
    horas.push(v);
  }
  const [hT, hRP, hLab, extra] = horas;
  const orden = aNumero(f.orden);
  if (f.orden.trim() && (orden == null || !entero(orden))) return { error: 'El orden tiene que ser un número entero.' };
  const conHoras = hT != null || hRP != null || hLab != null;
  const total = conHoras || extra != null ? ((hT ?? 0) + (hRP ?? 0) + (hLab ?? 0)) * SEMANAS_SEMESTRE + (extra ?? 0) : null;
  return {
    materia: {
      plan_id: planId, nombre, codigo: f.codigo.trim() || null, semestre, horas: total, creditos,
      tiene_laboratorio: f.tieneLab, grupo_optativa_id: f.grupoId, orden: orden ?? 0,
      horas_teoria: hT, horas_rp: hRP, horas_lab: hLab, notas: f.notas.trim() || null,
    },
  };
}

export function validarRegla(f: FormularioRegla, tieneLab: boolean): { regla: ReglaParaGuardar } | { error: string } {
  const t = porcentaje(f.minimoTeoria, 'El mínimo de teoría', true);
  if ('error' in t) return t;
  const l = porcentaje(f.minimoLab, 'El mínimo de laboratorio', tieneLab && f.modo === 'separado');
  if ('error' in l) return l;
  const a = porcentaje(f.minimoAsistencia, 'La asistencia mínima', true);
  if ('error' in a) return a;
  const al = porcentaje(f.minimoAsistenciaLab, 'La asistencia mínima al laboratorio', false);
  if ('error' in al) return al;
  const pl = porcentaje(f.pesoLab, 'El peso del laboratorio', tieneLab && f.modo === 'combinado');
  if ('error' in pl) return pl;
  const pp = porcentaje(f.pesoLabPromedio, 'El peso del laboratorio en el promedio', false);
  if ('error' in pp) return pp;
  return {
    regla: {
      minimo_teoria: t.valor as number, minimo_laboratorio: l.valor, minimo_asistencia: a.valor as number,
      minimo_asistencia_lab: al.valor, modo_laboratorio: f.modo, peso_laboratorio: pl.valor, peso_lab_promedio: pp.valor,
      notas: f.notas.trim() || null,
    },
  };
}

/** Ids que, si se eligieran como correlativa de `materiaId`, cerrarían un ciclo. */
export function idsQueHacenCiclo(materiaId: string | null, pre: Pick<PrerrequisitoDb, 'materia_id' | 'requiere_id'>[]): Set<string> {
  const malos = new Set<string>();
  if (!materiaId) return malos;
  // Una materia X no puede ser correlativa de M si X ya depende (directa o indirectamente) de M.
  const pideA = new Map<string, string[]>();
  for (const p of pre) pideA.set(p.materia_id, [...(pideA.get(p.materia_id) ?? []), p.requiere_id]);
  const dependen = (x: string, visto = new Set<string>()): boolean => {
    if (x === materiaId) return true;
    if (visto.has(x)) return false;
    visto.add(x);
    return (pideA.get(x) ?? []).some((y) => dependen(y, visto));
  };
  for (const id of new Set(pre.flatMap((p) => [p.materia_id, p.requiere_id]))) if (id !== materiaId && dependen(id)) malos.add(id);
  return malos;
}

/** Resumen de una materia para la lista: "3 T · 2 RP · 2 Lab". */
export function resumenHoras(m: Pick<MateriaDb, 'horas_teoria' | 'horas_rp' | 'horas_lab' | 'horas'>): string {
  const partes: string[] = [];
  if (m.horas_teoria) partes.push(`${m.horas_teoria} T`);
  if (m.horas_rp) partes.push(`${m.horas_rp} RP`);
  if (m.horas_lab) partes.push(`${m.horas_lab} Lab`);
  if (partes.length) return partes.join(' · ');
  return m.horas ? `${m.horas} h` : 'Sin horas cargadas';
}

export interface FormularioCarrera { nombre: string; sigla: string; semestres: string; activa: boolean }

export function validarCarrera(f: FormularioCarrera): { carrera: { nombre: string; sigla: string | null; semestres: number; activa: boolean } } | { error: string } {
  const nombre = f.nombre.trim();
  if (!nombre) return { error: 'Escribí el nombre de la carrera.' };
  const sem = aNumero(f.semestres);
  if (sem == null || !entero(sem) || sem < 1 || sem > 20) return { error: 'Los semestres tienen que ser un número entero de 1 a 20.' };
  return { carrera: { nombre, sigla: f.sigla.trim().toUpperCase() || null, semestres: sem, activa: f.activa } };
}

export interface FormularioPlan { nombre: string; anio: string; vigente: boolean; unidad: 'materias' | 'creditos' | 'horas' }

export function validarPlan(f: FormularioPlan): { plan: { nombre: string; anio: number | null; vigente: boolean; unidad_avance: FormularioPlan['unidad'] } } | { error: string } {
  const nombre = f.nombre.trim();
  if (!nombre) return { error: 'Escribí el nombre del plan (por ejemplo, Plan 2026).' };
  const anio = aNumero(f.anio);
  if (f.anio.trim() && (anio == null || !entero(anio) || anio < 1990 || anio > 2100)) return { error: 'El año tiene que ser un número de cuatro cifras.' };
  return { plan: { nombre, anio, vigente: f.vigente, unidad_avance: f.unidad } };
}
