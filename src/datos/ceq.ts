import { conCuenta, supabase } from '../lib/supabase';
import type { AvisoDb, EncuestaDb, SocioDb, SugerenciaDb } from '../lib/tipos-db';
import { esTopeSugerencias, ordenarSugerencias, TOPE_SUGERENCIAS } from '../lib/sugerencias';
import { db, esperar, idDemo, MODO_DEMO, UID_DEMO } from './demo';
import { lanzar } from '../lib/errores';
import { avisoSinPunto } from '../lib/separadores';
import type { Cuenta } from '../lib/cuenta-abierta';

export async function cargarAvisos(limite = 30): Promise<AvisoDb[]> {
  if (MODO_DEMO) {
    await esperar();
    const ahora = new Date().toISOString();
    return db.avisos.filter((a) => a.publicado && (a.publicar_en ?? a.created_at) <= ahora).slice(0, limite);
  }
  // Los programados todavía no se muestran (el admin los ve en su panel).
  const { data, error } = await supabase
    .from('avisos')
    .select('*')
    .eq('publicado', true)
    .lte('publicar_en', new Date().toISOString())
    .order('publicar_en', { ascending: false })
    .limit(limite);
  lanzar(error);
  return (data ?? []).map(avisoSinPunto);
}

export async function cargarAviso(id: string): Promise<AvisoDb | null> {
  if (MODO_DEMO) return db.avisos.find((a) => a.id === id) ?? null;
  const { data, error } = await supabase.from('avisos').select('*').eq('id', id).maybeSingle();
  lanzar(error);
  return data && avisoSinPunto(data);
}

export async function cargarSocio(uid: string): Promise<SocioDb | null> {
  if (MODO_DEMO) {
    await esperar(150);
    return db.socio;
  }
  const { data, error } = await supabase.from('socios').select('*, vale_hasta').eq('usuario_id', uid).maybeSingle();
  if (error?.code === '42703') {
    // La base todavía no tiene vale_hasta: el carnet se muestra igual, con la cuenta de la app.
    const r = await supabase.from('socios').select('*').eq('usuario_id', uid).maybeSingle();
    lanzar(r.error);
    return r.data;
  }
  lanzar(error);
  return data;
}

/** Con `id`, volver a mandar lo mismo no lo guarda dos veces. */
export async function enviarSugerencia(miCuenta: Cuenta, categoria: string, texto: string, id?: string) {
  if (MODO_DEMO) {
    await esperar(300);
    db.sugerencias.push({ id: id ?? idDemo(), usuario_id: UID_DEMO, categoria, texto, estado: 'recibida', respuesta: null, created_at: new Date().toISOString() });
    return;
  }
  const { error } = await conCuenta(miCuenta).from('sugerencias').insert({ categoria, texto, ...(id ? { id } : {}) });
  if (id && error?.code === '23505') return; // ya había llegado
  if (esTopeSugerencias(error?.message)) {
    // La base mira el tope antes que el id: si este mismo envío era el último del día y ya estaba guardado, llegó.
    if (id) {
      const { data } = await supabase.from('sugerencias').select('id').eq('id', id).maybeSingle();
      if (data) return;
    }
    throw new Error(TOPE_SUGERENCIAS);
  }
  lanzar(error);
}

/** Las sugerencias propias, con su estado y la respuesta del CEQ (la base solo deja leer las propias). */
export async function cargarMisSugerencias(uid: string): Promise<SugerenciaDb[]> {
  if (MODO_DEMO) {
    await esperar(150);
    return ordenarSugerencias(db.sugerencias.filter((x) => x.usuario_id === UID_DEMO));
  }
  // Filtro por usuario: un admin ve todas por la política, y acá van solo las suyas.
  const { data, error } = await supabase.from('sugerencias').select('*').eq('usuario_id', uid).order('created_at', { ascending: false }).limit(50);
  lanzar(error);
  return data ?? [];
}

export interface EncuestaConResultados extends EncuestaDb {
  opciones: { id: string; texto: string; votos: number }[];
  total: number;
  yaVote: boolean;
}

export async function cargarEncuestas(uid: string): Promise<EncuestaConResultados[]> {
  if (MODO_DEMO) {
    await esperar(150);
    return db.encuestas.map((e) => {
      // Como en la base: los votos de una encuesta privada no llegan a quien vota.
      const opciones = db.opciones.filter((o) => o.encuesta_id === e.id).map((o) => ({ id: o.id, texto: o.texto, votos: e.resultados_publicos ? (db.votos[o.id] ?? 0) : 0 }));
      return { ...e, opciones, total: opciones.reduce((s, o) => s + o.votos, 0), yaVote: db.yaVote.has(e.id) };
    });
  }
  const { data: encuestas, error } = await supabase.from('encuestas').select('*').eq('abierta', true).order('created_at', { ascending: false });
  lanzar(error);
  if (!encuestas?.length) return [];
  const ids = encuestas.map((e) => e.id);
  const [rO, rR, rV] = await Promise.all([
    supabase.from('opciones_encuesta').select('*').in('encuesta_id', ids).order('orden'),
    supabase.from('resultados_encuesta').select('*').in('encuesta_id', ids),
    supabase.from('ya_votaron').select('encuesta_id').eq('usuario_id', uid),
  ]);
  lanzar(rO.error);
  const votos = new Map((rR.data ?? []).map((r) => [r.opcion_id, r.votos]));
  const yaVote = new Set((rV.data ?? []).map((v) => v.encuesta_id));
  return encuestas.map((e) => {
    const opciones = (rO.data ?? []).filter((o) => o.encuesta_id === e.id).map((o) => ({ id: o.id, texto: o.texto, votos: votos.get(o.id) ?? 0 }));
    return { ...e, opciones, total: opciones.reduce((s, o) => s + o.votos, 0), yaVote: yaVote.has(e.id) };
  });
}

export async function votar(miCuenta: Cuenta, encuestaId: string, opcionId: string) {
  if (MODO_DEMO) {
    await esperar(250);
    if (db.yaVote.has(encuestaId)) throw new Error('Ya votaste en esta encuesta');
    db.yaVote.add(encuestaId);
    db.votos[opcionId] = (db.votos[opcionId] ?? 0) + 1;
    return;
  }
  const { error } = await conCuenta(miCuenta).rpc('votar', { p_encuesta: encuestaId, p_opcion: opcionId });
  lanzar(error);
}

/** "Hoy", "Ayer", "Hace 3 días" o la fecha, por día de Paraguay (ver src/lib/hace-cuanto.ts). */
export { haceCuanto } from '../lib/hace-cuanto';
