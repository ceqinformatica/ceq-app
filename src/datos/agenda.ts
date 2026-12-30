import { supabase } from '../lib/supabase';
import type { EstadoMateriaDb, EventoDb, HorarioDb, TipoEvento } from '../lib/tipos-db';
import { periodoDe } from '../lib/finales';
import { db, esperar, idDemo, MODO_DEMO, UID_DEMO } from './demo';
import { lanzar } from '../lib/errores';
import { claveRecordatorio } from '../lib/recordatorio-calendario';
import { hoyPy } from '../lib/calendario';
import { semestreTerminado } from '../lib/fin-semestre';
import { clasesDelPlan, materiasQueCuentan, sigueAvisado, sinMateriasAprobadas } from '../lib/horario';
import type { ExamenPasado } from '../lib/como-te-fue';
import { planesDeMiLista } from './mis-carreras';
import { actualizarWidget, generacionWidget } from './widget';

export interface Agenda {
  horario: HorarioDb[];
  /** Las de todas las carreras de tu lista (o con título propio): para Inicio, el widget, Curie y los choques. */
  horarioDelPlan: HorarioDb[];
  eventos: EventoDb[];
  /** Materias de tus otras carreras con clases en el horario: id → nombre, sin la carrera al lado. */
  deOtrasCarreras?: Map<string, string>;
  /** id de materia → nombre, para mostrar. */
  nombres: Map<string, string>;
  /** Materias del plan, en orden de la malla (para elegir cuáles cursás). */
  materias: MateriaAgenda[];
  /** Tu estado en cada materia que no está pendiente. */
  estados: Map<string, EstadoMateriaDb>;
  /** Materias que firmaste en este semestre: siguen en la agenda. */
  terminadasEsteSemestre: Set<string>;
}

export interface MateriaAgenda {
  id: string;
  nombre: string;
  semestre: number;
  optativa: boolean;
}

/**
 * Horario semanal y fechas de hoy en adelante. Las fechas son solo las que
 * carga cada estudiante, porque dependen de su situación académica.
 */
/**
 * Todas las fechas futuras del estudiante, por páginas: antes se cortaba en
 * 100 sin aviso y las siguientes no aparecían.
 */
async function eventosFuturos(desdeIso: string): Promise<{ data: EventoDb[]; error: { message: string } | null }> {
  const pagina = 500;
  const todas: EventoDb[] = [];
  for (let desde = 0; ; desde += pagina) {
    const { data, error } = await supabase.from('eventos').select('*').not('usuario_id', 'is', null).gte('fecha', desdeIso)
      .order('fecha').order('id').range(desde, desde + pagina - 1);
    if (error) return { data: todas, error };
    todas.push(...((data ?? []) as EventoDb[]));
    if ((data ?? []).length < pagina || desde >= 20 * pagina) break;
  }
  return { data: todas, error: null };
}

/** Exámenes propios de la agenda de los últimos `dias` días (para "¿Cómo te fue?"). */
export async function cargarExamenesRecientes(dias: number): Promise<ExamenPasado[]> {
  const ahora = new Date();
  const desde = new Date(ahora.getTime() - dias * 86_400_000);
  if (MODO_DEMO) {
    await esperar();
    return db.eventos
      .filter((e) => e.usuario_id != null && e.tipo === 'examen' && e.materia_id != null && new Date(e.fecha) >= desde && new Date(e.fecha) < ahora)
      .map((e) => ({ id: e.id, materia_id: e.materia_id!, titulo: e.titulo, fecha: e.fecha }));
  }
  const { data, error } = await supabase.from('eventos').select('id, materia_id, titulo, fecha')
    .eq('tipo', 'examen').not('usuario_id', 'is', null).not('materia_id', 'is', null)
    .gte('fecha', desde.toISOString()).lt('fecha', ahora.toISOString())
    .order('fecha', { ascending: false }).limit(20);
  lanzar(error);
  return (data ?? []).filter((e): e is ExamenPasado => e.materia_id != null);
}

/** Títulos de los exámenes de una materia que ya pasaron, de los últimos `dias` días: su nota ya se puede cargar. */
export async function cargarExamenesPasadosDe(materiaId: string, dias: number): Promise<string[]> {
  const ahora = new Date();
  const desde = new Date(ahora.getTime() - dias * 86_400_000);
  if (MODO_DEMO) {
    return db.eventos
      .filter((e) => e.usuario_id != null && e.tipo === 'examen' && e.materia_id === materiaId && new Date(e.fecha) >= desde && new Date(e.fecha) < ahora)
      .map((e) => e.titulo);
  }
  const { data, error } = await supabase.from('eventos').select('titulo')
    .eq('tipo', 'examen').eq('materia_id', materiaId).not('usuario_id', 'is', null)
    .gte('fecha', desde.toISOString()).lt('fecha', ahora.toISOString()).limit(50);
  lanzar(error);
  return (data ?? []).map((e: { titulo: string }) => e.titulo);
}

export async function cargarAgenda(planId: string | null | undefined, finClases?: string | null): Promise<Agenda> {
  const generacion = generacionWidget();
  const desde = new Date();
  desde.setHours(0, 0, 0, 0);
  let horario: HorarioDb[];
  let eventos: EventoDb[];
  type Fila = { id: string; nombre: string; semestre: number; grupo_optativa_id: string | null; orden: number };
  let filas: Fila[];
  let estados: { materia_id: string; estado: EstadoMateriaDb; periodo: string | null }[];
  if (MODO_DEMO) {
    await esperar();
    horario = [...db.horario];
    eventos = db.eventos.filter((e) => e.usuario_id != null && new Date(e.fecha) >= desde);
    filas = db.materias;
    estados = db.estados;
  } else {
    const [rH, rE, rM, rS] = await Promise.all([
      supabase.from('horario').select('*').order('dia_semana').order('hora_inicio'),
      eventosFuturos(desde.toISOString()),
      planId
        ? supabase.from('materias').select('id, nombre, semestre, grupo_optativa_id, orden').eq('plan_id', planId)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('materias_estudiante').select('materia_id, estado, periodo'),
    ]);
    lanzar(rH.error); lanzar(rE.error); lanzar(rM.error); lanzar(rS.error);
    horario = rH.data ?? [];
    eventos = rE.data ?? [];
    filas = (rM.data ?? []) as Fila[];
    estados = (rS.data ?? []) as typeof estados;
  }
  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha));
  // Pasado el fin del semestre el horario queda vacío (la base lo borra de noche).
  if (semestreTerminado(finClases, hoyPy())) horario = [];
  // Una materia aprobada ya no se cursa: sus clases no figuran en la agenda.
  horario = sinMateriasAprobadas(horario, new Set(estados.filter((e) => e.estado === 'aprobada').map((e) => e.materia_id)));
  horario.sort((a, b) => a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio));
  const materias = [...filas]
    .sort((a, b) => a.semestre - b.semestre || a.orden - b.orden)
    .map((m) => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, optativa: m.grupo_optativa_id != null }));
  // La agenda es de la persona, no del plan: si lleva otra carrera, o cambió de carrera o plan, sus
  // clases y fechas siguen. Se muestran con su nombre y su carrera, no como "Clase" (auditoría de Codex, S3).
  const delPlan = new Set(materias.map((m) => m.id));
  const ajenas = [...new Set([...horario, ...eventos].map((x) => x.materia_id).filter((id): id is string => !!id && !delPlan.has(id)))];
  const conClase = new Set(horario.map((h) => h.materia_id));
  const [deOtros, planesMios] = MODO_DEMO || !ajenas.length ? [SIN_OTROS, null] : await Promise.all([
    materiasDeOtroPlan(ajenas, planId),
    // La lista de carreras solo importa si hay clases de otro plan.
    planId && ajenas.some((id) => conClase.has(id)) ? planesDeMiLista() : null,
  ]);
  const cuentan = materiasQueCuentan(delPlan, deOtros.materias, planesMios && new Set([...planesMios, ...(planId ? [planId] : [])]));
  const agenda: Agenda = {
    horario,
    // Sin plan elegido no hay con qué comparar: cuentan todas.
    horarioDelPlan: planId ? clasesDelPlan(horario, cuentan) : horario,
    eventos,
    deOtrasCarreras: new Map(deOtros.materias.flatMap((m) => (m.nombre && cuentan.has(m.id) ? [[m.id, m.nombre] as const] : []))),
    nombres: new Map([...deOtros.nombres, ...materias.map((m) => [m.id, m.nombre] as const)]),
    materias,
    estados: new Map(estados.filter((e) => e.estado !== 'pendiente').map((e) => [e.materia_id, e.estado])),
    terminadasEsteSemestre: new Set(estados
      .filter((e) => e.estado === 'firmada' && e.periodo === periodoDe())
      .map((e) => e.materia_id)),
  };
  // El widget del celular muestra lo último que se cargó (sin esperar).
  void actualizarWidget(agenda, generacion);
  return agenda;
}

interface DeOtroPlan { nombres: Map<string, string>; materias: { id: string; plan_id: string; nombre?: string }[] }
const SIN_OTROS: DeOtroPlan = { nombres: new Map(), materias: [] };

/**
 * Materias de otro plan (de otra carrera tuya, o de una carrera o plan anterior): de qué plan es cada una
 * y su nombre con la carrera, "Física (Bioquímica)". Si es otro plan de la carrera que estás viendo, va el
 * plan: "Física (Plan 2018)". Si algo falla, no se nombran y la agenda carga igual.
 */
async function materiasDeOtroPlan(ids: string[], planActual: string | null | undefined): Promise<DeOtroPlan> {
  try {
    const rM = await supabase.from('materias').select('id, nombre, plan_id').in('id', ids);
    // Sin saber de qué plan son no se esconden: van como si fueran de una carrera de la lista.
    if (rM.error) return { nombres: new Map(), materias: ids.map((id) => ({ id, plan_id: planActual ?? '' })) };
    const mats = (rM.data ?? []) as { id: string; nombre: string; plan_id: string }[];
    const planIds = [...new Set([...mats.map((m) => m.plan_id), ...(planActual ? [planActual] : [])])];
    const rP = planIds.length ? await supabase.from('planes').select('id, carrera_id, nombre').in('id', planIds) : { data: [], error: null };
    const planes = (rP.error ? [] : rP.data ?? []) as { id: string; carrera_id: string; nombre: string }[];
    const carreraActual = planes.find((p) => p.id === planActual)?.carrera_id;
    const carreraIds = [...new Set(planes.map((p) => p.carrera_id))];
    const rC = carreraIds.length ? await supabase.from('carreras').select('id, nombre').in('id', carreraIds) : { data: [], error: null };
    const carreras = new Map(((rC.error ? [] : rC.data ?? []) as { id: string; nombre: string }[]).map((c) => [c.id, c.nombre]));
    const deDonde = new Map(planes.map((p) => [p.id, p.carrera_id === carreraActual ? p.nombre : carreras.get(p.carrera_id) ?? null]));
    return {
      materias: mats,
      nombres: new Map(mats.map((m) => {
        const cual = deDonde.get(m.plan_id);
        return [m.id, cual ? `${m.nombre} (${cual})` : m.nombre];
      })),
    };
  } catch {
    return { nombres: new Map(), materias: ids.map((id) => ({ id, plan_id: planActual ?? '' })) };
  }
}

export type NuevaClase = Pick<HorarioDb, 'materia_id' | 'titulo' | 'dia_semana' | 'hora_inicio' | 'hora_fin' | 'aula' | 'tipo_clase' | 'aviso_minutos'>;

/** Agrega la misma clase en uno o varios días (p. ej. lunes y miércoles). */
export async function crearClases(clases: NuevaClase[]) {
  if (clases.length === 0) return;
  if (MODO_DEMO) {
    db.horario.push(...clases.map((c) => ({ ...c, id: idDemo(), usuario_id: UID_DEMO, avisado_el: null })));
    return;
  }
  const { error } = await supabase.from('horario').insert(clases);
  lanzar(error);
}

export async function actualizarClase(id: string, cambios: NuevaClase) {
  if (MODO_DEMO) {
    db.horario = db.horario.map((h) => (h.id === id ? { ...h, ...cambios } : h));
    return;
  }
  const { error } = await supabase.from('horario').update(cambios).eq('id', id);
  lanzar(error);
}

/** Cuántas clases de esta materia hay en tu horario. */
export async function contarClasesDe(materiaId: string): Promise<number> {
  if (MODO_DEMO) return db.horario.filter((h) => h.materia_id === materiaId).length;
  const { count, error } = await supabase.from('horario').select('id', { count: 'exact', head: true }).eq('materia_id', materiaId);
  lanzar(error);
  return count ?? 0;
}

/** Saca de tu horario todas las clases de una materia (las fechas de exámenes quedan). */
export async function quitarMateriaDelHorario(materiaId: string) {
  if (MODO_DEMO) {
    db.horario = db.horario.filter((h) => h.materia_id !== materiaId);
    return;
  }
  const { error } = await supabase.from('horario').delete().eq('materia_id', materiaId);
  lanzar(error);
}

export async function borrarClase(id: string) {
  if (MODO_DEMO) {
    db.horario = db.horario.filter((h) => h.id !== id);
    return;
  }
  const { error } = await supabase.from('horario').delete().eq('id', id);
  lanzar(error);
}

export type DatosEvento = { titulo: string; tipo: TipoEvento; fecha: string; materia_id: string | null; aviso_minutos?: number };

export async function crearEvento(uid: string, e: DatosEvento) {
  if (MODO_DEMO) {
    db.eventos.push({ aviso_minutos: 1440, ...e, id: idDemo(), usuario_id: UID_DEMO, plan_id: null, notificado: false, created_at: new Date().toISOString() });
    return;
  }
  const { error } = await supabase.from('eventos').insert({ ...e, usuario_id: uid });
  lanzar(error);
}

/** Claves (título y fecha) de tus recordatorios futuros, para no repetir uno del calendario. */
export async function cargarRecordatoriosPropios(): Promise<Set<string>> {
  const ahora = new Date().toISOString();
  if (MODO_DEMO) {
    await esperar(100);
    return new Set(db.eventos.filter((e) => e.usuario_id != null && e.tipo === 'recordatorio' && e.fecha >= ahora).map((e) => claveRecordatorio(e.titulo, e.fecha)));
  }
  const { data, error } = await supabase.from('eventos').select('titulo, fecha')
    .eq('tipo', 'recordatorio').not('usuario_id', 'is', null).gte('fecha', ahora).limit(500);
  lanzar(error);
  return new Set((data ?? []).map((e) => claveRecordatorio(e.titulo, e.fecha)));
}

/** ¿Ya tenés un recordatorio con este título y fecha? (antes de guardar otro). */
export async function existeRecordatorio(titulo: string, fechaIso: string): Promise<boolean> {
  if (MODO_DEMO) return db.eventos.some((e) => e.usuario_id != null && e.tipo === 'recordatorio' && claveRecordatorio(e.titulo, e.fecha) === claveRecordatorio(titulo, fechaIso));
  const { data, error } = await supabase.from('eventos').select('id')
    .eq('tipo', 'recordatorio').not('usuario_id', 'is', null).eq('titulo', titulo).eq('fecha', fechaIso).limit(1);
  lanzar(error);
  return (data ?? []).length > 0;
}

/** Cambia una fecha propia. Si la pasa a otra fecha futura (o el aviso a un momento que no pasó), la base vuelve a programar el recordatorio. */
export async function actualizarEvento(id: string, cambios: DatosEvento) {
  if (MODO_DEMO) {
    db.eventos = db.eventos.map((e) => {
      if (e.id !== id) return e;
      const nuevo = { ...e, ...cambios };
      return { ...nuevo, notificado: sigueAvisado(e, nuevo) };
    });
    return;
  }
  const { error } = await supabase.from('eventos').update(cambios).eq('id', id);
  lanzar(error);
}

export async function borrarEvento(id: string) {
  if (MODO_DEMO) {
    db.eventos = db.eventos.filter((e) => e.id !== id);
    return;
  }
  const { error } = await supabase.from('eventos').delete().eq('id', id);
  lanzar(error);
}

/* ------------------------------------------------------------------ */
/* Fechas en castellano                                                */
/* ------------------------------------------------------------------ */

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** 1 = lunes … 7 = domingo, como en la base. */
export const diaSemanaHoy = () => ((new Date().getDay() + 6) % 7) + 1;

export const hora = (t: string) => t.slice(0, 5);

export function fechaCorta(iso: string) {
  const f = new Date(iso);
  return `${DIAS_CORTOS[(f.getDay() + 6) % 7]} ${f.getDate()} ${MESES[f.getMonth()]}`;
}

/**
 * Una fecha sin hora se guarda al mediodía con 1 segundo (12:00:01): un examen
 * cargado con hora siempre tiene 0 segundos, así que no se confunden.
 */
export const HORA_SIN_ESPECIFICAR = { horas: 12, minutos: 0, segundos: 1 };
export function sinHora(iso: string) {
  const f = new Date(iso);
  return f.getHours() === HORA_SIN_ESPECIFICAR.horas && f.getMinutes() === HORA_SIN_ESPECIFICAR.minutos && f.getSeconds() === HORA_SIN_ESPECIFICAR.segundos;
}

/** "08:00", o "" si la fecha se cargó sin hora. */
export function horaDe(iso: string) {
  if (sinHora(iso)) return '';
  const f = new Date(iso);
  return `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
}

/** "Hoy", "Mañana", "En 5 días". */
export function cuentaRegresiva(iso: string) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const f = new Date(iso);
  f.setHours(0, 0, 0, 0);
  const dias = Math.round((f.getTime() - hoy.getTime()) / 86400000);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  return `En ${dias} días`;
}

export function diasHasta(iso: string) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const f = new Date(iso);
  f.setHours(0, 0, 0, 0);
  return Math.round((f.getTime() - hoy.getTime()) / 86400000);
}

export function partesFecha(iso: string) {
  const f = new Date(iso);
  return { dia: String(f.getDate()), mes: MESES[f.getMonth()].toUpperCase() };
}
