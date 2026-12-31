import { lanzar } from '../lib/errores';
import { conCuenta, supabase } from '../lib/supabase';
import type { MiVeto, VetoPanel } from '../lib/vetos';
import { MODO_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

/** El veto de mi cuenta, o null si ya no hay ninguno. */
export async function cargarMiVeto(): Promise<MiVeto | null> {
  if (MODO_DEMO) return null;
  const { data, error } = await supabase.rpc('mi_veto');
  lanzar(error);
  return data?.[0] ?? null;
}

export async function apelarVeto(miCuenta: Cuenta, texto: string): Promise<void> {
  if (MODO_DEMO) return;
  const { error } = await conCuenta(miCuenta).rpc('apelar_veto', { p_texto: texto.trim() });
  lanzar(error);
}

/* ---- Panel del CEQ ---- */
export type FiltroVetos = 'activos' | 'levantados';

export async function cargarVetos(filtro: FiltroVetos): Promise<VetoPanel[]> {
  if (MODO_DEMO) return [];
  const { data, error } = await supabase.rpc('vetos_para_panel', { p_filtro: filtro });
  lanzar(error);
  return data ?? [];
}

export async function vetarCuenta(miCuenta: Cuenta, usuario: string, motivo: string, reporte: string): Promise<void> {
  if (MODO_DEMO) return;
  const { error } = await conCuenta(miCuenta).rpc('vetar_cuenta', { p_usuario: usuario, p_motivo: motivo.trim(), p_reporte: reporte });
  lanzar(error);
}

/** Suspende a quien publicó una tutoría y saca la publicación. */
export async function vetarTutor(miCuenta: Cuenta, tutoria: string, motivo: string): Promise<void> {
  if (MODO_DEMO) return;
  const { error } = await conCuenta(miCuenta).rpc('vetar_tutor', { p_tutoria: tutoria, p_motivo: motivo.trim() });
  lanzar(error);
}

export async function resolverVeto(miCuenta: Cuenta, id: string, levantar: boolean, respuesta: string): Promise<void> {
  if (MODO_DEMO) return;
  const { error } = await conCuenta(miCuenta).rpc('resolver_veto', { p_veto: id, p_levantar: levantar, p_respuesta: respuesta.trim() || null });
  lanzar(error);
}

export async function apelacionesPorRevisar(): Promise<number> {
  if (MODO_DEMO) return 0;
  const { data, error } = await supabase.rpc('apelaciones_por_revisar');
  lanzar(error);
  return data ?? 0;
}
