import { conCuenta, supabase } from '../lib/supabase';
import { lanzar } from '../lib/errores';
import { TOPE_REPORTES, type MiTutoria, type MotivoReporte, type TutoriaGuardable, type TutoriaPublica } from '../lib/tutorias';
import type { ReporteTutoria, TutoriaParaModerar } from '../lib/tipos-db';
import { esperar, idDemo, MODO_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

/* ---- Modo demo: datos inventados en memoria (para capturas y pruebas de la interfaz) ---- */
const hace = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const demoOtros: (TutoriaPublica & { whatsapp: string })[] = [
  { id: 'tu1', nombre: 'Lucía Benítez', materias: ['Química General I', 'Química General II'], modalidad: 'presencial', whatsapp: '595981000111', descripcion: 'Estudiante de 4.º año. Repasamos teoría y resolvemos guías juntos, en la biblioteca de la facultad.', created_at: hace(1), es_mia: false },
  { id: 'tu2', nombre: 'Marcos Giménez', materias: ['Cálculo I', 'Cálculo II', 'Física I'], modalidad: 'virtual', whatsapp: '595982000222', descripcion: 'Clases por videollamada, de noche. Te mando ejercicios resueltos y vemos las dudas.', created_at: hace(2), es_mia: false },
  { id: 'tu3', nombre: 'Rocío Acosta', materias: ['Fisicoquímica I'], modalidad: 'ambas', whatsapp: '595983000333', descripcion: 'Preparación para parciales y finales.', created_at: hace(5), es_mia: false },
];
let demoMia: MiTutoria | null = null;
let demoBloqueados: { id: string; nombre: string }[] = [];
let demoReportadas = new Set<string>();

const aPublica = (m: MiTutoria): TutoriaPublica => ({ id: m.id, nombre: m.nombre, materias: m.materias, modalidad: m.modalidad, descripcion: m.descripcion, created_at: m.created_at, es_mia: true });
const visible = (m: MiTutoria) => m.moderacion === 'aprobada' && !m.pausada;

/** Todas las publicaciones visibles (la mía incluida), de la más nueva a la más vieja. */
export async function cargarTutorias(): Promise<TutoriaPublica[]> {
  if (MODO_DEMO) {
    await esperar(200);
    const lista = [...demoOtros.filter((t) => !demoBloqueados.some((b) => b.id === `b-${t.id}`) && !demoReportadas.has(t.id)), ...(demoMia && visible(demoMia) ? [aPublica(demoMia)] : [])];
    return lista.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const { data, error } = await supabase.from('tutorias_publicas').select('*').order('created_at', { ascending: false }).limit(300);
  lanzar(error);
  return data ?? [];
}

/** Mi publicación con su estado, o null si todavía no ofrezco clases. */
export async function cargarMiTutoria(uid: string): Promise<MiTutoria | null> {
  if (MODO_DEMO) {
    await esperar(120);
    return demoMia;
  }
  const { data, error } = await supabase.from('tutorias').select('id, nombre, materias, modalidad, whatsapp, descripcion, pausada, moderacion, motivo_quitada, created_at').eq('usuario_id', uid).maybeSingle();
  lanzar(error);
  return data;
}

/** Crea o cambia mi publicación (una por persona). */
export async function guardarMiTutoria(miCuenta: Cuenta, valor: TutoriaGuardable, existente: MiTutoria | null): Promise<void> {
  if (MODO_DEMO) {
    await esperar(300);
    demoMia = { ...(existente ?? { id: idDemo(), pausada: false, moderacion: 'aprobada', motivo_quitada: null, created_at: new Date().toISOString() }), ...valor };
    return;
  }
  const { data, error } = existente
    ? await conCuenta(miCuenta).from('tutorias').update(valor).eq('id', existente.id).select('id')
    : await conCuenta(miCuenta).from('tutorias').insert(valor).select('id');
  lanzar(error);
  if (!data?.length) throw new Error('No se pudo guardar: la publicación cambió. Actualizá la pantalla y probá de nuevo.');
}

export async function pausarMiTutoria(miCuenta: Cuenta, id: string, pausada: boolean): Promise<void> {
  if (MODO_DEMO) {
    if (demoMia) demoMia = { ...demoMia, pausada };
    return;
  }
  const { data, error } = await conCuenta(miCuenta).from('tutorias').update({ pausada }).eq('id', id).select('id');
  lanzar(error);
  if (!data?.length) throw new Error('No se pudo cambiar: la publicación cambió. Actualizá la pantalla y probá de nuevo.');
}

export async function borrarMiTutoria(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    demoMia = null;
    return;
  }
  const { data, error } = await conCuenta(miCuenta).from('tutorias').delete().eq('id', id).select('id');
  lanzar(error);
  // Si la publicación cambió de estado mientras tanto, la base no borra nada y tampoco da error.
  if (!data?.length) throw new Error('No se pudo borrar: la publicación cambió. Actualizá la pantalla y probá de nuevo.');
}

/** El WhatsApp de una publicación. Se pide recién al usarlo, y la base pone un tope por día. */
export async function whatsappDeTutoria(id: string): Promise<string> {
  if (MODO_DEMO) {
    await esperar(150);
    return demoOtros.find((t) => t.id === id)?.whatsapp ?? demoMia?.whatsapp ?? '595981000000';
  }
  const { data, error } = await supabase.rpc('whatsapp_de_tutoria', { p_tutoria: id });
  lanzar(error);
  if (!data) throw new Error('Esa publicación ya no está disponible.');
  return data;
}

export async function reportarTutoria(miCuenta: Cuenta, id: string, motivo: MotivoReporte, detalle: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(200);
    demoReportadas.add(id);
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('reportar_tutoria', { p_tutoria: id, p_motivo: motivo, p_detalle: detalle.trim() || null });
  if (/ya mandaste muchos reportes/i.test(error?.message ?? '')) throw new Error(TOPE_REPORTES);
  lanzar(error);
}

export async function bloquearTutor(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    const t = demoOtros.find((x) => x.id === id);
    if (t) demoBloqueados = [...demoBloqueados, { id: `b-${id}`, nombre: t.nombre }];
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('bloquear_tutor', { p_tutoria: id });
  lanzar(error);
}

export async function cargarBloqueados(): Promise<{ id: string; nombre: string }[]> {
  if (MODO_DEMO) return demoBloqueados;
  const { data, error } = await supabase.rpc('tutores_bloqueados');
  lanzar(error);
  return data ?? [];
}

export async function desbloquearTutor(miCuenta: Cuenta, idBloqueo: string): Promise<void> {
  if (MODO_DEMO) {
    demoBloqueados = demoBloqueados.filter((b) => b.id !== idBloqueo);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('tutorias_bloqueos').delete().eq('id', idBloqueo);
  lanzar(error);
}

/* ---- Panel del CEQ ---- */
export type FiltroModeracion = 'revisar' | 'publicadas' | 'quitadas';

export async function cargarParaModerar(filtro: FiltroModeracion): Promise<TutoriaParaModerar[]> {
  if (MODO_DEMO) {
    await esperar(150);
    return filtro === 'publicadas' ? demoOtros.map((t) => ({ ...t, moderacion: 'aprobada' as const, pausada: false, reportes: 0, cuenta_nombre: t.nombre, cuenta_correo: 'estudiante@ejemplo.com', cuenta_vetada: false, sacada_antes: false, es_mia: false, sin_revisor: false, cuenta_admin: false })) : [];
  }
  const { data, error } = await supabase.rpc('tutorias_para_moderar', { p_filtro: filtro });
  lanzar(error);
  return data ?? [];
}

/** Quién hizo cada reporte de una publicación, con los ya resueltos. */
export async function cargarReportes(id: string): Promise<ReporteTutoria[]> {
  if (MODO_DEMO) return [];
  const { data, error } = await supabase.rpc('reportes_de_tutoria', { p_tutoria: id });
  lanzar(error);
  return data ?? [];
}

export async function moderarTutoria(miCuenta: Cuenta, id: string, decision: 'aprobar' | 'quitar', motivo?: string): Promise<void> {
  if (MODO_DEMO) return;
  const { error } = await conCuenta(miCuenta).rpc('moderar_tutoria', { p_tutoria: id, p_decision: decision, p_motivo: motivo?.trim() || null });
  lanzar(error);
}

export async function tutoriasPorRevisar(): Promise<number> {
  if (MODO_DEMO) return 0;
  const { data, error } = await supabase.rpc('tutorias_por_revisar');
  lanzar(error);
  return data ?? 0;
}

/** Todo lo que muestra la pantalla Tutorías. */
export async function cargarPantallaTutorias(uid: string) {
  const [lista, mia, bloqueados] = await Promise.all([cargarTutorias(), cargarMiTutoria(uid), cargarBloqueados()]);
  return { lista, mia, bloqueados };
}
