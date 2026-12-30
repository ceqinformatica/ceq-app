/**
 * Del horario de clases oficial a la agenda del estudiante: qué clases son
 * de sus materias, con qué secciones, y cuáles ya tiene cargadas. Sin
 * dependencias, para probarlo con node --test.
 */
import { mismaMateria } from './horario-finales.ts';
import { textoAviso } from './horario.ts';
import type { TipoClase } from './tipo-clase.ts';

export interface ClaseOficial {
  materia: string;
  nivel: number | null;
  seccion: string | null;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  aula: string | null;
  tipo_clase: TipoClase | null;
}

export interface ClaseMia {
  materia_id: string | null;
  dia_semana: number;
  hora_inicio: string;
}

export interface OpcionSeccion<C extends ClaseOficial = ClaseOficial> {
  /** null = sin sección (o sección única). */
  seccion: string | null;
  clases: (C & { yaEsta: boolean })[];
}

export interface MateriaConClases<C extends ClaseOficial = ClaseOficial> {
  materiaId: string;
  nombre: string;
  secciones: OpcionSeccion<C>[];
}

const hhmm = (t: string) => t.slice(0, 5);

const esLaMateria = (id: string | null, m: { id: string; nombre: string }, deOtraCarrera?: ReadonlyMap<string, string>) => {
  if (id === m.id) return true;
  const nombre = id ? deOtraCarrera?.get(id) : undefined;
  return nombre != null && mismaMateria(nombre, m.nombre);
};

/**
 * Agrupa las clases oficiales por cada materia tuya (las que cursás), y en
 * cada una por sección. Las materias que no figuran en el horario van en
 * `faltan`. `deOtraCarrera` (id -> nombre) son las materias de tus otras carreras:
 * una clase de la misma materia, el mismo día y a la misma hora, ya cargada desde
 * la otra carrera, es la misma clase y no se agrega de nuevo.
 */
export function clasesDeMisMaterias<C extends ClaseOficial>(
  oficiales: C[],
  mias: { id: string; nombre: string }[],
  agenda: ClaseMia[],
  deOtraCarrera?: ReadonlyMap<string, string>,
): { materias: MateriaConClases<C>[]; faltan: string[] } {
  const materias: MateriaConClases<C>[] = [];
  const faltan: string[] = [];
  for (const m of mias) {
    const suyas = oficiales.filter((c) => mismaMateria(c.materia, m.nombre));
    if (!suyas.length) {
      faltan.push(m.nombre);
      continue;
    }
    const porSeccion = new Map<string, (C & { yaEsta: boolean })[]>();
    for (const c of suyas) {
      const yaEsta = agenda.some((a) => esLaMateria(a.materia_id, m, deOtraCarrera) && a.dia_semana === c.dia_semana && hhmm(a.hora_inicio) === hhmm(c.hora_inicio));
      const k = c.seccion ?? '';
      porSeccion.set(k, [...(porSeccion.get(k) ?? []), { ...c, yaEsta }]);
    }
    const secciones = [...porSeccion.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([k, clases]) => ({ seccion: k || null, clases: clases.sort((a, b) => a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio)) }));
    materias.push({ materiaId: m.id, nombre: m.nombre, secciones });
  }
  return { materias, faltan };
}

/**
 * Sección que conviene ofrecer primero: la que ya tenés cargada en la agenda
 * (aunque sea en parte) o, si no, la primera.
 */
export function seccionSugerida(m: MateriaConClases): string | null {
  const cargada = m.secciones.find((s) => s.clases.some((c) => c.yaEsta));
  return (cargada ?? m.secciones[0])?.seccion ?? null;
}

export interface HorarioPublicado {
  plan_anio: number | null;
  publicado_en: string | null;
}

/**
 * Qué horario publicado le corresponde al estudiante. Prefiere el de su plan;
 * si no hay (o si hay uno general más nuevo), acepta el general de la carrera
 * (sin plan), marcado como tal.
 * Nunca ofrece el horario de otro plan: una materia con el mismo nombre puede
 * tener otro día, hora o aula. Si no se sabe el plan del estudiante, solo
 * sirve un horario general.
 */
export function elegirHorarioPublicado<H extends HorarioPublicado>(horarios: H[], planAnio: number | null | undefined): { horario: H; general: boolean } | null {
  const recientes = [...horarios].sort((a, b) => (b.publicado_en ?? '').localeCompare(a.publicado_en ?? ''));
  const propio = planAnio != null ? recientes.find((h) => h.plan_anio === planAnio) : undefined;
  const general = recientes.find((h) => h.plan_anio == null);
  // Un horario general publicado después reemplaza al del plan (es de un periodo más nuevo).
  if (propio && !(general && (general.publicado_en ?? '') > (propio.publicado_en ?? ''))) return { horario: propio, general: false };
  return general ? { horario: general, general: true } : null;
}

/**
 * Cuántos minutos antes avisar de las clases que se agregan: uno para todas y,
 * si hace falta, otro para una materia. null = sin aviso.
 */
export interface AvisosElegidos {
  general: number | null;
  /** Solo las materias con un aviso distinto al de todas. */
  propios: ReadonlyMap<string, number | null>;
}

export const SIN_AVISOS: AvisosElegidos = { general: null, propios: new Map() };

/** El aviso que le toca a una materia: el suyo o, si no tiene, el de todas. */
export function avisoDeMateria(a: AvisosElegidos, materiaId: string): number | null {
  return a.propios.has(materiaId) ? a.propios.get(materiaId)! : a.general;
}

/** Cambia el aviso de todas. Las materias que tienen uno propio lo conservan. */
export function conAvisoGeneral(a: AvisosElegidos, minutos: number | null): AvisosElegidos {
  return { ...a, general: minutos };
}

/** Cambia el aviso de una materia. Si es igual al de todas, deja de ser propio y vuelve a seguirlo. */
export function conAvisoDeMateria(a: AvisosElegidos, materiaId: string, minutos: number | null): AvisosElegidos {
  const propios = new Map(a.propios);
  if (minutos === a.general) propios.delete(materiaId);
  else propios.set(materiaId, minutos);
  return { ...a, propios };
}

/**
 * Lo que dice la tarjeta de una materia sobre el aviso. Si alguna de sus clases
 * ya estaba en la agenda, aclara que el aviso es de las nuevas: la otra queda
 * como está. null si no hay ninguna nueva.
 */
export function textoAvisoDeMateria(clases: { yaEsta: boolean }[], aviso: number | null): { texto: string; nota: string | null } | null {
  const nuevas = clases.filter((c) => !c.yaEsta).length;
  const estaban = clases.length - nuevas;
  if (!nuevas) return null;
  if (!estaban) return { texto: aviso == null ? 'Sin aviso' : `Te avisamos ${textoAviso(aviso)}`, nota: null };
  return {
    texto: `${nuevas === 1 ? 'La nueva' : 'Las nuevas'}: ${textoAviso(aviso).toLowerCase()}`,
    nota: estaban === 1 ? 'La que ya estaba no cambia' : 'Las que ya estaban no cambian',
  };
}

/**
 * Las clases que se agregan a la agenda, cada una con su aviso: las de la
 * sección elegida en cada materia (sin elección o null = no se agrega), sin
 * las que ya están. Esas no se tocan, tampoco su aviso.
 */
export function clasesParaAgregar<C extends ClaseOficial>(
  materias: MateriaConClases<C>[],
  eleccion: ReadonlyMap<string, string | null>,
  avisos: AvisosElegidos,
): { materiaId: string; clase: C & { yaEsta: boolean }; aviso: number | null }[] {
  return materias.flatMap((m) => {
    const e = eleccion.get(m.materiaId);
    if (e == null) return [];
    const sec = m.secciones.find((x) => (x.seccion ?? '') === e);
    return (sec?.clases ?? []).filter((c) => !c.yaEsta).map((clase) => ({ materiaId: m.materiaId, clase, aviso: avisoDeMateria(avisos, m.materiaId) }));
  });
}
