/**
 * Horarios de exámenes finales que publica el CEQ a partir del PDF de la
 * Dirección Académica (uno por carrera).
 */
import { Platform } from 'react-native';
import { reemplazarPdf } from '../lib/reemplazar-pdf';
import { conCuenta, supabase } from '../lib/supabase';
import { esDeTuPlan, mismaMateria, type FichaMateria, type FilaFinal } from '../lib/horario-finales';
import type { EstadoMateriaDb, FechaFinalDb, HorarioFinalesDb } from '../lib/tipos-db';
import { db, esperar, idDemo, MODO_DEMO, UID_DEMO } from './demo';
import { lanzar, textoError } from '../lib/errores';
import { conTituloSinPunto } from '../lib/separadores';
import { aplazosDeLaCursada, llamadosRestantes } from '../lib/finales';
import { isoDeFecha } from '../lib/calendario';
import { cambiosDeFecha, claveFinal, esElAgendado, sinRepetir, tituloEnAgenda, yaPaso, type ConNivel, type ExamenAgendado } from '../lib/elegir-finales';
import { agregarExamenes, AVISO_DEL_FINAL, sacarExamen, type FilaDeExamen, type Guardado } from '../lib/rendir';
import { sinHora } from './agenda';
import type { Cuenta } from '../lib/cuenta-abierta';

const BUCKET = 'horarios-finales';

export interface FechaEditable {
  materia: string;
  llamado: number;
  fecha: string;
  hora: string | null;
  aula: string | null;
  /** Planes de la mesa (vacío = todos los planes). */
  planes?: number[];
  semestre_opuesto?: boolean;
}

/* ---------------- Panel ---------------- */

export async function cargarHorariosAdmin(): Promise<HorarioFinalesDb[]> {
  if (MODO_DEMO) {
    await esperar();
    return [...db.horariosFinales].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const { data, error } = await supabase.from('horarios_finales').select('*').order('created_at', { ascending: false }).limit(100);
  lanzar(error);
  return (data ?? []).map(conTituloSinPunto);
}

export async function cargarHorario(id: string): Promise<{ horario: HorarioFinalesDb; fechas: FechaFinalDb[] } | null> {
  if (MODO_DEMO) {
    await esperar();
    const horario = db.horariosFinales.find((h) => h.id === id);
    return horario ? { horario, fechas: db.fechasFinales.filter((f) => f.horario_id === id) } : null;
  }
  const [rH, rF] = await Promise.all([
    supabase.from('horarios_finales').select('*').eq('id', id).maybeSingle(),
    supabase.from('fechas_finales').select('*').eq('horario_id', id).order('fecha').order('hora'),
  ]);
  lanzar(rH.error);
  lanzar(rF.error);
  return rH.data ? { horario: conTituloSinPunto(rH.data), fechas: rF.data ?? [] } : null;
}

/** Nombres de las materias de una carrera (todos sus planes), sin repetir. */
export async function materiasDeCarrera(carreraId: string, anioPlan?: number | null): Promise<string[]> {
  if (MODO_DEMO) return [...new Set(db.materias.map((m) => m.nombre))];
  const { data: planes, error } = await supabase.from('planes').select('id, anio').eq('carrera_id', carreraId);
  lanzar(error);
  // Con el plan que nombra el PDF se comparan solo sus materias; si la carrera no lo tiene, todas.
  const delPlan = anioPlan ? (planes ?? []).filter((p) => p.anio === anioPlan) : [];
  const ids = (delPlan.length ? delPlan : planes ?? []).map((p) => p.id);
  if (!ids.length) return [];
  const { data, error: e2 } = await supabase.from('materias').select('nombre').in('plan_id', ids).limit(2000);
  lanzar(e2);
  return [...new Set((data ?? []).map((m) => m.nombre))].sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Materias de una carrera con su plan, su número de orden (el que usa el
 * código de la planilla: IQ010 / IQ-07) y su nivel. Sirve para reconocer la
 * materia por el código cuando el OCR lee mal el nombre ("Cálculo Il"), y
 * para deducir el nivel de una hoja que no lo dice.
 */
export async function fichasDeMaterias(carreraId: string): Promise<FichaMateria[]> {
  if (MODO_DEMO) {
    return db.materias.map((m) => ({ nombre: m.nombre, plan: db.planes.find((p) => p.id === m.plan_id)?.anio ?? null, orden: m.orden ?? null, nivel: m.semestre ?? null }));
  }
  const { data: planes, error } = await supabase.from('planes').select('id, anio').eq('carrera_id', carreraId);
  lanzar(error);
  const ids = (planes ?? []).map((p) => p.id);
  if (!ids.length) return [];
  const { data, error: e2 } = await supabase.from('materias').select('nombre, plan_id, orden, semestre').in('plan_id', ids).limit(3000);
  lanzar(e2);
  const anio = new Map((planes ?? []).map((p) => [p.id, p.anio]));
  return (data ?? []).map((m) => ({ nombre: m.nombre, plan: anio.get(m.plan_id) ?? null, orden: m.orden ?? null, nivel: m.semestre ?? null }));
}

/** Años de los planes de una carrera (para elegir a qué plan corresponde un horario). */
export async function aniosDePlanes(carreraId: string): Promise<number[]> {
  if (MODO_DEMO) return [...new Set(db.planes.map((p) => p.anio).filter((a): a is number => a != null))];
  const { data, error } = await supabase.from('planes').select('anio').eq('carrera_id', carreraId);
  lanzar(error);
  return [...new Set((data ?? []).map((p) => p.anio).filter((a): a is number => a != null))].sort();
}

/** Bytes del PDF elegido con el selector de archivos. */
export async function bytesDeArchivo(asset: { uri: string; file?: File }): Promise<Uint8Array> {
  if (Platform.OS === 'web') {
    const buf = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
    return new Uint8Array(buf);
  }
  const { File } = await import('expo-file-system');
  return new File(asset.uri).bytes();
}

/** Crea el horario (borrador) con su PDF y sus fechas. */
export async function crearHorario(miCuenta: Cuenta, carreraId: string, titulo: string, pdf: Uint8Array | null, fechas: FechaEditable[]): Promise<string> {
  if (MODO_DEMO) {
    await esperar(400);
    const id = idDemo();
    const ahora = new Date().toISOString();
    db.horariosFinales.unshift({ id, carrera_id: carreraId, titulo, pdf_path: null, publicado: false, publicado_en: null, avisado_en: null, creado_por: UID_DEMO, created_at: ahora, updated_at: ahora });
    db.fechasFinales.push(...fechas.map((f) => ({ ...f, planes: f.planes ?? [], semestre_opuesto: Boolean(f.semestre_opuesto), id: idDemo(), horario_id: id, created_at: ahora })));
    return id;
  }
  let path: string | null = null;
  if (pdf) {
    path = `${carreraId}/${Date.now()}.pdf`;
    const cuerpo = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;
    const { error } = await conCuenta(miCuenta).storage.from(BUCKET).upload(path, cuerpo, { contentType: 'application/pdf', upsert: false });
    lanzar(error);
  }
  const { data, error } = await conCuenta(miCuenta).from('horarios_finales').insert({ carrera_id: carreraId, titulo: titulo.trim(), pdf_path: path }).select('id').single();
  if (error) {
    if (path) await conCuenta(miCuenta).storage.from(BUCKET).remove([path]).catch(() => undefined);
    lanzar(error);
  }
  try {
    await guardarFechas(miCuenta, data!.id, fechas);
  } catch (e) {
    // Que un reintento no deje un horario vacío de más.
    await conCuenta(miCuenta).from('horarios_finales').delete().eq('id', data!.id);
    if (path) await conCuenta(miCuenta).storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw e;
  }
  return data!.id;
}

export async function guardarFechas(miCuenta: Cuenta, horarioId: string, fechas: FechaEditable[]) {
  if (MODO_DEMO) {
    await esperar(300);
    const ahora = new Date().toISOString();
    db.fechasFinales = db.fechasFinales.filter((f) => f.horario_id !== horarioId);
    db.fechasFinales.push(...fechas.map((f) => ({ ...f, planes: f.planes ?? [], semestre_opuesto: Boolean(f.semestre_opuesto), id: idDemo(), horario_id: horarioId, created_at: ahora })));
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('guardar_fechas_finales', {
    p_horario: horarioId,
    p_fechas: fechas.map((f) => ({ materia: f.materia.trim(), llamado: f.llamado, fecha: f.fecha, hora: f.hora, aula: f.aula, planes: f.planes ?? [], semestre_opuesto: Boolean(f.semestre_opuesto) })),
  });
  lanzar(error);
}

/** Pone (o cambia) el PDF original de un horario ya guardado. Devuelve dónde quedó. */
export async function cambiarPdfHorario(miCuenta: Cuenta, h: Pick<HorarioFinalesDb, 'id' | 'pdf_path'>, carreraId: string, pdf: Uint8Array): Promise<string | null> {
  if (MODO_DEMO) {
    await esperar(300);
    return null;
  }
  const path = `${carreraId}/${Date.now()}.pdf`;
  const cuerpo = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;
  return reemplazarPdf({
    nuevo: path,
    anterior: h.pdf_path,
    subir: async () => lanzar((await conCuenta(miCuenta).storage.from(BUCKET).upload(path, cuerpo, { contentType: 'application/pdf', upsert: false })).error),
    guardar: async () => {
      const { error } = await conCuenta(miCuenta).from('horarios_finales').update({ pdf_path: path }).eq('id', h.id);
      // El código dice que contestó la base (si se corta la red no hay).
      if (error) throw Object.assign(new Error(textoError(error)), { code: error.code });
    },
    leer: async () => {
      const { data, error } = await supabase.from('horarios_finales').select('pdf_path').eq('id', h.id).single();
      lanzar(error);
      return data!.pdf_path;
    },
    borrar: (ruta) => conCuenta(miCuenta).storage.from(BUCKET).remove([ruta]),
  });
}

export async function renombrarHorario(miCuenta: Cuenta, id: string, titulo: string) {
  if (MODO_DEMO) {
    db.horariosFinales = db.horariosFinales.map((h) => (h.id === id ? { ...h, titulo } : h));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('horarios_finales').update({ titulo: titulo.trim() }).eq('id', id);
  lanzar(error);
}

export async function publicarHorario(miCuenta: Cuenta, id: string, notificar: boolean): Promise<number> {
  if (MODO_DEMO) {
    await esperar(300);
    db.horariosFinales = db.horariosFinales.map((h) => (h.id === id ? { ...h, publicado: true, publicado_en: h.publicado_en ?? new Date().toISOString(), avisado_en: h.avisado_en ?? (notificar ? new Date().toISOString() : null) } : h));
    return db.fechasFinales.filter((f) => f.horario_id === id).length;
  }
  const { data, error } = await conCuenta(miCuenta).rpc('publicar_horario_finales', { p_id: id, p_notificar: notificar });
  lanzar(error);
  return data as number;
}

export async function ocultarHorario(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    db.horariosFinales = db.horariosFinales.map((h) => (h.id === id ? { ...h, publicado: false } : h));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('horarios_finales').update({ publicado: false }).eq('id', id);
  lanzar(error);
}

export async function borrarHorario(miCuenta: Cuenta, h: HorarioFinalesDb) {
  if (MODO_DEMO) {
    db.horariosFinales = db.horariosFinales.filter((x) => x.id !== h.id);
    db.fechasFinales = db.fechasFinales.filter((x) => x.horario_id !== h.id);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('horarios_finales').delete().eq('id', h.id);
  lanzar(error);
  if (h.pdf_path) await conCuenta(miCuenta).storage.from(BUCKET).remove([h.pdf_path]).catch(() => undefined);
}

/** Enlace temporal (1 hora) al PDF original. */
export async function urlPdfHorario(path: string | null): Promise<string | null> {
  if (!path) return null;
  if (MODO_DEMO) return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** De las filas leídas del PDF a filas para guardar (las sin materia se descartan). */
export function filasParaGuardar(filas: (FilaFinal & { materia: string | null })[]): FechaEditable[] {
  return filas
    .filter((f): f is FilaFinal & { materia: string } => Boolean(f.materia))
    .map((f) => ({ materia: f.materia, llamado: f.llamado, fecha: f.fecha, hora: f.hora, aula: f.aula, planes: f.planes ?? [], semestre_opuesto: Boolean(f.opuesto) }));
}

/* ---------------- Estudiante ---------------- */

export interface FinalOficial extends FechaFinalDb {
  /** id de la materia en tu plan (si la tenés), para agregarla a la agenda. */
  materiaId: string | null;
  /** La cursás o la firmaste y todavía no la aprobaste. */
  tuya: boolean;
  estado: EstadoMateriaDb | null;
  /** El nivel de la materia en tu plan; null si no está en tu plan. Falta en lo guardado sin conexión por una versión anterior. */
  nivel?: number | null;
  optativa?: boolean;
  /** Ya no le quedan llamados en esta cursada (3 aplazos o los 3 llamados usados): tiene que recursar. */
  sinLlamados?: boolean;
  /** Este llamado está en tu agenda con una fecha u hora que el CEQ ya no publica: lo que dice la agenda. */
  cambio?: ExamenAgendado | null;
}

export interface MisFinales {
  horarios: HorarioFinalesDb[];
  fechas: FinalOficial[];
  /** Fechas que ya están en tu agenda (titulo|fecha). */
  enAgenda: Set<string>;
  /** Los exámenes de tu agenda, sean de la carrera que sean o cargados a mano (sin los de materias aprobadas). */
  examenes: ExamenAgendado[];
  /** Las materias de tu plan, para elegir el nivel aunque alguno no tenga fechas. `tuya`: la cursás o la firmaste. */
  plan?: (ConNivel & { tuya: boolean })[];
}

const PENDIENTES: EstadoMateriaDb[] = ['cursando', 'firmada'];
/** Se mira un poco para atrás: el CEQ puede publicar la fecha nueva cuando la vieja ya pasó (un final suspendido). */
const DIAS_ATRAS = 30;

export async function cargarMisFinales(carreraId: string | null | undefined, planId: string | null | undefined): Promise<MisFinales> {
  if (!carreraId) return { horarios: [], fechas: [], enAgenda: new Set(), examenes: [] };
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  const hoy = ayer.toISOString().slice(0, 10);
  const desde = new Date();
  desde.setDate(desde.getDate() - DIAS_ATRAS);
  const desdeDia = desde.toISOString().slice(0, 10);
  let horarios: HorarioFinalesDb[];
  let fechas: FechaFinalDb[];
  let materias: { id: string; nombre: string; semestre: number | null; grupo_optativa_id: string | null }[];
  let estados: { materia_id: string; estado: EstadoMateriaDb }[];
  let eventos: { id: string; titulo: string; fecha: string; tipo: string; materia_id: string | null }[];
  let misFinales: { materia_id: string; nota: number | null; tipo: string | null; llamado: number | null; cursada_anterior: boolean | null }[];
  let anioPlan: number | null = null;
  if (MODO_DEMO) {
    await esperar();
    horarios = db.horariosFinales.filter((h) => h.publicado && h.carrera_id === carreraId);
    fechas = db.fechasFinales.filter((f) => horarios.some((h) => h.id === f.horario_id) && f.fecha >= desdeDia);
    materias = db.materias;
    estados = db.estados;
    eventos = db.eventos.filter((e) => e.usuario_id === UID_DEMO && e.fecha >= desde.toISOString());
    misFinales = db.finales.map((f) => ({ materia_id: f.materia_id, nota: f.nota == null ? null : Number(f.nota), tipo: f.tipo ?? null, llamado: f.llamado, cursada_anterior: f.cursada_anterior ?? null }));
    anioPlan = db.planes.find((p) => p.id === planId)?.anio ?? null;
  } else {
    const rH = await supabase.from('horarios_finales').select('*').eq('carrera_id', carreraId).eq('publicado', true).order('publicado_en', { ascending: false }).limit(10);
    lanzar(rH.error);
    horarios = (rH.data ?? []).map(conTituloSinPunto);
    const ids = horarios.map((h) => h.id);
    const [rF, rM, rS, rE, rP, rX] = await Promise.all([
      ids.length
        ? supabase.from('fechas_finales').select('*').in('horario_id', ids).gte('fecha', desdeDia).order('fecha').order('hora').limit(2000)
        : Promise.resolve({ data: [], error: null }),
      planId ? supabase.from('materias').select('id, nombre, semestre, grupo_optativa_id').eq('plan_id', planId) : Promise.resolve({ data: [], error: null }),
      supabase.from('materias_estudiante').select('materia_id, estado'),
      supabase.from('eventos').select('id, titulo, fecha, tipo, materia_id').not('usuario_id', 'is', null).gte('fecha', desde.toISOString()).order('fecha').limit(1000),
      planId ? supabase.from('planes').select('anio').eq('id', planId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from('examenes_finales').select('materia_id, nota, tipo, llamado, cursada_anterior'),
    ]);
    lanzar(rF.error); lanzar(rM.error); lanzar(rS.error); lanzar(rE.error); lanzar(rX.error);
    misFinales = ((rX.data ?? []) as typeof misFinales).map((f) => ({ ...f, nota: f.nota == null ? null : Number(f.nota) }));
    fechas = (rF.data ?? []) as FechaFinalDb[];
    materias = (rM.data ?? []) as typeof materias;
    estados = (rS.data ?? []) as typeof estados;
    eventos = (rE.data ?? []) as typeof eventos;
    anioPlan = (rP.data as { anio: number | null } | null)?.anio ?? null;
  }
  // Solo las mesas de tu plan (las que no dicen plan valen para todos).
  fechas = fechas.filter((f) => esDeTuPlan(f, anioPlan));
  const estadoDe = new Map(estados.map((e) => [e.materia_id, e.estado]));
  const examenes = eventos
    .filter((e) => e.tipo === 'examen' && !(e.materia_id && estadoDe.get(e.materia_id) === 'aprobada'))
    .map((e): ExamenAgendado => {
      const d = new Date(e.fecha);
      return { id: e.id, titulo: e.titulo, materiaId: e.materia_id, materia: materias.find((m) => m.id === e.materia_id)?.nombre ?? null, fecha: isoDeFecha(d), hora: sinHora(e.fecha) ? null : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
    });
  const cambios = cambiosDeFecha(fechas, examenes);
  const esTuya = (estado: EstadoMateriaDb | null) => Boolean(estado && PENDIENTES.includes(estado));
  const lista: FinalOficial[] = fechas.filter((f) => f.fecha >= hoy).map((f) => {
    const m = materias.find((x) => mismaMateria(x.nombre, f.materia));
    const estado = m ? estadoDe.get(m.id) ?? null : null;
    const finalesDe = m ? misFinales.filter((x) => x.materia_id === m.id) : [];
    // Con 3 aplazos o los 3 llamados usados ya no puede rendir: tiene que recursar (Art. 62).
    const sinLlamados = finalesDe.length > 0 && (aplazosDeLaCursada(finalesDe).debeRecursar || llamadosRestantes(finalesDe) === 0);
    // Si ya cargó cómo le fue en ese llamado, la fecha de la agenda es la que rindió: no cambió nada.
    const rendido = finalesDe.some((x) => x.llamado === f.llamado && !x.cursada_anterior);
    const cambio = rendido || yaPaso(f) ? null : cambios.get(claveFinal(f)) ?? null;
    return { ...f, materiaId: m?.id ?? null, estado, tuya: esTuya(estado), nivel: m?.semestre ?? null, optativa: m?.grupo_optativa_id != null, sinLlamados, cambio };
  });
  lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.materia.localeCompare(b.materia, 'es'));
  const plan = materias.map((m) => ({ nivel: m.semestre, optativa: m.grupo_optativa_id != null, tuya: esTuya(estadoDe.get(m.id) ?? null) }));
  return { horarios, fechas: lista, enAgenda: new Set(eventos.map((e) => claveAgenda(e.titulo, e.fecha))), examenes, plan };
}

/** Fecha y hora del final (hora de Asunción; si no tiene hora, 07:00). */
export function fechaHoraFinal(f: Pick<FechaFinalDb, 'fecha' | 'hora'>): Date {
  const [a, m, d] = f.fecha.split('-').map(Number);
  const [h, min] = (f.hora ?? '07:00').split(':').map(Number);
  return new Date(a, m - 1, d, h, min);
}

const claveAgenda = (titulo: string, fecha: string) => `${titulo}|${new Date(fecha).toISOString().slice(0, 16)}`;
const claveDe = (f: FinalOficial) => claveAgenda(tituloEnAgenda(f), fechaHoraFinal(f).toISOString());
export const estaEnAgenda = (f: FinalOficial, enAgenda: Set<string>) => enAgenda.has(claveDe(f));

/** Los datos con esos finales ya guardados en la agenda, para mostrarlo sin esperar la recarga. */
export function anotarEnAgenda(d: MisFinales, lista: FinalOficial[]): MisFinales {
  const { nuevos, cambiados } = repartir(lista, d.enAgenda);
  const viejos = new Set(cambiados.map((c) => c.id));
  const agendado = (f: FinalOficial, id: string): ExamenAgendado => ({ id, titulo: tituloEnAgenda(f), materiaId: f.materiaId, materia: f.materia, fecha: f.fecha, hora: (f.hora ?? '07:00').slice(0, 5) });
  return {
    ...d,
    fechas: d.fechas.map((f) => (f.cambio && viejos.has(f.cambio.id) ? { ...f, cambio: null } : f)),
    enAgenda: new Set([...d.enAgenda, ...lista.map(claveDe)]),
    examenes: [...(d.examenes ?? []).filter((e) => !viejos.has(e.id)), ...cambiados.map((c) => agendado(c.f, c.id)), ...nuevos.map((f) => agendado(f, `nuevo:${claveDe(f)}`))],
  };
}

/** Los datos sin ese final en la agenda. */
export function sacarDeLosDatos(d: MisFinales, f: FinalOficial): MisFinales {
  const enAgenda = new Set(d.enAgenda);
  enAgenda.delete(claveDe(f));
  return { ...d, enAgenda, examenes: (d.examenes ?? []).filter((e) => !esElAgendado(e, f)) };
}

/** Saca de la agenda un final que ya no va a rendir y devuelve el recordatorio que tenía (null si ya no estaba). */
export async function sacarFinalDeAgenda(miCuenta: Cuenta, f: FinalOficial): Promise<number | null> {
  if (!f.materiaId) return null;
  const examen = { titulo: tituloEnAgenda(f), fecha: fechaHoraFinal(f).toISOString(), materia_id: f.materiaId };
  if (!MODO_DEMO) return sacarExamen(conCuenta(miCuenta), examen);
  await esperar(300);
  const suyos = db.eventos.filter((e) => e.usuario_id === UID_DEMO && e.tipo === 'examen' && e.materia_id === examen.materia_id && e.titulo === examen.titulo && e.fecha === examen.fecha);
  db.eventos = db.eventos.filter((e) => !suyos.includes(e));
  return suyos[0]?.aviso_minutos ?? null;
}

/** Qué se agrega y qué ya estaba con otra fecha. Una fecha de la agenda se cambia una sola vez: si eligió dos mesas del llamado, la otra se agrega. */
function repartir(lista: FinalOficial[], enAgenda: Set<string>): { nuevos: FinalOficial[]; cambiados: { f: FinalOficial; id: string }[] } {
  const nuevos: FinalOficial[] = [];
  const cambiados: { f: FinalOficial; id: string }[] = [];
  // La misma mesa en dos aulas (o en dos horarios publicados) es una sola fecha en la agenda.
  for (const f of sinRepetir(lista)) {
    const id = f.cambio?.id;
    // El cambio va primero: el final de la otra carrera puede tener el mismo título y justo esa fecha.
    if (id && !cambiados.some((c) => c.id === id)) cambiados.push({ f, id });
    else if (!estaEnAgenda(f, enAgenda)) nuevos.push(f);
  }
  return { nuevos, cambiados };
}

/**
 * Pone en la agenda los finales elegidos. Los nuevos entran con recordatorio un
 * día antes; a los que el CEQ les cambió la fecha se les corrige la que ya
 * tenían, sin tocar su recordatorio ni las otras fechas. `aviso`: el recordatorio
 * que tenía antes de sacarlo, para dejarlo igual.
 */
export async function agregarFinalesAAgenda(miCuenta: Cuenta, lista: FinalOficial[], enAgenda: Set<string>, aviso = AVISO_DEL_FINAL): Promise<Guardado> {
  const { nuevos, cambiados } = repartir(lista, enAgenda);
  const total = { nuevos: nuevos.length, cambiados: cambiados.length };
  const filas = nuevos.map((f) => filaDeAgenda(f, aviso));
  if (MODO_DEMO) {
    await esperar(300);
    for (const { f, id } of cambiados) db.eventos = db.eventos.map((e) => (e.id === id ? { ...e, fecha: fechaHoraFinal(f).toISOString(), notificado: false } : e));
    db.eventos.push(...filas.map((e) => ({ ...e, id: idDemo(), usuario_id: UID_DEMO, plan_id: null, notificado: false, created_at: new Date().toISOString() })));
    return total;
  }
  // Primero los cambios: si algo falla, repetirlos deja la misma fecha.
  for (const { f, id } of cambiados) {
    const { data, error } = await conCuenta(miCuenta).from('eventos').update({ fecha: fechaHoraFinal(f).toISOString() }).eq('id', id).select('id');
    lanzar(error);
    // La borró desde otro celular: se agrega.
    if (!data?.length) filas.push(filaDeAgenda(f, aviso));
  }
  await agregarExamenes(conCuenta(miCuenta), filas);
  return total;
}

const filaDeAgenda = (f: FinalOficial, aviso: number): FilaDeExamen => ({ materia_id: f.materiaId, tipo: 'examen', titulo: tituloEnAgenda(f), fecha: fechaHoraFinal(f).toISOString(), aviso_minutos: aviso });
