/**
 * Datos del panel de administración del CEQ. Todo pasa por RLS: si la
 * cuenta no es admin, Supabase rechaza las escrituras aunque alguien
 * llegue a estas pantallas.
 */
import { conCuenta, supabase } from '../lib/supabase';
import type { ContenidoAviso } from '../lib/aviso-formato';
import type { AvisoDb, Carrera, EncuestaDb, EstudianteRegistrado, InvitacionAdmin, MiInvitacionAdmin, NotificacionDb, PendientesPanel, ResumenAdmin, SugerenciaDb } from '../lib/tipos-db';
import { normalizarCorreo } from '../lib/invitaciones-admin';
import { db, esperar, idDemo, MODO_DEMO } from './demo';
import { lanzar } from '../lib/errores';
import { avisoSinPunto } from '../lib/separadores';
import type { Cuenta } from '../lib/cuenta-abierta';

export async function cargarResumen(): Promise<ResumenAdmin> {
  if (MODO_DEMO) {
    await esperar(150);
    return { usuarios: 312, celulares: 248, sugerencias_nuevas: db.sugerencias.filter((s) => s.estado === 'recibida').length, programadas: db.notificaciones.filter((n) => n.estado === 'pendiente').length };
  }
  const { data, error } = await supabase.rpc('resumen_admin');
  lanzar(error);
  return data as ResumenAdmin;
}

/** Lo que espera al CEQ: carnets por validar, ventanas visibles, horarios en borrador. Si falla (migración sin aplicar), ceros. */
export async function cargarPendientes(): Promise<PendientesPanel | null> {
  if (MODO_DEMO) {
    return {
      carnets_pendientes: db.solicitudesCarnet.filter((x) => x.estado === 'pendiente').length,
      ventanas_activas: db.ventanas.filter((v) => v.activa).length,
      horarios_borrador: db.horariosFinales.filter((h) => !h.publicado).length,
      clases_borrador: db.horariosClases.filter((h) => !h.publicado).length,
    };
  }
  const { data, error } = await supabase.rpc('pendientes_panel');
  return error ? null : (data as PendientesPanel);
}

export async function cargarCarreras(): Promise<Carrera[]> {
  if (MODO_DEMO) return db.carreras;
  const { data, error } = await supabase.from('carreras').select('*').eq('activa', true).order('nombre');
  lanzar(error);
  return data ?? [];
}

/** A cuántos celulares llegaría un aviso (para mostrar antes de enviar). */
export async function alcance(carreraId: string | null): Promise<number | null> {
  if (MODO_DEMO) return carreraId ? 61 : 248;
  const { data, error } = await supabase.rpc('alcance_notificacion', { p_carrera: carreraId });
  if (error) return null;
  return data as number;
}

/* ---------------- Avisos ---------------- */

export async function cargarAvisosAdmin(): Promise<AvisoDb[]> {
  if (MODO_DEMO) {
    await esperar();
    return [...db.avisos];
  }
  const { data, error } = await supabase.from('avisos').select('*').order('publicar_en', { ascending: false }).limit(100);
  lanzar(error);
  return (data ?? []).map(avisoSinPunto);
}

export interface AvisoNuevo {
  titulo: string;
  cuerpo: string;
  imagen_url: string | null;
  notificar: boolean;
  publicado: boolean;
  publicar_en: string;
  carrera_id: string | null;
  /** Partes con formato; el texto simple y la portada ya van en cuerpo e imagen_url. */
  contenido: ContenidoAviso | null;
}

/** Si la base todavía no tiene la columna del formato, se dice claro en vez de un error técnico. */
function errorFormato(error: { message: string } | null) {
  if (error && /contenido/i.test(error.message) && /column|schema cache/i.test(error.message)) {
    return { message: 'Falta aplicar la actualización de la base de datos para los avisos con formato (migración 20261224010000). Avisale a quien administra la base.' };
  }
  return error;
}

export async function guardarAviso(miCuenta: Cuenta, id: string | null, aviso: AvisoNuevo): Promise<string> {
  if (MODO_DEMO) {
    await esperar(300);
    if (id) {
      db.avisos = db.avisos.map((a) => (a.id === id ? { ...a, ...aviso } : a));
      return id;
    }
    const nuevo: AvisoDb = { id: idDemo(), autor_id: null, created_at: new Date().toISOString(), ...aviso };
    db.avisos.unshift(nuevo);
    return nuevo.id;
  }
  if (id) {
    const { data, error } = await conCuenta(miCuenta).from('avisos').update(aviso).eq('id', id).select('id');
    lanzar(errorFormato(error));
    // Si otro admin lo borró, la base no da error pero no cambia nada: no se hace como si se hubiera guardado.
    if (!data?.length) throw new Error('Este aviso ya no existe: otro administrador lo borró. Volvé a la lista.');
    void liberarFotosSinUso(miCuenta);
    return id;
  }
  const { data, error } = await conCuenta(miCuenta).from('avisos').insert(aviso).select('id').single();
  lanzar(errorFormato(error));
  void liberarFotosSinUso(miCuenta);
  return data!.id;
}

export async function borrarAviso(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    db.avisos = db.avisos.filter((a) => a.id !== id);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('avisos').delete().eq('id', id);
  lanzar(error);
  void liberarFotosSinUso(miCuenta);
}

/**
 * Borra del almacenamiento las fotos de avisos que ya ningún aviso usa (reemplazadas, sacadas o de
 * un aviso borrado). La base decide cuáles: solo las que no aparecen en ningún aviso (publicado,
 * programado u oculto) y llevan 7 días o más sin uso (así no se toca una foto que otro admin está por guardar).
 * Es una limpieza de segundo plano: si falla, no molesta a quien guarda.
 */
export async function liberarFotosSinUso(miCuenta: Cuenta): Promise<number> {
  if (MODO_DEMO) return 0;
  try {
    const { data, error } = await supabase.rpc('fotos_aviso_sin_uso');
    if (error || !data?.length) return 0;
    const { error: e2 } = await conCuenta(miCuenta).storage.from('avisos').remove(data as string[]);
    return e2 ? 0 : data.length;
  } catch {
    return 0;
  }
}

/** Estado de la notificación de un aviso (enviada, programada…). */
export async function notificacionDeAviso(avisoId: string): Promise<NotificacionDb | null> {
  if (MODO_DEMO) return db.notificaciones.find((n) => n.aviso_id === avisoId) ?? null;
  const { data } = await supabase.from('notificaciones').select('*').eq('aviso_id', avisoId).maybeSingle();
  return data ?? null;
}

/* ---------------- Notificaciones ---------------- */

export async function cargarNotificaciones(): Promise<NotificacionDb[]> {
  if (MODO_DEMO) {
    await esperar();
    return db.notificaciones.filter((n) => !n.oculta).sort((a, b) => b.programada_para.localeCompare(a.programada_para));
  }
  const { data, error } = await supabase.from('notificaciones').select('*').order('programada_para', { ascending: false }).limit(200);
  lanzar(error);
  // Las "borradas" de avisos quedan guardadas (ocultas) para no reenviarlas; se filtran acá porque la columna puede no existir todavía.
  return (data ?? []).filter((n) => !n.oculta);
}

/** Saca del panel el historial (ids = una por una; sin ids = todo lo que ya salió). No afecta lo que ya llegó a los celulares. */
export async function borrarHistorialNotificaciones(miCuenta: Cuenta, ids?: string[]): Promise<number> {
  if (MODO_DEMO) {
    await esperar(200);
    const antes = db.notificaciones.length;
    db.notificaciones = db.notificaciones.filter((n) => n.estado === 'pendiente' || (ids && !ids.includes(n.id)));
    return antes - db.notificaciones.length;
  }
  const { data, error } = await conCuenta(miCuenta).rpc('borrar_historial_notificaciones', { p_ids: ids ?? null });
  if (error) {
    if (error.code === 'PGRST202' || /Could not find the function/i.test(error.message)) throw new Error('Falta activar esta función en la base de datos. Avisale a quien administra la app.');
    lanzar(error);
  }
  return data ?? 0;
}

export async function programarNotificacion(miCuenta: Cuenta, n: { titulo: string; cuerpo: string; programada_para: string; carrera_id: string | null; ruta: string | null }) {
  if (MODO_DEMO) {
    await esperar(300);
    db.notificaciones.unshift({
      id: idDemo(), tipo: 'mensaje', aviso_id: null, evento_id: null, usuario_id: null, plan_id: null, estado: 'pendiente',
      enviada_en: null, destinatarios: null, creada_por: null, created_at: new Date().toISOString(), ...n,
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).from('notificaciones').insert({ tipo: 'mensaje', ...n });
  lanzar(error);
}

export async function cancelarNotificacion(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    db.notificaciones = db.notificaciones.map((n) => (n.id === id ? { ...n, estado: 'cancelada' } : n));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('notificaciones').update({ estado: 'cancelada' }).eq('id', id).eq('estado', 'pendiente');
  lanzar(error);
}

/* ---------------- Encuestas ---------------- */

export interface EncuestaAdmin extends EncuestaDb {
  opciones: { id: string; texto: string; votos: number }[];
  total: number;
}

export async function cargarEncuestasAdmin(): Promise<EncuestaAdmin[]> {
  if (MODO_DEMO) {
    await esperar();
    return db.encuestas.map((e) => {
      const opciones = db.opciones.filter((o) => o.encuesta_id === e.id).map((o) => ({ id: o.id, texto: o.texto, votos: db.votos[o.id] ?? 0 }));
      return { ...e, opciones, total: opciones.reduce((s, o) => s + o.votos, 0) };
    });
  }
  const { data: encuestas, error } = await supabase.from('encuestas').select('*').order('created_at', { ascending: false }).limit(50);
  lanzar(error);
  if (!encuestas?.length) return [];
  const ids = encuestas.map((e) => e.id);
  const [rO, rR] = await Promise.all([
    supabase.from('opciones_encuesta').select('*').in('encuesta_id', ids).order('orden'),
    supabase.from('resultados_encuesta').select('*').in('encuesta_id', ids),
  ]);
  lanzar(rO.error);
  lanzar(rR.error);
  const votos = new Map((rR.data ?? []).map((r) => [r.opcion_id, r.votos]));
  return encuestas.map((e) => {
    const opciones = (rO.data ?? []).filter((o) => o.encuesta_id === e.id).map((o) => ({ id: o.id, texto: o.texto, votos: votos.get(o.id) ?? 0 }));
    return { ...e, opciones, total: opciones.reduce((s, o) => s + o.votos, 0) };
  });
}

export async function crearEncuesta(miCuenta: Cuenta, pregunta: string, opciones: string[], cierraEn: string | null, resultadosPublicos = true) {
  if (MODO_DEMO) {
    await esperar(300);
    const id = idDemo();
    db.encuestas.unshift({ id, pregunta, abierta: true, cierra_en: cierraEn, created_at: new Date().toISOString(), resultados_publicos: resultadosPublicos });
    opciones.forEach((texto, orden) => db.opciones.push({ id: idDemo(), encuesta_id: id, texto, orden }));
    return;
  }
  const { data, error } = await conCuenta(miCuenta).from('encuestas').insert({ pregunta, cierra_en: cierraEn, resultados_publicos: resultadosPublicos }).select('id').single();
  lanzar(error);
  const { error: e2 } = await conCuenta(miCuenta).from('opciones_encuesta').insert(opciones.map((texto, orden) => ({ encuesta_id: data!.id, texto, orden })));
  if (e2) {
    // Sin opciones la encuesta no sirve: se deshace.
    await conCuenta(miCuenta).from('encuestas').delete().eq('id', data!.id);
    lanzar(e2);
  }
}

export async function cambiarEncuesta(miCuenta: Cuenta, id: string, abierta: boolean) {
  if (MODO_DEMO) {
    db.encuestas = db.encuestas.map((e) => (e.id === id ? { ...e, abierta } : e));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('encuestas').update({ abierta }).eq('id', id);
  lanzar(error);
}

/** Cambia si quien vota ve los porcentajes o si son solo para la administración. */
export async function cambiarVisibilidadEncuesta(miCuenta: Cuenta, id: string, resultadosPublicos: boolean) {
  if (MODO_DEMO) {
    db.encuestas = db.encuestas.map((e) => (e.id === id ? { ...e, resultados_publicos: resultadosPublicos } : e));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('encuestas').update({ resultados_publicos: resultadosPublicos }).eq('id', id);
  lanzar(error);
}

export async function borrarEncuesta(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    db.encuestas = db.encuestas.filter((e) => e.id !== id);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('encuestas').delete().eq('id', id);
  lanzar(error);
}

/* ---------------- Sugerencias ---------------- */

export async function cargarSugerenciasAdmin(): Promise<SugerenciaDb[]> {
  if (MODO_DEMO) {
    await esperar();
    return [...db.sugerencias];
  }
  const { data, error } = await supabase.from('sugerencias').select('*').order('created_at', { ascending: false }).limit(200);
  lanzar(error);
  return data ?? [];
}

export async function responderSugerencia(miCuenta: Cuenta, id: string, estado: SugerenciaDb['estado'], respuesta: string | null) {
  if (MODO_DEMO) {
    db.sugerencias = db.sugerencias.map((s) => (s.id === id ? { ...s, estado, respuesta } : s));
    return;
  }
  const { error } = await conCuenta(miCuenta).from('sugerencias').update({ estado, respuesta }).eq('id', id);
  lanzar(error);
}

/* ---------------- Estudiantes registrados ---------------- */

/** Todas las cuentas de la app, de la más nueva a la más vieja. Solo admin (la base rechaza a los demás). */
export async function cargarEstudiantes(): Promise<EstudianteRegistrado[]> {
  if (MODO_DEMO) {
    await esperar(150);
    const hace = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
    return [
      { id: 'demo-e1', nombre: 'Ana Giménez', ci: '5123456', correo: 'ana@ejemplo.com', carrera: 'Química', plan: 'Plan 2026', anio_ingreso: 2024, rol: 'estudiante', registrado_en: hace(2), ultimo_ingreso: hace(0), socio_vigente: true },
      { id: 'demo-e2', nombre: 'Bruno Ortiz', ci: '4987654', correo: 'bruno@ejemplo.com', carrera: 'Ingeniería Química', plan: 'Plan 2018', anio_ingreso: 2021, rol: 'estudiante', registrado_en: hace(9), ultimo_ingreso: hace(3), socio_vigente: false },
      { id: 'demo-e3', nombre: null, ci: null, correo: 'nuevo@ejemplo.com', carrera: null, plan: null, anio_ingreso: null, rol: 'estudiante', registrado_en: hace(20), ultimo_ingreso: null, socio_vigente: false },
      { id: 'demo-e4', nombre: 'CEQ Informática', ci: null, correo: 'admin@ejemplo.com', carrera: null, plan: null, anio_ingreso: null, rol: 'admin', registrado_en: hace(40), ultimo_ingreso: hace(1), socio_vigente: false },
    ];
  }
  const { data, error } = await supabase.rpc('listar_estudiantes');
  lanzar(error);
  return (data as EstudianteRegistrado[] | null) ?? [];
}

/**
 * Quién puede quitarle el rol a otro admin: solo un admin original (su correo
 * confirmado está en la lista admins_por_correo de la base). Devuelve si la
 * cuenta de la sesión lo es y qué admins lo son. La base lo vuelve a controlar.
 */
export async function cargarAdminsOriginales(): Promise<{ soyOriginal: boolean; originales: Set<string> }> {
  if (MODO_DEMO) {
    await esperar(100);
    return { soyOriginal: true, originales: new Set(['demo-e4']) };
  }
  const [yo, lista] = await Promise.all([supabase.rpc('es_admin_original'), supabase.rpc('listar_admins_originales')]);
  // Si la base todavía no tiene estas funciones (app nueva antes que la
  // migración) o fallan, la pantalla igual carga: sin "Original" y sin
  // "Quitar admin". La base es la que decide de verdad.
  if (yo.error || lista.error) return { soyOriginal: false, originales: new Set() };
  return { soyOriginal: yo.data === true, originales: new Set(((lista.data as { id: string }[] | null) ?? []).map((f) => f.id)) };
}

/** Da o quita el rol de administración o de validación de carnets. Solo admin; no sirve para el rol propio, y
 * quitarle el rol a otro admin solo lo puede un admin original. */
export async function cambiarRol(miCuenta: Cuenta, usuarioId: string, rol: 'estudiante' | 'validador' | 'admin'): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    return; // En la demo no se guarda: no hay base.
  }
  const { error } = await conCuenta(miCuenta).rpc('cambiar_rol', { p_usuario: usuarioId, p_rol: rol });
  lanzar(error);
}

// ---------------------------------------------------------------
// Invitaciones para ser admin. La base valida todo (solo admins invitan,
// solo la cuenta con ese correo confirmado acepta); acá solo se llama.
// ---------------------------------------------------------------

/** En la demo las invitaciones viven en memoria mientras la app está abierta. */
const invitacionesDemo: InvitacionAdmin[] = [];

export async function cargarInvitacionesAdmin(): Promise<InvitacionAdmin[]> {
  if (MODO_DEMO) {
    await esperar(150);
    return [...invitacionesDemo];
  }
  const { data, error } = await supabase.rpc('listar_invitaciones_admin');
  lanzar(error);
  return (data as InvitacionAdmin[] | null) ?? [];
}

/** Invita a un correo a ser admin: le llega un correo con el link y, si ya tiene cuenta, una notificación. */
export async function invitarAdmin(miCuenta: Cuenta, correo: string): Promise<void> {
  const email = normalizarCorreo(correo);
  if (MODO_DEMO) {
    await esperar(200);
    if (invitacionesDemo.some((i) => i.email === email && i.estado === 'pendiente')) {
      throw new Error('Ya hay una invitación pendiente para ese correo. Podés reenviarla desde la lista');
    }
    const ahora = new Date();
    invitacionesDemo.unshift({
      id: idDemo(), email, estado: 'pendiente', invitada_por: 'Vos (demo)', creada_en: ahora.toISOString(),
      vence_en: new Date(ahora.getTime() + 7 * 86400000).toISOString(), envios: 1, ultimo_envio: ahora.toISOString(),
      correo_estado: 'sin_configurar', respondida_en: null,
    });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('invitar_admin', { p_email: email });
  lanzar(error);
}

export async function reenviarInvitacionAdmin(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    const i = invitacionesDemo.find((x) => x.id === id);
    if (i) Object.assign(i, { estado: 'pendiente', envios: i.envios + 1, ultimo_envio: new Date().toISOString(), vence_en: new Date(Date.now() + 7 * 86400000).toISOString() });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('reenviar_invitacion_admin', { p_id: id });
  lanzar(error);
}

export async function revocarInvitacionAdmin(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    const i = invitacionesDemo.find((x) => x.id === id);
    if (i) Object.assign(i, { estado: 'revocada', respondida_en: new Date().toISOString() });
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('revocar_invitacion_admin', { p_id: id });
  lanzar(error);
}

/** La invitación vigente de la cuenta que entró, o null. Si falla (sin red, migración sin aplicar), null. */
export async function cargarMiInvitacionAdmin(): Promise<MiInvitacionAdmin | null> {
  if (MODO_DEMO) return null;
  const { data, error } = await supabase.rpc('mi_invitacion_admin');
  if (error) return null;
  return ((data as MiInvitacionAdmin[] | null) ?? [])[0] ?? null;
}

/** Igual que cargarMiInvitacionAdmin, pero lanza el error (para la pantalla de la invitación, que muestra Reintentar). */
export async function buscarMiInvitacionAdmin(): Promise<MiInvitacionAdmin | null> {
  if (MODO_DEMO) return null;
  const { data, error } = await supabase.rpc('mi_invitacion_admin');
  lanzar(error);
  return ((data as MiInvitacionAdmin[] | null) ?? [])[0] ?? null;
}

export async function responderInvitacionAdmin(miCuenta: Cuenta, id: string, acepta: boolean): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('responder_invitacion_admin', { p_id: id, p_acepta: acepta });
  lanzar(error);
}
