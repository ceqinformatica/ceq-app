/**
 * Números del reglamento editables desde el panel (tabla reglamento_ajustes).
 * La app los carga al abrir (y al volver a primer plano), los guarda para uso
 * sin internet y, si no llegan, usa los del reglamento.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { ajustes, deFila, fijarAjustes, type AjustesReglamento } from '../lib/ajustes-reglamento';
import { lanzar } from '../lib/errores';
import { supabase } from '../lib/supabase';
import type { ReglamentoAjustesDb } from '../lib/tipos-db';
import { guardarCache, leerCache } from './cache';
import { esperar, MODO_DEMO } from './demo';

const CLAVE = 'reglamento-ajustes';

/** Lee de Supabase (y guarda). Si falla, queda lo que ya había (guardado o el del reglamento). */
export async function actualizarAjustes(): Promise<AjustesReglamento> {
  if (MODO_DEMO) return ajustes();
  try {
    const { data, error } = await supabase.from('reglamento_ajustes').select('*').eq('id', true).maybeSingle();
    lanzar(error);
    if (data) {
      guardarCache(CLAVE, data);
      return deFila(data as ReglamentoAjustesDb);
    }
  } catch {
    // Sin internet o migración sin aplicar: se sigue con lo que hay.
  }
  return ajustes();
}

/** Arranca la carga: primero lo guardado en el celular (rápido), después lo de la base. */
export function useAjustesReglamento(uid: string | null) {
  useEffect(() => {
    if (!uid || MODO_DEMO) return;
    let vivo = true;
    (async () => {
      const guardado = await leerCache<ReglamentoAjustesDb>(CLAVE);
      if (vivo && guardado) deFila(guardado.valor);
      if (vivo) await actualizarAjustes();
    })();
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') actualizarAjustes();
    });
    return () => {
      vivo = false;
      sub.remove();
    };
  }, [uid]);
}

/** Panel: lo vigente. */
export async function cargarAjustesAdmin(): Promise<AjustesReglamento> {
  if (MODO_DEMO) {
    await esperar(120);
    return ajustes();
  }
  const { data, error } = await supabase.from('reglamento_ajustes').select('*').eq('id', true).maybeSingle();
  lanzar(error);
  return data ? deFila(data as ReglamentoAjustesDb) : fijarAjustes(null);
}

export async function guardarAjustesAdmin(a: AjustesReglamento): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    fijarAjustes(a);
    return;
  }
  const { error } = await supabase.from('reglamento_ajustes').upsert({
    id: true, recuperacion_desde: a.recuperacionDesde, recuperacion_minimo: a.recuperacionMinimo, pg_minimo_recuperado: a.pgMinimoRecuperado,
    final_minimo: a.finalMinimo, peso_firma: a.pesoFirma, peso_final: a.pesoFinal,
  });
  lanzar(error);
  fijarAjustes(a);
}
