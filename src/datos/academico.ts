/**
 * Lectura y escritura de lo académico (malla, estados, firma) para las
 * pantallas. Usa Supabase, o los datos de ejemplo en modo demostración.
 * El cálculo vive en src/lib/progreso.ts y src/lib/firma.ts.
 */
import { finalesSinUbicar, llamadosUsados, periodoAlCambiar, periodoDe, recuReguDespuesDeFinal } from '../lib/finales';
import { estadoPorFinal } from '../lib/estado-por-final';
import type { FinalBruto } from '../lib/resumen-finales';
import { ASISTENCIA_CUMPLIDA, asistenciaParaCalculo, calcularFirmaConNotas, conParcialesMinimos, faltasContadas, sinGuardarConOrigen, type OrigenAsistencia, esSinClases, esSoloLaboratorio, estadoSinRespaldo, idPredefinido } from '../lib/firma-carga';
import { avisoFirmaSinRespaldo, faltaLaboratorio, pesosIguales, type Asistencia, type Evaluacion, type ReglaFirma } from '../lib/firma';
import { esSeminario, type EstadoEstudiante, type EstadoMateria, type GrupoOptativas, type Materia, type Prerrequisito, type UnidadAvance } from '../lib/progreso';
import type { EstadoGuardado, FinalGuardado, IntentoAImportar, PlanImportacion } from '../lib/extracto-ealu';
import type { IntentoFinal } from '../lib/finales';
import { aplicarRecuperatorio, aplicarRegularizacion, esRecuperatorio, esRegularizacion, REGLA_FCQ } from '../lib/reglamento-fcq';
import { conCuenta, supabase } from '../lib/supabase';
import { conLimite } from '../lib/reintento';
import { lecturaDeFirma } from '../lib/lectura-firma';
import type { AsistenciaDb, ComponenteDb, EvaluacionDb, ExamenFinalDb, GrupoOptativasDb, MateriaDb, Plan, PrerrequisitoDb, ReglaFirmaDb } from '../lib/tipos-db';
import { db, esperar, idDemo, MODO_DEMO, UID_DEMO } from './demo';
import { lanzar, textoError } from '../lib/errores';
import type { Cuenta } from '../lib/cuenta-abierta';
import { ultimaEscritura } from '../lib/escrituras';
import { esDeEstaCuenta, leerCacheYa, sellar, type Sello } from './cache';

export interface Malla {
  plan: Plan | null;
  carrera: string | null;
  materiasDb: MateriaDb[];
  materias: Materia[];
  grupos: GrupoOptativas[];
  prerrequisitos: Prerrequisito[];
  estados: Map<string, EstadoEstudiante>;
  reglas: ReglaFirmaDb[];
  unidad: UnidadAvance;
  /** Intentos de final (todos los llamados), para los promedios con y sin aplazos. */
  intentos: IntentoFinal[];
  /** Una materia por cada final rendido que espera la nota (cursada actual). */
  finalesPendientes: string[];
  /** Finales con lo mínimo para contar cuántos llamados quedan (puede faltar en datos guardados de antes). */
  finalesBrutos?: FinalBruto[];
}

const aMateria = (m: MateriaDb): Materia => ({ id: m.id, nombre: m.nombre, semestre: m.semestre, horas: m.horas, creditos: m.creditos, grupoOptativaId: m.grupo_optativa_id });
const aGrupo = (g: GrupoOptativasDb): GrupoOptativas => ({ id: g.id, nombre: g.nombre, cantidadExigida: g.cantidad_exigida });
const aPre = (p: PrerrequisitoDb): Prerrequisito => ({ materiaId: p.materia_id, requiereId: p.requiere_id, tipo: p.tipo });

export async function cargarMalla(planId: string, carreraId?: string | null): Promise<Malla> {
  let plan: Plan | null;
  let carrera: string | null;
  let materiasDb: MateriaDb[];
  let grupos: GrupoOptativasDb[];
  let pre: PrerrequisitoDb[];
  let reglas: ReglaFirmaDb[];
  let finalesDb: Pick<ExamenFinalDb, 'materia_id' | 'nota' | 'llamado' | 'periodo' | 'fecha' | 'tipo' | 'cursada_anterior'>[];
  let estadosDb: { materia_id: string; estado: EstadoMateria; nota_final: number | null; promedio_firma?: number | null; respaldo_recursada?: unknown; periodo?: string | null; semestre_opuesto?: boolean }[];

  if (MODO_DEMO) {
    await esperar();
    plan = db.planes.find((p) => p.id === planId) ?? null;
    carrera = db.carreras.find((c) => c.id === carreraId)?.nombre ?? null;
    materiasDb = db.materias.filter((m) => m.plan_id === planId);
    grupos = db.grupos.filter((g) => g.plan_id === planId);
    const ids = new Set(materiasDb.map((m) => m.id));
    pre = db.prerrequisitos.filter((p) => ids.has(p.materia_id));
    reglas = db.reglas.filter((r) => r.plan_id === planId);
    estadosDb = db.estados.filter((e) => ids.has(e.materia_id));
    finalesDb = db.finales.filter((f) => ids.has(f.materia_id));
  } else {
    const [rPlan, rCarrera, rMat, rGr, rReg] = await Promise.all([
      supabase.from('planes').select('*').eq('id', planId).maybeSingle(),
      carreraId ? supabase.from('carreras').select('nombre').eq('id', carreraId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from('materias').select('*').eq('plan_id', planId).order('semestre').order('orden'),
      supabase.from('grupos_optativas').select('*').eq('plan_id', planId),
      supabase.from('reglas_firma').select('*').eq('plan_id', planId),
    ]);
    lanzar(rPlan.error); lanzar(rCarrera.error); lanzar(rMat.error); lanzar(rGr.error); lanzar(rReg.error);
    plan = rPlan.data;
    carrera = (rCarrera.data as { nombre: string } | null)?.nombre ?? null;
    materiasDb = rMat.data ?? [];
    grupos = rGr.data ?? [];
    reglas = rReg.data ?? [];
    const ids = materiasDb.map((m) => m.id);
    if (ids.length) {
      const [rPre, rEst, rFin] = await Promise.all([
        supabase.from('prerrequisitos').select('*').in('materia_id', ids),
        supabase.from('materias_estudiante').select('materia_id, estado, nota_final, promedio_firma, respaldo_recursada, periodo, semestre_opuesto').in('materia_id', ids),
        supabase.from('examenes_finales').select('materia_id, nota, llamado, periodo, fecha, tipo, cursada_anterior').in('materia_id', ids),
      ]);
      lanzar(rPre.error); lanzar(rEst.error); lanzar(rFin.error);
      pre = rPre.data ?? [];
      estadosDb = (rEst.data ?? []) as typeof estadosDb;
      finalesDb = (rFin.data ?? []) as typeof finalesDb;
    } else {
      pre = [];
      estadosDb = [];
      finalesDb = [];
    }
  }

  const estados = new Map<string, EstadoEstudiante>(estadosDb.map((e) => [e.materia_id, {
      estado: e.estado,
      notaFinal: e.nota_final,
      promedioFirma: e.promedio_firma == null ? null : Number(e.promedio_firma),
      // Con la firma conservada en el semestre opuesto la materia sigue firmada: también se puede deshacer.
      puedeDeshacerRecursada: e.respaldo_recursada != null && (e.estado === 'cursando' || (e.estado === 'firmada' && (e.respaldo_recursada as { conserva_firma?: boolean }).conserva_firma === true)),
      periodo: e.periodo ?? null,
      semestreOpuesto: e.semestre_opuesto ?? false,
    }]));
  await bajarFirmasSinRespaldo(estados, materiasDb, reglas);

  return {
    plan,
    carrera,
    materiasDb,
    materias: materiasDb.map(aMateria),
    grupos: grupos.map(aGrupo),
    prerrequisitos: pre.map(aPre),
    estados,
    reglas,
    unidad: plan?.unidad_avance ?? 'materias',
    // Los llamados usados para regularizar no tienen nota: no son intentos de final.
    intentos: finalesDb
      .filter((f) => (f.tipo ?? 'final') === 'final' && f.nota != null)
      .map((f) => ({ materiaId: f.materia_id, nota: Number(f.nota), llamado: f.llamado, periodo: f.periodo, fecha: f.fecha })),
    // Para la vista general de finales que le quedan por materia.
    finalesBrutos: finalesDb.map((f) => ({ materia_id: f.materia_id, nota: f.nota == null ? null : Number(f.nota), llamado: f.llamado, tipo: f.tipo ?? null, cursada_anterior: f.cursada_anterior ?? null, periodo: f.periodo ?? null })),
    // Rendidos que esperan la nota (una materia por cada uno): cuentan como
    // rendidos, no como calificados.
    finalesPendientes: finalesDb.filter((f) => f.tipo === 'pendiente' && !f.cursada_anterior).map((f) => f.materia_id),
  };
}

/**
 * Una materia solo figura como firmada si sus notas lo respaldan. Si cargó
 * parciales y todavía no alcanzan para firmar (falta un parcial o el
 * laboratorio, o no llegan al mínimo), devuelve por qué; si no hay notas
 * cargadas (firma marcada a mano) o alcanzan, null.
 */
/**
 * Lo que dicen las notas cargadas sobre la firma, con un solo criterio para
 * el aviso de "firma sin respaldo" y el botón "Guardar firma" de la ficha
 * (auditoría externa): la asistencia vacía se da por cumplida y, si la materia
 * usa laboratorio, sin su nota no hay firma.
 */
export function firmaConNotas(f: DatosFirma, regla: ReglaFirma, tieneLaboratorio: boolean | null | undefined) {
  return calcularFirmaConNotas({
    regla, evaluacionesDb: f.evaluacionesDb, evaluaciones: f.evaluaciones,
    asistencia: aAsistencia(f.asistencia), asistenciaLab: aAsistencia(f.asistenciaLab),
    recuperado: f.recuperado, soloLaboratorio: f.soloLaboratorio, tieneLaboratorio,
  });
}

/** La lectura de la firma que muestran la ficha, la lista de Firma, Parciales e Inicio (ver lecturaDeFirma). */
export function leerFirma(f: DatosFirma, regla: ReglaFirma, m: { tieneLaboratorio: boolean | null | undefined; estado: EstadoMateria | undefined; semestreOpuesto?: boolean }) {
  return lecturaDeFirma({
    regla, cargadas: f.evaluacionesDb.map((e) => ({ ...aEvaluacion(e), falto: e.falto })), evaluaciones: f.evaluaciones,
    asistencia: aAsistencia(f.asistencia), asistenciaLab: aAsistencia(f.asistenciaLab), faltasLab: faltasContadas(f.asistenciaLab),
    recuperado: f.recuperado, soloLaboratorio: f.soloLaboratorio, tieneLaboratorio: m.tieneLaboratorio, estado: m.estado ?? 'pendiente', semestreOpuesto: m.semestreOpuesto,
  });
}

export function firmaSinRespaldo(f: DatosFirma, regla: ReglaFirma, tieneLaboratorio: boolean, bloqueo = false): string | null {
  if (!f.evaluacionesDb.some((e) => e.rendida)) return null;
  const { r, firma } = firmaConNotas(f, regla, tieneLaboratorio);
  if (firma) return null;
  const sinLab = faltaLaboratorio(f.evaluacionesDb, usaLaboratorio(f.evaluacionesDb, tieneLaboratorio));
  // Teoría y laboratorio alcanzan pero la asistencia contada no: el motivo es la asistencia, no las notas.
  const cumpleNotas = [r.teoria, r.laboratorio].every((c) => c == null || c.asegurado || (c.necesario == null && c.actual != null && c.actual >= c.minimo));
  const faltaAsistencia = [r.asistencia, r.asistenciaLab].some((x) => x != null && x.porcentaje != null && x.porcentaje < x.minimo);
  if (!r.firma && cumpleNotas && !sinLab && faltaAsistencia) {
    return bloqueo
      ? 'Todavía no podés marcarla como firmada: la asistencia que cargaste no llega al mínimo. Revisala en el detalle de la materia.'
      : 'La marcaste como firmada, pero la asistencia que cargaste no llega al mínimo. Mientras tanto figura como cursando: revisala en el detalle de la materia.';
  }
  return avisoFirmaSinRespaldo(f.evaluacionesDb, usaLaboratorio(f.evaluacionesDb, tieneLaboratorio), (e) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e), bloqueo)
    ?? (bloqueo
      ? 'Todavía no podés marcarla como firmada: los parciales que cargaste no llegan al mínimo para firmar. Revisá que estén bien.'
      : 'La marcaste como firmada, pero tus parciales cargados no llegan al mínimo para firmar. Mientras tanto figura como cursando: revisá que estén bien.');
}

/**
 * Antes de volver a cursar en el semestre opuesto: si la firma guardada no la
 * respaldan las notas (y por eso se ve como cursando), se guarda como cursando
 * para que la base no la conserve como si valiera.
 */
async function bajarFirmaGuardadaSinRespaldo(miCuenta: Cuenta, materiaId: string) {
  const { data: est } = await supabase.from('materias_estudiante').select('estado, semestre_opuesto').eq('materia_id', materiaId).maybeSingle();
  const e = est as { estado: EstadoMateria; semestre_opuesto: boolean | null } | null;
  if (e?.estado !== 'firmada' || e.semestre_opuesto) return;
  const { data: mat } = await supabase.from('materias').select('plan_id, tiene_laboratorio, nombre').eq('id', materiaId).maybeSingle();
  const m = mat as { plan_id: string; tiene_laboratorio: boolean; nombre: string } | null;
  if (!m || esSeminario(m.nombre)) return;
  const { data: reglas } = await supabase.from('reglas_firma').select('*').eq('plan_id', m.plan_id);
  const motivo = await motivoNoPuedeFirmar(materiaId, (reglas ?? []) as ReglaFirmaDb[], m.tiene_laboratorio);
  if (motivo) {
    // Cursando y sin el promedio de firma viejo: así coincide con lo que se ve y no queda un 55 % suelto.
    const r = await conCuenta(miCuenta).from('materias_estudiante').update({ estado: 'cursando', promedio_firma: null, nota_final: null }).eq('materia_id', materiaId);
    lanzar(r.error);
  }
}

/** Por qué no se puede marcar esta materia como firmada ahora (o null si se puede). */
export async function motivoNoPuedeFirmar(materiaId: string, reglas: ReglaFirmaDb[], tieneLaboratorio: boolean): Promise<string | null> {
  const f = (await cargarFirmas([materiaId])).get(materiaId);
  return f ? firmaSinRespaldo(f, reglaDe(reglas, materiaId) ?? REGLA_POR_DEFECTO, tieneLaboratorio, true) : null;
}

/**
 * Las materias guardadas como firmadas cuyas notas no lo
 * respaldan se muestran como cursando (y sin "Firmaste con X %") en todas las
 * pantallas. No se toca lo guardado: al cargar lo que falta, vuelve sola.
 */
async function bajarFirmasSinRespaldo(estados: Map<string, EstadoEstudiante>, materiasDb: MateriaDb[], reglas: ReglaFirmaDb[]) {
  const ids = materiasDb
    .filter((m) => {
      const e = estados.get(m.id);
      // La firma conservada en el semestre opuesto (y al recursar) no se recalcula.
      return e?.estado === 'firmada' && !e.semestreOpuesto && !e.puedeDeshacerRecursada && !esSeminario(m.nombre);
    })
    .map((m) => m.id);
  if (!ids.length) return;
  try {
    const firmas = await cargarFirmas(ids, { materias: materiasDb, reglas });
    for (const id of ids) {
      const f = firmas.get(id);
      const m = materiasDb.find((x) => x.id === id);
      if (!f || !m) continue;
      const aviso = firmaSinRespaldo(f, reglaDe(reglas, id) ?? REGLA_POR_DEFECTO, m.tiene_laboratorio);
      if (aviso) estados.set(id, estadoSinRespaldo(estados.get(id)!, aviso));
    }
  } catch {
    // Sin poder leer las notas se deja la firma como está guardada.
  }
}

export async function guardarEstadoMateria(miCuenta: Cuenta, materiaId: string, estado: EstadoMateria, notaFinal: number | null) {
  const nota = estado === 'aprobada' ? notaFinal : null;
  // Si deja de estar aprobada (por ejemplo, cargó un final por error y la
  // vuelve a marcar como firmada), se borran los finales aprobados de esta
  // cursada: si no, la nota seguiría contando en el promedio y la base la
  // volvería a aprobar. Los aplazos se conservan.
  const borrarAprobados = estado !== 'aprobada';
  if (MODO_DEMO) {
    await esperar(150);
    if (borrarAprobados) {
      db.finales = db.finales.filter((f) => !(f.materia_id === materiaId && !f.cursada_anterior && (f.tipo ?? 'final') === 'final' && f.nota != null && f.nota >= 2));
    }
    const previo = db.estados.find((e) => e.materia_id === materiaId);
    db.estados = db.estados.filter((e) => e.materia_id !== materiaId);
    if (estado !== 'pendiente') {
      const base = periodoAlCambiar(previo?.estado ?? null, previo?.periodo ?? null, estado);
      const periodo = estado === 'firmada' ? base ?? periodoDe() : base;
      db.estados.push({ usuario_id: UID_DEMO, materia_id: materiaId, estado, nota_final: nota, fecha: null, periodo, updated_at: new Date().toISOString(), semestre_opuesto: previo?.semestre_opuesto ?? false });
    }
    return;
  }
  // Una sola operación en la base: borrar los finales aprobados (si corresponde) y guardar el estado
  // van juntos o no va nada, para que un corte a mitad no deje la materia a medias.
  const previo = await supabase.from('materias_estudiante').select('estado, periodo').eq('materia_id', materiaId).maybeSingle();
  lanzar(previo.error);
  const antes = previo.data as { estado: EstadoMateria; periodo: string | null } | null;
  // Una materia aprobada por un final puede no tener semestre: al volver a firmada toma el actual (cursando no lleva semestre).
  const periodoBase = estado === 'pendiente' ? null : periodoAlCambiar(antes?.estado ?? null, antes?.periodo ?? null, estado);
  const periodo = estado === 'firmada' ? periodoBase ?? periodoDe() : periodoBase;
  const { error } = await conCuenta(miCuenta).rpc('cambiar_estado_materia', { p_materia: materiaId, p_estado: estado, p_nota: nota, p_periodo: periodo });
  lanzar(error);
}

/**
 * Guarda el promedio de firma de la materia. Si estaba pendiente o cursando
 * pasa a firmada; si ya estaba aprobada queda aprobada y solo se guarda el
 * promedio.
 */
export async function guardarFirma(miCuenta: Cuenta, materiaId: string, promedio: number) {
  if (MODO_DEMO) {
    await esperar(150);
    const previo = db.estados.find((e) => e.materia_id === materiaId);
    if (previo && previo.estado === 'aprobada') {
      previo.promedio_firma = promedio;
      return;
    }
    const periodo = previo?.estado === 'firmada' && previo.periodo ? previo.periodo : periodoDe();
    db.estados = db.estados.filter((e) => e.materia_id !== materiaId);
    db.estados.push({ usuario_id: UID_DEMO, materia_id: materiaId, estado: 'firmada', nota_final: null, fecha: null, periodo, updated_at: new Date().toISOString(), promedio_firma: promedio, semestre_opuesto: previo?.semestre_opuesto ?? false });
    return;
  }
  const { data, error } = await supabase.from('materias_estudiante').select('estado, periodo').eq('materia_id', materiaId).maybeSingle();
  lanzar(error);
  if ((data as { estado: EstadoMateria } | null)?.estado === 'aprobada') {
    const r = await conCuenta(miCuenta).from('materias_estudiante').update({ promedio_firma: promedio, respaldo_recursada: null }).eq('materia_id', materiaId);
    lanzar(r.error);
    return;
  }
  const r = await conCuenta(miCuenta)
    .from('materias_estudiante')
    .upsert({
      materia_id: materiaId, estado: 'firmada', nota_final: null, nota_desde_final: false, promedio_firma: promedio, respaldo_recursada: null,
      // Firmada desde la calculadora: queda como de este semestre (salvo que ya estuviera firmada).
      // Si ya estaba firmada pero sin semestre (de antes de guardarlo), toma este.
      periodo: (data as { estado: EstadoMateria; periodo: string | null } | null)?.estado === 'firmada' ? (data as { periodo: string | null }).periodo ?? periodoDe() : periodoDe(),
    }, { onConflict: 'usuario_id,materia_id' });
  lanzar(r.error);
}

/** Lo ya cargado: para no duplicar al importar y para detectar choques con el EALU. */
export async function cargarParaImportar(): Promise<{ existentes: IntentoAImportar[]; aprobadas: Set<string>; finales: FinalGuardado[]; estados: EstadoGuardado[] }> {
  const comoExistentes = (fs: FinalGuardado[]) => fs
    // Un importado corregido se reconoce por la nota original del extracto.
    .filter((f) => (f.nota_extracto ?? f.nota) != null)
    .map((f) => ({ materia_id: f.materia_id, fecha: f.fecha, nota: (f.nota_extracto ?? f.nota) as number }));
  if (MODO_DEMO) {
    await esperar(100);
    const finales = db.finales.map((f): FinalGuardado & { nota_extracto: number | null } => ({
      id: f.id, materia_id: f.materia_id, fecha: f.fecha, nota: f.nota, origen: f.origen, tipo: f.tipo, nota_extracto: f.nota_extracto ?? null, version: f.version ?? 1, cursada_anterior: f.cursada_anterior ?? false,
    }));
    return {
      existentes: comoExistentes(finales),
      aprobadas: new Set(db.estados.filter((e) => e.estado === 'aprobada').map((e) => e.materia_id)),
      finales,
      estados: db.estados.map((e) => ({ materia_id: e.materia_id, estado: e.estado, nota_final: e.nota_final ?? null, nota_desde_final: e.nota_desde_final })),
    };
  }
  const [intentos, estados] = await Promise.all([
    supabase.from('examenes_finales').select('id, materia_id, fecha, nota, nota_extracto, origen, tipo, version, cursada_anterior'),
    supabase.from('materias_estudiante').select('materia_id, estado, nota_final, nota_desde_final'),
  ]);
  lanzar(intentos.error);
  lanzar(estados.error);
  const finales = (intentos.data ?? []) as (FinalGuardado & { nota_extracto: number | null })[];
  const est = (estados.data ?? []) as EstadoGuardado[];
  return {
    existentes: comoExistentes(finales),
    aprobadas: new Set(est.filter((e) => e.estado === 'aprobada').map((e) => e.materia_id)),
    finales,
    estados: est,
  };
}

/**
 * Error de una importación que quedó a medias: los finales se guardaron
 * pero las aprobadas sin nota no. Reintentar completa lo que falta (se
 * vuelve a leer lo guardado, así que no se duplica nada).
 */
export class ImportacionParcial extends Error {
  constructor(public finalesGuardados: number, public aprobadasFaltantes: number, causa: string) {
    super(`Se guardaron ${finalesGuardados} finales, pero no las ${aprobadasFaltantes} materias aprobadas sin nota (${causa}). Tocá Importar de nuevo para completarlas: lo que ya está no se duplica.`);
    this.name = 'ImportacionParcial';
  }
}

/**
 * Carga lo que salió del extracto del EALU. Los finales van a
 * examenes_finales (la base aprueba la materia con esa nota); las aprobadas
 * sin nota se marcan aprobadas sin tocar las que ya lo estaban. Si falla lo
 * primero, no se guardó nada; si falla lo segundo, lanza ImportacionParcial
 * diciendo exactamente qué quedó guardado.
 */
export async function importarExtracto(miCuenta: Cuenta, plan: PlanImportacion) {
  if (MODO_DEMO) {
    await esperar(200);
    const hoy = new Date().toISOString();
    // Los intentos quedan guardados como en la base (para reimportar igual que en producción).
    for (const i of plan.intentos) {
      db.finales.push({ id: idDemo(), usuario_id: UID_DEMO, materia_id: i.materia_id, periodo: null, llamado: null, fecha: i.fecha, nota: i.nota, created_at: hoy, version: 1, origen: 'extracto', nota_extracto: i.nota });
    }
    const aprobar = (materia_id: string, nota: number | null, fecha: string | null) => {
      const periodo = db.estados.find((e) => e.materia_id === materia_id)?.periodo ?? null;
      db.estados = db.estados.filter((e) => e.materia_id !== materia_id);
      db.estados.push({ usuario_id: UID_DEMO, materia_id, estado: 'aprobada', nota_final: nota, fecha, periodo, updated_at: hoy });
    };
    // Lo cargado a mano que se reemplaza por el EALU.
    const sacados = new Set(plan.borrar.map((b) => b.id));
    const afectadas = new Set(db.finales.filter((f) => sacados.has(f.id)).map((f) => f.materia_id));
    db.finales = db.finales.filter((f) => !sacados.has(f.id));
    // Como recalcular_final: la materia queda con la mejor nota aprobada que queda.
    afectadas.forEach((m) => {
      const mejor = Math.max(0, ...db.finales.filter((f) => f.materia_id === m && (f.nota ?? 0) >= 2).map((f) => f.nota as number));
      const e = db.estados.find((x) => x.materia_id === m);
      if (e && mejor) e.nota_final = mejor;
    });
    // Como el trigger de la base: aprueba con la mejor nota aprobada (≥ 2).
    const mejor = new Map<string, IntentoAImportar>();
    for (const i of plan.intentos) {
      if (i.nota < 2) continue;
      const m = mejor.get(i.materia_id);
      if (!m || i.nota > m.nota) mejor.set(i.materia_id, i);
    }
    mejor.forEach((i) => aprobar(i.materia_id, i.nota, i.fecha));
    plan.aprobadasSinNota.forEach((m) => aprobar(m, null, null));
    return;
  }
  if (plan.intentos.length) {
    // Conservan el origen y la nota del extracto: si después se corrige la
    // nota, reimportar no los vuelve a cargar.
    const { error } = await conCuenta(miCuenta).from('examenes_finales').insert(plan.intentos.map((i) => ({ ...i, origen: 'extracto' as const, nota_extracto: i.nota })));
    lanzar(error);
  }
  if (plan.borrar.length) {
    // Primero se carga lo del EALU y después se saca lo cargado a mano que lo contradecía:
    // si algo falla, la nota del EALU ya quedó y no se pierde nada.
    // Con el control de versión: si otro dispositivo lo cambió, no se pisa.
    for (const b of plan.borrar) {
      const { error } = await conCuenta(miCuenta).rpc('borrar_final', { p_id: b.id, p_version: b.version });
      if (error) throw new Error(`Lo del EALU se guardó, pero no pudimos sacar una nota que habías cargado a mano (${textoError(error)}). Volvé a la lista y tocá Importar de nuevo.`);
    }
  }
  if (plan.aprobadasSinNota.length) {
    const { error } = await conCuenta(miCuenta)
      .from('materias_estudiante')
      .upsert(
        plan.aprobadasSinNota.map((materia_id) => ({ materia_id, estado: 'aprobada' as const, nota_final: null, nota_desde_final: false })),
        { onConflict: 'usuario_id,materia_id' },
      );
    if (error && plan.intentos.length) throw new ImportacionParcial(plan.intentos.length, plan.aprobadasSinNota.length, textoError(error));
    lanzar(error);
  }
}

/**
 * Quita los aplazos que el estudiante eligió después de comparar con el
 * EALU. Cada uno se borra con su versión: si otro dispositivo lo cambió, no
 * se pisa. Si falla a la mitad, dice cuántos se quitaron.
 */
export async function quitarAplazos(miCuenta: Cuenta, lista: { id: string; version: number }[]): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    const ids = new Set(lista.map((a) => a.id));
    db.finales = db.finales.filter((f) => !(ids.has(f.id) && (f.nota ?? 0) < 2));
    return;
  }
  let hechos = 0;
  for (const a of lista) {
    const { error } = await conCuenta(miCuenta).rpc('borrar_final', { p_id: a.id, p_version: a.version });
    if (error) {
      throw new Error(hechos
        ? `Se quitaron ${hechos} de ${lista.length} aplazos, pero no el resto (${textoError(error)}). Probá de nuevo: los que ya se quitaron no se tocan.`
        : `No pudimos quitar los aplazos (${textoError(error)}).`);
    }
    hechos++;
  }
}

export interface CambioEstado {
  materiaId: string;
  estado: EstadoMateria;
  notaFinal: number | null;
}

/**
 * Guarda muchos estados de una sola vez (las que se eligen como cursando en la Agenda).
 * No exige prerrequisitos: quien carga en bloque su historial ya los cumplió.
 */
export async function guardarEstadosEnBloque(miCuenta: Cuenta, cambios: CambioEstado[], opciones: { soloNuevas?: boolean } = {}) {
  if (!cambios.length) return;
  const borrar = cambios.filter((c) => c.estado === 'pendiente').map((c) => c.materiaId);
  const guardar = cambios
    .filter((c) => c.estado !== 'pendiente')
    .map((c) => ({ materia_id: c.materiaId, estado: c.estado, nota_final: c.estado === 'aprobada' ? c.notaFinal : null, nota_desde_final: false, respaldo_recursada: null }));
  if (MODO_DEMO) {
    await esperar(250);
    const tocadas = new Set(cambios.map((c) => c.materiaId));
    const existentes = new Set(db.estados.map((e) => e.materia_id));
    const previos = new Map(db.estados.map((e) => [e.materia_id, e.periodo]));
    if (!opciones.soloNuevas) db.estados = db.estados.filter((e) => !tocadas.has(e.materia_id));
    for (const g of guardar) {
      if (opciones.soloNuevas && existentes.has(g.materia_id)) continue;
      // Igual que el upsert de la base: el periodo que ya tenía se conserva.
      db.estados.push({ usuario_id: UID_DEMO, ...g, fecha: null, periodo: previos.get(g.materia_id) ?? null, updated_at: new Date().toISOString() });
    }
    return;
  }
  if (guardar.length) {
    const { error } = await conCuenta(miCuenta).from('materias_estudiante').upsert(guardar, { onConflict: 'usuario_id,materia_id', ignoreDuplicates: !!opciones.soloNuevas });
    lanzar(error);
  }
  if (borrar.length) {
    const { error } = await conCuenta(miCuenta).from('materias_estudiante').delete().in('materia_id', borrar);
    lanzar(error);
  }
}

/** Una materia que "Marcar las que curso" pasó a Cursando, y cómo estaba antes. */
export interface CursandoMarcada {
  materiaId: string;
  antes: 'sin_registro' | 'pendiente';
}

/**
 * Marca como "Cursando" solo las materias sin estado o en "pendiente"; las que ya
 * tienen otro estado (por ejemplo, cargado desde otro equipo) no se tocan.
 * Devuelve las que cambió de verdad, para avisar bien y poder deshacer solo esas.
 */
export async function marcarCursandoEnBloque(miCuenta: Cuenta, ids: string[]): Promise<CursandoMarcada[]> {
  if (!ids.length) return [];
  if (MODO_DEMO) {
    await esperar(250);
    const hechas: CursandoMarcada[] = [];
    for (const id of ids) {
      const e = db.estados.find((x) => x.materia_id === id);
      if (!e) {
        db.estados.push({ usuario_id: UID_DEMO, materia_id: id, estado: 'cursando', nota_final: null, nota_desde_final: false, fecha: null, periodo: null, updated_at: new Date().toISOString() });
        hechas.push({ materiaId: id, antes: 'sin_registro' });
      } else if (e.estado === 'pendiente') {
        e.estado = 'cursando';
        hechas.push({ materiaId: id, antes: 'pendiente' });
      }
    }
    return hechas;
  }
  // Primero las que tienen fila en "pendiente"; después se crean las que no tienen fila.
  const r1 = await conCuenta(miCuenta).from('materias_estudiante').update({ estado: 'cursando' }).in('materia_id', ids).eq('estado', 'pendiente').select('materia_id');
  lanzar(r1.error);
  const r2 = await conCuenta(miCuenta).from('materias_estudiante')
    .upsert(ids.map((id) => ({ materia_id: id, estado: 'cursando' as const, nota_final: null, nota_desde_final: false, respaldo_recursada: null })), { onConflict: 'usuario_id,materia_id', ignoreDuplicates: true })
    .select('materia_id');
  lanzar(r2.error);
  return [
    ...(r1.data ?? []).map((x) => ({ materiaId: x.materia_id as string, antes: 'pendiente' as const })),
    ...(r2.data ?? []).map((x) => ({ materiaId: x.materia_id as string, antes: 'sin_registro' as const })),
  ];
}

/** Deshace "Marcar las que curso": solo las que siguen en Cursando vuelven a como estaban. */
export async function deshacerCursando(miCuenta: Cuenta, marcadas: CursandoMarcada[]) {
  const sinRegistro = marcadas.filter((m) => m.antes === 'sin_registro').map((m) => m.materiaId);
  const pendientes = marcadas.filter((m) => m.antes === 'pendiente').map((m) => m.materiaId);
  if (MODO_DEMO) {
    await esperar(250);
    db.estados = db.estados.filter((e) => !(sinRegistro.includes(e.materia_id) && e.estado === 'cursando'));
    for (const e of db.estados) if (pendientes.includes(e.materia_id) && e.estado === 'cursando') e.estado = 'pendiente';
    return;
  }
  if (sinRegistro.length) {
    const { error } = await conCuenta(miCuenta).from('materias_estudiante').delete().in('materia_id', sinRegistro).eq('estado', 'cursando');
    lanzar(error);
  }
  if (pendientes.length) {
    const { error } = await conCuenta(miCuenta).from('materias_estudiante').update({ estado: 'pendiente' }).in('materia_id', pendientes).eq('estado', 'cursando');
    lanzar(error);
  }
}

/** Intentos de final de una materia (todos los periodos). */
export async function cargarFinales(materiaId: string): Promise<ExamenFinalDb[]> {
  if (MODO_DEMO) {
    await esperar(100);
    return db.finales.filter((f) => f.materia_id === materiaId);
  }
  // Con la red trabada no se queda "Cargando…" para siempre: a los 20 s falla como error de red y la pantalla ofrece Reintentar.
  const { data, error } = await conLimite(Promise.resolve(supabase.from('examenes_finales').select('*').eq('materia_id', materiaId).order('periodo').order('llamado')), LIMITE_FINALES_MS);
  lanzar(error);
  return (data ?? []) as ExamenFinalDb[];
}
/** Los finales de todas las materias, leídos de una vez y solo en memoria. */
let finalesLeidos: { lista: ExamenFinalDb[]; sello: Sello } | null = null;
/** Los deja leídos antes de entrar a una materia, para que el historial no aparezca tarde. Si no se puede, se leen al entrar. */
export async function adelantarFinales(): Promise<void> {
  const sello = sellar();
  let lista: ExamenFinalDb[];
  if (MODO_DEMO) lista = [...db.finales];
  else {
    const { data, error } = await supabase.from('examenes_finales').select('*').order('periodo').order('llamado');
    if (error) return;
    lista = (data ?? []) as ExamenFinalDb[];
  }
  if (esDeEstaCuenta(sello)) finalesLeidos = { lista, sello };
}
/** Los finales ya leídos de una materia, si son de la cuenta abierta y no se guardó nada desde que se pidieron. */
export function finalesYa(materiaId: string): ExamenFinalDb[] | null {
  const suyos = leerCacheYa<ExamenFinalDb[]>(`finales:${materiaId}`);
  const deTodas = finalesLeidos && esDeEstaCuenta(finalesLeidos.sello) ? finalesLeidos : null;
  if (deTodas && deTodas.sello.t > Math.max(ultimaEscritura(), suyos?.guardado ?? 0)) return deTodas.lista.filter((f) => f.materia_id === materiaId);
  return suyos && suyos.guardado > ultimaEscritura() ? suyos.valor : null;
}

/** Cuánto se espera la lista de finales de una materia antes de darla por perdida. */
export const LIMITE_FINALES_MS = 20_000;

/** Todos los finales con nota 1 de la cuenta, de cualquier materia (para verlos y quitarlos desde Estadísticas). */
export async function cargarAplazos(): Promise<ExamenFinalDb[]> {
  if (MODO_DEMO) {
    await esperar(100);
    return db.finales.filter((f) => (f.tipo ?? 'final') === 'final' && f.nota != null && f.nota < 2);
  }
  const { data, error } = await supabase.from('examenes_finales').select('*').eq('tipo', 'final').lt('nota', 2).order('periodo').order('llamado');
  lanzar(error);
  return (data ?? []) as ExamenFinalDb[];
}

export const ERROR_REGU_TRAS_FINAL = 'Ya rendiste un final: después no se puede rendir Recu ni Regu. Si te equivocaste, corregí ese resultado.';
const ERROR_UN_RECU_O_REGU = 'Ya usaste el Recu o la Regu en otro semestre de esta cursada. Se usa uno solo.';
export const ERROR_DESACTUALIZADO = 'Ese resultado cambió en otro dispositivo. Volvé a abrir la materia para ver lo último.';
const ERROR_TOPE = 'Ya registraste los 3 finales de esta materia en esta cursada (Art. 62).';

/** Identificador nuevo (UUID v4). Se genera una vez por formulario: un reintento guarda la misma fila. */
export function nuevoId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Errores de las funciones de finales de la base, en castellano. */
function errorDeFinales(error: { code?: string; message: string } | null | undefined) {
  if (!error) return;
  if (error.code === '23505' && error.message.includes('recu_o_regu')) throw new Error(ERROR_UN_RECU_O_REGU);
  if (/guardar_final|borrar_final|guardar_parcial|borrar_parcial/.test(error.message) && /function|función|schema cache/i.test(error.message)) {
    throw new Error('Falta actualizar la base del CEQ para guardar finales. Avisale al CEQ y probá más tarde.');
  }
  lanzar(error);
}

/** En modo demo, lo que hace el trigger de la base (`recalcular_final`), con la misma regla de `src/lib`. */
function recalcularDemo(materiaId: string) {
  const notas = db.finales.filter((f) => f.materia_id === materiaId && (f.tipo ?? 'final') === 'final' && !f.cursada_anterior && f.nota != null).map((f) => f.nota as number);
  const i = db.estados.findIndex((x) => x.materia_id === materiaId);
  const actual = i >= 0 ? db.estados[i] : null;
  const nuevo = estadoPorFinal(actual, notas);
  if (nuevo === actual) return;
  if (nuevo == null) {
    db.estados.splice(i, 1);
    return;
  }
  const fila = { ...(actual ?? { usuario_id: UID_DEMO, materia_id: materiaId, fecha: null, periodo: null }), ...nuevo, updated_at: new Date().toISOString() } as (typeof db.estados)[number];
  if (i >= 0) db.estados[i] = fila;
  else db.estados.push(fila);
}

/** En modo demo, los controles que hace la base (tope de 3 y orden Recu/Regu). */
function validarDemo(materiaId: string) {
  const actuales = db.finales.filter((f) => f.materia_id === materiaId && !f.cursada_anterior);
  if (llamadosUsados(actuales) > 3) throw new Error(ERROR_TOPE);
  if (actuales.filter((f) => f.tipo === 'recuperatorio' || f.tipo === 'regularizacion').length > 1) throw new Error(ERROR_UN_RECU_O_REGU);
  if (recuReguDespuesDeFinal(actuales.filter((f) => f.periodo != null && f.llamado != null))) throw new Error(ERROR_REGU_TRAS_FINAL);
}

/** Corre `cambio` sobre los finales de la demo y lo deshace si no pasa los controles. */
async function transaccionDemo(materiaId: string, cambio: () => void) {
  await esperar(150);
  const antes = db.finales.map((f) => ({ ...f }));
  const evalsAntes = db.evaluaciones.map((e) => ({ ...e }));
  try {
    cambio();
    validarDemo(materiaId);
  } catch (e) {
    db.finales = antes;
    db.evaluaciones = evalsAntes;
    throw e;
  }
  recalcularDemo(materiaId);
}

export interface DatosResultado {
  /** Null con llamado null: final con nota sin ubicar ("No recuerdo el llamado"). */
  periodo: string | null;
  llamado: 1 | 2 | 3 | null;
  tipo: 'final' | 'pendiente' | 'ausente';
  nota: number | null;
  porcentaje: number | null;
  fecha: string | null;
  semestre_opuesto: boolean;
}

/**
 * Crea o corrige UN resultado de final, por su ID y con su versión: si otro
 * dispositivo lo cambió, no se pisa (ERROR_DESACTUALIZADO). Si el llamado
 * elegido lo ocupa otro resultado (que la app mostró), se reemplaza en la
 * misma transacción. Corregir un final importado lo ubica, no lo duplica;
 * conserva su origen y la nota del extracto. Con `{ cursadaAnterior: true }`
 * un importado pasa a una cursada anterior (no gasta un final de esta).
 */
export async function guardarResultadoFinal(
  miCuenta: Cuenta, materiaId: string,
  fila: ExamenFinalDb | null,
  datos: DatosResultado | { cursadaAnterior: true },
  reemplaza?: ExamenFinalDb | null,
) {
  const anterior = 'cursadaAnterior' in datos;
  if (MODO_DEMO) {
    await transaccionDemo(materiaId, () => {
      const actual = fila ? db.finales.find((f) => f.id === fila.id) : null;
      if (fila && !actual) throw new Error(ERROR_DESACTUALIZADO);
      if (actual && (actual.version ?? 1) !== (fila!.version ?? 1)) throw new Error(ERROR_DESACTUALIZADO);
      if (anterior) {
        if (!actual || actual.origen !== 'extracto') throw new Error('Solo un final importado del extracto se puede pasar a una cursada anterior.');
        if ((actual.nota ?? 0) >= 2) throw new Error('Con ese final aprobaste la materia: no puede ser de una cursada anterior.');
        Object.assign(actual, { cursada_anterior: true, version: (actual.version ?? 1) + 1 });
        return;
      }
      const ocupante = datos.llamado == null ? undefined : db.finales.find((f) => f.materia_id === materiaId && !f.cursada_anterior && f.periodo === datos.periodo && f.llamado === datos.llamado && f.id !== fila?.id);
      if (ocupante) {
        if (ocupante.tipo === 'recuperatorio' || ocupante.tipo === 'regularizacion') throw new Error('Ese llamado lo usaste para el Recu o la Regu. Elegí otro, o cambialo desde "Parciales y firma".');
        if (ocupante.id !== reemplaza?.id || (ocupante.version ?? 1) !== (reemplaza.version ?? 1)) throw new Error(ERROR_DESACTUALIZADO);
        db.finales = db.finales.filter((f) => f.id !== ocupante.id);
      }
      if (actual) Object.assign(actual, datos, { version: (actual.version ?? 1) + 1 });
      else db.finales.push({ id: idDemo(), usuario_id: UID_DEMO, materia_id: materiaId, created_at: new Date().toISOString(), cursada_anterior: false, version: 1, origen: 'manual', ...datos });
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('guardar_final', {
    p_materia: materiaId,
    p_id: fila?.id ?? null,
    p_version: fila ? fila.version ?? 1 : null,
    p_fila: anterior ? { cursada_anterior: true } : { ...datos },
    p_reemplaza: reemplaza?.id ?? null,
    p_reemplaza_version: reemplaza ? reemplaza.version ?? 1 : null,
  });
  errorDeFinales(error);
}

/** Borra un resultado de final por su ID (si nadie lo cambió desde que se mostró). */
export async function borrarResultadoFinal(miCuenta: Cuenta, materiaId: string, fila: ExamenFinalDb) {
  if (MODO_DEMO) {
    await transaccionDemo(materiaId, () => {
      const actual = db.finales.find((f) => f.id === fila.id);
      if (!actual) return;
      if ((actual.version ?? 1) !== (fila.version ?? 1)) throw new Error(ERROR_DESACTUALIZADO);
      db.finales = db.finales.filter((f) => f.id !== fila.id);
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('borrar_final', { p_id: fila.id, p_version: fila.version ?? 1 });
  errorDeFinales(error);
}

/**
 * Volver a cursar una materia, en un solo paso en la base: se guarda un
 * respaldo, se borran los parciales y la asistencia de teoría, la firma
 * guardada se borra y los finales quedan como de una cursada anterior. La
 * materia vuelve a "cursando". Se puede deshacer con deshacerRecursada.
 * El laboratorio se conserva si no llegó a la firma (Art. 45); con
 * `tambienLaboratorio` (3 aplazos o firma vencida, Art. 62, o laboratorio
 * desaprobado) se borran también sus notas y su asistencia.
 */
export async function recursarMateria(miCuenta: Cuenta, materiaId: string, tambienLaboratorio = false) {
  if (MODO_DEMO) {
    await esperar(200);
    const e = db.estados.find((x) => x.materia_id === materiaId);
    if (e?.estado === 'aprobada') throw new Error('Ya aprobaste esta materia');
    if (e?.estado === 'cursando' && e.respaldo_recursada && !e.semestre_opuesto && !recursadaConDatosDemo(materiaId, e.respaldo_recursada as RespaldoDemo)) throw new Error('Ya marcaste que volvés a cursar esta materia');
    const respaldo = {
      laboratorio: tambienLaboratorio,
      estado: e?.estado ?? 'pendiente',
      nota_final: e?.nota_final ?? null,
      nota_desde_final: e?.nota_desde_final ?? false,
      promedio_firma: e?.promedio_firma ?? null,
      evaluaciones: db.evaluaciones.filter((x) => x.materia_id === materiaId && (x.componente === 'teoria' || tambienLaboratorio)),
      asistencia: db.asistencias.find((a) => a.materia_id === materiaId && a.componente === 'teoria') ?? null,
      asistencia_lab: tambienLaboratorio ? db.asistencias.find((a) => a.materia_id === materiaId && a.componente === 'laboratorio') ?? null : null,
      finales: db.finales.filter((f) => f.materia_id === materiaId && !f.cursada_anterior).map((f) => f.id),
    };
    db.evaluaciones = db.evaluaciones.filter((x) => !(x.materia_id === materiaId && (x.componente === 'teoria' || tambienLaboratorio)));
    db.asistencias = db.asistencias.filter((a) => !(a.materia_id === materiaId && (a.componente === 'teoria' || tambienLaboratorio)));
    for (const f of db.finales) if (f.materia_id === materiaId) f.cursada_anterior = true;
    const cambios = { estado: 'cursando' as const, nota_final: null, promedio_firma: null, nota_desde_final: false, respaldo_recursada: { ...respaldo, semestre_opuesto: e?.semestre_opuesto ?? false }, semestre_opuesto: false };
    if (e) Object.assign(e, cambios);
    else db.estados.push({ usuario_id: UID_DEMO, materia_id: materiaId, fecha: null, periodo: null, updated_at: new Date().toISOString(), ...cambios });
    return;
  }
  // El segundo dato va solo si hace falta: así, con la base sin la migración 20261231010000, el resto sigue andando.
  const { error } = await conCuenta(miCuenta).rpc('recursar_materia', tambienLaboratorio ? { p_materia: materiaId, p_laboratorio: true } : { p_materia: materiaId });
  if (tambienLaboratorio && error?.code === 'PGRST202') throw new Error('Falta actualizar la base del CEQ para cursar de nuevo el laboratorio. Avisale al CEQ y probá más tarde.');
  lanzar(error);
}

/**
 * Volver a cursar en el semestre opuesto (Art. 7 c y 23). Con la firma ya
 * registrada se conserva (y sus parciales: no se rinden de nuevo); sin firma,
 * ni con Regu o Recu, se anulan los parciales teóricos. El laboratorio, la
 * asistencia y los finales de la cursada se conservan (los tres llamados se
 * comparten). Sin recuperatorio.
 * Se puede deshacer con deshacerRecursada.
 */
export async function cursarSemestreOpuesto(miCuenta: Cuenta, materiaId: string) {
  if (!MODO_DEMO) await bajarFirmaGuardadaSinRespaldo(miCuenta, materiaId);
  if (MODO_DEMO) {
    await esperar(200);
    const e = db.estados.find((x) => x.materia_id === materiaId);
    if (e?.estado === 'aprobada') throw new Error('Ya aprobaste esta materia');
    if (e?.respaldo_recursada && (e.semestre_opuesto || (e.estado === 'cursando' && !recursadaConDatosDemo(materiaId, e.respaldo_recursada as RespaldoDemo)))) throw new Error('Ya marcaste que volvés a cursar esta materia');
    // Igual que la base: el Recu y la Regu no gastan un final.
    const actuales = db.finales.filter((f) => f.materia_id === materiaId && !f.cursada_anterior);
    if (finalesSinUbicar(actuales).length) throw new Error('Tenés finales sin ubicar en esta materia. Indicá el semestre y el llamado de cada uno para saber cuántos te quedan.');
    if (llamadosUsados(actuales) >= 3) throw new Error('Ya rendiste los tres finales: tenés que volver a cursar en el semestre normal (Art. 62)');
    // Con la firma ya registrada se conserva (y sus parciales); sin firma se anulan los parciales.
    const conserva = e?.estado === 'firmada';
    const respaldo = {
      modo: 'opuesto',
      conserva_firma: conserva,
      estado: e?.estado ?? 'pendiente',
      nota_final: e?.nota_final ?? null,
      nota_desde_final: e?.nota_desde_final ?? false,
      promedio_firma: e?.promedio_firma ?? null,
      semestre_opuesto: e?.semestre_opuesto ?? false,
      evaluaciones: conserva ? [] : db.evaluaciones.filter((x) => x.materia_id === materiaId && x.componente === 'teoria'),
      asistencia: null,
      finales: db.finales.filter((f) => f.materia_id === materiaId && !f.cursada_anterior).map((f) => f.id),
    };
    if (conserva) {
      Object.assign(e!, { respaldo_recursada: respaldo, semestre_opuesto: true });
      return;
    }
    db.evaluaciones = db.evaluaciones.filter((x) => !(x.materia_id === materiaId && x.componente === 'teoria'));
    const cambios = { estado: 'cursando' as const, nota_final: null, promedio_firma: null, nota_desde_final: false, respaldo_recursada: respaldo, semestre_opuesto: true };
    if (e) Object.assign(e, cambios);
    else db.estados.push({ usuario_id: UID_DEMO, materia_id: materiaId, fecha: null, periodo: null, updated_at: new Date().toISOString(), ...cambios });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('cursar_semestre_opuesto', { p_materia: materiaId });
  lanzar(error);
}

/** Deshace "volver a cursar": la materia, la firma, los parciales y los finales vuelven como estaban. */
export async function deshacerRecursada(miCuenta: Cuenta, materiaId: string) {
  if (MODO_DEMO) {
    await esperar(200);
    const e = db.estados.find((x) => x.materia_id === materiaId);
    const r = e?.respaldo_recursada as RespaldoDemo | null | undefined;
    if (!e || !r) throw new Error('No hay nada para deshacer en esta materia');
    if (e.estado === 'aprobada') throw new Error('La materia ya está aprobada: no se puede deshacer');
    const opuesto = r.modo === 'opuesto';
    if (recursadaConDatosDemo(materiaId, r)) throw new Error('Ya cargaste parciales, asistencia o finales de la nueva cursada: no se puede deshacer');
    if (!r.conserva_firma) db.evaluaciones = db.evaluaciones.filter((x) => !(x.materia_id === materiaId && x.componente === 'teoria')).concat(r.evaluaciones);
    if (!opuesto) db.asistencias = db.asistencias.filter((a) => !(a.materia_id === materiaId && a.componente === 'teoria')).concat(r.asistencia ? [r.asistencia] : []);
    if (r.asistencia_lab) db.asistencias.push(r.asistencia_lab);
    for (const f of db.finales) if (r.finales.includes(f.id)) f.cursada_anterior = false;
    Object.assign(e, { estado: r.estado, nota_final: r.nota_final, nota_desde_final: r.nota_desde_final, promedio_firma: r.promedio_firma, semestre_opuesto: r.semestre_opuesto ?? false, respaldo_recursada: null });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('deshacer_recursada', { p_materia: materiaId });
  lanzar(error);
}

/** En modo demo, `recursada_con_datos` de la base: ya se cargó algo de la cursada nueva. */
function recursadaConDatosDemo(materiaId: string, r: RespaldoDemo): boolean {
  const cuenta = (x: { materia_id: string; componente: ComponenteDb }) => x.materia_id === materiaId && (x.componente === 'teoria' || !!r.laboratorio);
  return (!r.conserva_firma && db.evaluaciones.some(cuenta))
    || (r.modo !== 'opuesto' && db.asistencias.some(cuenta))
    || db.finales.some((f) => f.materia_id === materiaId && !f.cursada_anterior && !r.finales.includes(f.id));
}

type RespaldoDemo = {
  /** Se borró también el laboratorio (Art. 62). */
  laboratorio?: boolean; asistencia_lab?: AsistenciaDb | null;
  modo?: 'opuesto'; conserva_firma?: boolean; semestre_opuesto?: boolean;
  estado: EstadoMateria; nota_final: number | null; nota_desde_final: boolean; promedio_firma: number | null;
  evaluaciones: EvaluacionDb[]; asistencia: AsistenciaDb | null; finales: string[];
};

/** Regla que aplica a una materia: la propia, o la general del plan. */
export function reglaDe(reglas: ReglaFirmaDb[], materiaId: string): ReglaFirma | null {
  const r = reglas.find((x) => x.materia_id === materiaId) ?? reglas.find((x) => x.materia_id == null);
  if (!r) return null;
  return {
    minimoTeoria: r.minimo_teoria,
    minimoLaboratorio: r.minimo_laboratorio,
    minimoAsistencia: r.minimo_asistencia,
    minimoAsistenciaLab: r.minimo_asistencia_lab,
    modoLaboratorio: r.modo_laboratorio,
    pesoLaboratorio: r.peso_laboratorio,
    pesoLabPromedio: r.peso_lab_promedio == null ? null : Number(r.peso_lab_promedio),
  };
}

/** Regla general de la FCQ (Art. 43), cuando la materia o el plan no tienen una propia. */
export const REGLA_POR_DEFECTO: ReglaFirma = REGLA_FCQ;

/* ------------------------------------------------------------------ */
/* Firma                                                               */
/* ------------------------------------------------------------------ */

export interface DatosFirma {
  evaluacionesDb: EvaluacionDb[];
  evaluaciones: Evaluacion[];
  asistencia: AsistenciaDb | null;
  asistenciaLab: AsistenciaDb | null;
  /** Se aplicó el examen de recuperación (Art. 46): alcanza con PG ≥ 50 %. */
  recuperado: boolean;
  /** Regularización (Art. 40–41): si ocupó el parcial faltado, o por qué no. */
  regularizacion: { regularizado: boolean; motivo: 'dos-faltas' | 'sin-falta' | 'sin-nota' | null };
  /** Materia solo de laboratorio (0 horas de teoría): no lleva parciales teóricos (Art. 35). */
  soloLaboratorio: boolean;
}

export const aEvaluacion = (e: EvaluacionDb): Evaluacion => ({
  nombre: e.nombre, componente: e.componente, ponderacion: Number(e.ponderacion), porcentaje: e.porcentaje == null ? null : Number(e.porcentaje),
  puntajeObtenido: e.puntaje_obtenido == null ? null : Number(e.puntaje_obtenido), puntajeTotal: e.puntaje_total == null ? null : Number(e.puntaje_total), rendida: e.rendida,
});

export const aAsistencia = (a: AsistenciaDb | null): Asistencia | null =>
  asistenciaParaCalculo(a);

/** Lo que cargarFirmas necesita del catálogo y ya trae cargarMalla. */
export type CatalogoFirmas = { materias: Pick<MateriaDb, 'id' | 'plan_id' | 'tiene_laboratorio' | 'horas_teoria'>[]; reglas: ReglaFirmaDb[] };

/** Lo último que se leyó de cada materia, solo en memoria. */
const leidas = new Map<string, { datos: DatosFirma; sello: Sello }>();
/** Lo ya leído de una materia, si es de la cuenta abierta y no se guardó nada desde que se pidió. */
export function firmaLeida(materiaId: string): DatosFirma | null {
  const l = leidas.get(materiaId);
  return l && esDeEstaCuenta(l.sello) && l.sello.t > ultimaEscritura() ? l.datos : null;
}

/**
 * Evaluaciones y asistencia de varias materias a la vez (para listas). Con
 * `catalogo` (las materias y las reglas que ya trajo cargarMalla) no los
 * vuelve a pedir: son dos consultas menos en serie (NC-1).
 */
export async function cargarFirmas(materiaIds: string[], catalogo?: CatalogoFirmas): Promise<Map<string, DatosFirma>> {
  let evals: EvaluacionDb[];
  let asis: AsistenciaDb[];
  let mats: Pick<MateriaDb, 'id' | 'plan_id' | 'tiene_laboratorio' | 'horas_teoria'>[];
  let reglas: ReglaFirmaDb[] = [];
  if (!materiaIds.length) return new Map();
  const sello = sellar();
  if (MODO_DEMO) {
    await esperar(150);
    evals = db.evaluaciones.filter((e) => materiaIds.includes(e.materia_id));
    asis = db.asistencias.filter((a) => materiaIds.includes(a.materia_id));
    mats = db.materias.filter((m) => materiaIds.includes(m.id));
    reglas = db.reglas;
  } else {
    const deCatalogo = catalogo && materiaIds.every((id) => catalogo.materias.some((m) => m.id === id));
    const [rE, rA, rM] = await Promise.all([
      supabase.from('evaluaciones').select('*').in('materia_id', materiaIds).order('orden').order('created_at'),
      supabase.from('asistencias').select('*').in('materia_id', materiaIds),
      deCatalogo ? null : supabase.from('materias').select('id, plan_id, tiene_laboratorio, horas_teoria').in('id', materiaIds),
    ]);
    lanzar(rE.error); lanzar(rA.error); lanzar(rM?.error ?? null);
    evals = rE.data ?? [];
    asis = rA.data ?? [];
    mats = deCatalogo ? catalogo!.materias.filter((m) => materiaIds.includes(m.id)) : ((rM?.data ?? []) as typeof mats);
    // Reglas de firma de esos planes: el recuperatorio usa el mínimo de teoría de la materia (B13b).
    const planes = [...new Set(mats.map((m) => m.plan_id))];
    if (deCatalogo) {
      reglas = catalogo!.reglas;
    } else if (planes.length) {
      const rR = await supabase.from('reglas_firma').select('*').in('plan_id', planes);
      lanzar(rR.error);
      reglas = (rR.data ?? []) as ReglaFirmaDb[];
    }
  }
  const mapa = new Map<string, DatosFirma>();
  for (const id of materiaIds) {
    const mat = mats.find((m) => m.id === id);
    const soloLaboratorio = esSoloLaboratorio(mat);
    // Toda cátedra toma al menos dos parciales: si faltan, aparecen pendientes
    // (salvo en las materias solo de laboratorio, Art. 35, y en las que no
    // tienen teoría ni laboratorio, como la Pasantía o el Trabajo de Grado).
    const evaluacionesDb = conParcialesMinimos(evals.filter((e) => e.materia_id === id), (nombre, orden) => ({
      id: idPredefinido(orden), usuario_id: '', materia_id: id, nombre, componente: 'teoria' as const, ponderacion: 1,
      porcentaje: null, puntaje_obtenido: null, puntaje_total: null, rendida: false, fecha: null, orden, created_at: '',
    }), soloLaboratorio || esSinClases(mat));
    // Regularización (ocupa el parcial faltado), recuperatorio (reemplaza el
    // parcial más bajo) y pesos automáticos.
    const reg = aplicarRegularizacion(evaluacionesDb.map(aEvaluacion));
    const planDe = mats.find((m) => m.id === id)?.plan_id;
    const rec = aplicarRecuperatorio(reg.evaluaciones, (reglaDe(reglas.filter((r) => r.plan_id === planDe), id) ?? REGLA_POR_DEFECTO).minimoTeoria);
    mapa.set(id, {
      evaluacionesDb,
      evaluaciones: pesosIguales(rec.evaluaciones),
      recuperado: rec.recuperado,
      regularizacion: { regularizado: reg.regularizado, motivo: reg.motivo },
      soloLaboratorio,
      asistencia: asis.find((a) => a.materia_id === id && a.componente === 'teoria') ?? null,
      asistenciaLab: asis.find((a) => a.materia_id === id && a.componente === 'laboratorio') ?? null,
    });
  }
  if (esDeEstaCuenta(sello)) mapa.forEach((datos, id) => leidas.set(id, { datos, sello }));
  return mapa;
}

export type NuevaEvaluacion = Pick<EvaluacionDb, 'nombre' | 'componente' | 'ponderacion' | 'porcentaje' | 'puntaje_obtenido' | 'puntaje_total' | 'rendida' | 'falto' | 'fecha'>;

/**
 * Guarda una asistencia con su origen real (A8): lo dice quien guarda (la
 * casilla, el porcentaje, el contador o la firma), no se deduce de los números.
 */
export async function guardarAsistencia(
  miCuenta: Cuenta, materiaId: string,
  componente: ComponenteDb,
  a: { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null; origen: OrigenAsistencia | null },
) {
  const origen = a.clases_dictadas > 0 ? a.origen : null;
  if (MODO_DEMO) {
    db.asistencias = db.asistencias.filter((x) => !(x.materia_id === materiaId && x.componente === componente));
    db.asistencias.push({ usuario_id: UID_DEMO, materia_id: materiaId, componente, clases_dictadas: a.clases_dictadas, clases_asistidas: a.clases_asistidas, clases_totales: a.clases_totales, origen });
    return;
  }
  // guardar_asistencia marca el origen como explícito: la base lo respeta tal cual.
  const { error } = await conCuenta(miCuenta).rpc('guardar_asistencia', {
    p_materia: materiaId, p_componente: componente,
    p_dictadas: a.clases_dictadas, p_asistidas: a.clases_asistidas, p_totales: a.clases_totales, p_origen: origen,
  });
  // Base sin la migración 20261218030000 todavía: se guarda como antes (por los valores).
  // Ahí la casilla solo se reconoce por sus valores: se guardan esos y no las clases contadas.
  if (error && sinGuardarConOrigen(error)) {
    const v = origen === 'cumplida' ? ASISTENCIA_CUMPLIDA : a;
    const r = await conCuenta(miCuenta).from('asistencias').upsert(
      { materia_id: materiaId, componente, clases_dictadas: v.clases_dictadas, clases_asistidas: v.clases_asistidas, clases_totales: v.clases_totales },
      { onConflict: 'usuario_id,materia_id,componente' },
    );
    lanzar(r.error);
    return;
  }
  lanzar(error);
}

/* ------------------------------------------------------------------ */
/* Tipos de evaluación                                                 */
/* ------------------------------------------------------------------ */

export type TipoEvaluacion = 'parcial' | 'tp' | 'laboratorio' | 'recuperatorio' | 'regularizacion';

/**
 * Tipo de una evaluación para mostrar. La base guarda solo el componente
 * (teoría o laboratorio): un trabajo práctico es teoría con nombre de TP.
 */
export function tipoEvaluacion(e: { componente: ComponenteDb; nombre: string }): TipoEvaluacion {
  if (e.componente === 'laboratorio') return 'laboratorio';
  if (esRecuperatorio(e)) return 'recuperatorio';
  if (esRegularizacion(e)) return 'regularizacion';
  return /trabajo|pr[aá]ctic|\btps?\b/i.test(e.nombre) ? 'tp' : 'parcial';
}

/** La materia tiene laboratorio si el estudiante cargó al menos una nota de laboratorio. */
export const tieneLab = (evals: { componente: ComponenteDb }[]) => evals.some((e) => e.componente === 'laboratorio');
/** La materia usa laboratorio si así está definida o si ya cargó alguna nota de laboratorio (Art. 43: sin la de laboratorio no se llega a la firma). */
export const usaLaboratorio = (evals: { componente: ComponenteDb }[], materiaTieneLab: boolean | null | undefined) => !!materiaTieneLab || tieneLab(evals);

/** Uso de un llamado de Finales por el Recu o la Regu. */
export type UsoLlamadoParcial = {
  tipo: 'recuperatorio' | 'regularizacion'; periodo: string; llamado: 1 | 2;
  /** Llamado del semestre opuesto. Lo guarda la migración 20261126010000 (antes se ignora). */
  semestre_opuesto?: boolean;
};

/**
 * Guarda una evaluación de Parciales y, si es un Recu o una Regu rendido, su
 * llamado en el historial de Finales, en UNA transacción (RPC
 * guardar_parcial): o se guardan las dos cosas o ninguna. `id` es estable
 * (nuevoId() al abrir el formulario): reintentar actualiza la misma fila.
 * Con `uso` null y `liberar`, se quita el llamado de Recu o Regu.
 */
export async function guardarParcial(miCuenta: Cuenta, materiaId: string, id: string, datos: NuevaEvaluacion, uso: UsoLlamadoParcial | null, liberar: boolean) {
  if (MODO_DEMO) {
    await transaccionDemo(materiaId, () => {
      const previa = db.evaluaciones.find((e) => e.id === id);
      if (previa) Object.assign(previa, datos);
      else db.evaluaciones.push({ ...datos, id, usuario_id: UID_DEMO, materia_id: materiaId, orden: db.evaluaciones.length, created_at: new Date().toISOString() });
      const actual = db.finales.find((f) => f.materia_id === materiaId && !f.cursada_anterior && (f.tipo === 'recuperatorio' || f.tipo === 'regularizacion'));
      if (uso) {
        if (db.finales.some((f) => f.materia_id === materiaId && !f.cursada_anterior && f.periodo === uso.periodo && f.llamado === uso.llamado && f.id !== actual?.id)) {
          throw new Error('En ese llamado ya cargaste un resultado de final. Elegí otro llamado o cambiá ese resultado en "Final".');
        }
        if (actual) Object.assign(actual, { ...uso, semestre_opuesto: !!uso.semestre_opuesto, nota: null, porcentaje: null, evaluacion_id: id, version: (actual.version ?? 1) + 1 });
        else db.finales.push({ id: idDemo(), usuario_id: UID_DEMO, materia_id: materiaId, created_at: new Date().toISOString(), cursada_anterior: false, version: 1, origen: 'manual', fecha: null, nota: null, porcentaje: null, evaluacion_id: id, ...uso, semestre_opuesto: !!uso.semestre_opuesto });
      } else if (liberar && actual) {
        db.finales = db.finales.filter((f) => f.id !== actual.id);
      }
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('guardar_parcial', { p_materia: materiaId, p_eval_id: id, p_eval: { ...datos }, p_uso: uso, p_liberar: liberar });
  errorDeFinales(error);
}

/** Borra una evaluación y, con `liberar`, el llamado de Recu o Regu, juntos. */
export async function borrarParcial(miCuenta: Cuenta, materiaId: string, id: string, liberar: boolean) {
  if (MODO_DEMO) {
    await transaccionDemo(materiaId, () => {
      if (liberar) db.finales = db.finales.filter((f) => !(f.materia_id === materiaId && !f.cursada_anterior && (f.tipo === 'recuperatorio' || f.tipo === 'regularizacion')));
      db.evaluaciones = db.evaluaciones.filter((e) => e.id !== id);
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('borrar_parcial', { p_eval_id: id, p_liberar: liberar });
  errorDeFinales(error);
}
