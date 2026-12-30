/**
 * Números del reglamento editables desde el panel (tabla reglamento_ajustes).
 * La app los carga al abrir (y al volver a primer plano), los guarda para uso
 * sin internet y, si no llegan, usa los del reglamento.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { ajustes, deFila, fijarAjustes, type AjustesReglamento } from '../lib/ajustes-reglamento';
import { camposQueCambiaron, valoresDeReglamento, type CambioAdmin } from '../lib/historial';
import { fijarTextos } from '../lib/textos-app';
import { lanzar } from '../lib/errores';
import { conCuenta, supabase } from '../lib/supabase';
import type { ReglamentoAjustesDb, TextoAppDb } from '../lib/tipos-db';
import { guardarCache, leerCache, sellar } from './cache';
import { esperar, MODO_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

const CLAVE = 'reglamento-ajustes';
const CLAVE_TEXTOS = 'textos-app';

/** Lee de Supabase (y guarda). Si falla, queda lo que ya había (guardado o el del reglamento). */
export async function actualizarAjustes(): Promise<AjustesReglamento> {
  if (MODO_DEMO) return ajustes();
  const sello = sellar();
  try {
    const { data, error } = await supabase.from('reglamento_ajustes').select('*').eq('id', true).maybeSingle();
    lanzar(error);
    if (data) {
      guardarCache(CLAVE, data, sello);
      deFila(data as ReglamentoAjustesDb);
    }
  } catch {
    // Sin internet o migración sin aplicar: se sigue con lo que hay.
  }
  try {
    const { data, error } = await supabase.from('textos_app').select('clave, valor');
    lanzar(error);
    if (data) {
      guardarCache(CLAVE_TEXTOS, data, sello);
      fijarTextos(data);
    }
  } catch {
    // Igual: se siguen usando los textos que ya había.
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
      const textos = await leerCache<Pick<TextoAppDb, 'clave' | 'valor'>[]>(CLAVE_TEXTOS);
      if (vivo && textos) fijarTextos(textos.valor);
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

export async function guardarAjustesAdmin(miCuenta: Cuenta, a: AjustesReglamento): Promise<void> {
  if (MODO_DEMO) {
    await esperar(150);
    fijarAjustes(a);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('reglamento_ajustes').upsert({
    id: true, recuperacion_desde: a.recuperacionDesde, recuperacion_minimo: a.recuperacionMinimo, pg_minimo_recuperado: a.pgMinimoRecuperado,
    final_minimo: a.finalMinimo, peso_firma: a.pesoFirma, peso_final: a.pesoFinal,
    nota_2_desde: a.notaDos, nota_3_desde: a.notaTres, nota_4_desde: a.notaCuatro, nota_5_desde: a.notaCinco,
  });
  lanzar(error);
  fijarAjustes(a);
}

/* ---------------- Textos (glosario y recorrido) ---------------- */

/** Demo: se guardan en memoria. */
const textosDemo = new Map<string, unknown>();

export async function cargarTextosAdmin(): Promise<{ clave: string; valor: unknown }[]> {
  if (MODO_DEMO) {
    await esperar(100);
    return [...textosDemo].map(([clave, valor]) => ({ clave, valor }));
  }
  const { data, error } = await supabase.from('textos_app').select('clave, valor');
  lanzar(error);
  return data ?? [];
}

/** Guarda un texto (valor null = volver al original de la app) y lo aplica ya en este celular. */
export async function guardarTextoApp(miCuenta: Cuenta, clave: 'glosario' | 'recorrido' | 'recorrido_pasos' | 'carnet' | 'contactos' | 'ajustes', valor: unknown | null): Promise<void> {
  if (MODO_DEMO) {
    await esperar(120);
    if (valor == null) textosDemo.delete(clave);
    else textosDemo.set(clave, valor);
    fijarTextos([...textosDemo].map(([c, v]) => ({ clave: c, valor: v })));
    return;
  }
  const { data: escritas, error } = valor == null
    ? await conCuenta(miCuenta).from('textos_app').delete().eq('clave', clave).select('clave')
    : await conCuenta(miCuenta).from('textos_app').upsert({ clave, valor: valor as never }).select('clave');
  lanzar(error);
  // La seguridad de la base puede filtrar la escritura sin dar error (por ejemplo, el recorrido solo lo cambia el admin original).
  if (valor != null && !escritas?.length) throw new Error('No se pudo guardar: tu cuenta no tiene permiso para cambiar esto.');
  if (valor == null && !escritas?.length) {
    // Borrar algo que no existía está bien; si sigue ahí, la base no dejó borrarlo.
    const { data: sigue, error: errorControl } = await supabase.from('textos_app').select('clave').eq('clave', clave);
    lanzar(errorControl);
    if (sigue?.length) throw new Error('No se pudo volver atrás: tu cuenta no tiene permiso para cambiar esto.');
  }
  // Si la relectura falla, se deja lo que había: vaciar la memoria haría creer que se perdió todo.
  const { data, error: errorLeer } = await supabase.from('textos_app').select('clave, valor');
  if (!errorLeer && data) fijarTextos(data);
}

/* ---------------- Historial de cambios del panel ---------------- */

/** Los últimos cambios de textos y reglamento (solo los ve un admin). Con la migración sin aplicar, falla con un error que el panel muestra. */
export async function cargarHistorial(limite = 100): Promise<(CambioAdmin & { autor: string | null })[]> {
  if (MODO_DEMO) {
    await esperar(100);
    return [];
  }
  const { data, error } = await supabase.from('cambios_admin').select('*').order('creado_en', { ascending: false }).order('id', { ascending: false }).limit(limite);
  lanzar(error);
  const filas = (data ?? []) as CambioAdmin[];
  const ids = [...new Set(filas.map((f) => f.usuario_id).filter((x): x is string => !!x))];
  const nombres = new Map<string, string | null>();
  if (ids.length) {
    const { data: ps } = await supabase.from('perfiles').select('id, nombre').in('id', ids);
    for (const p of ps ?? []) nombres.set(p.id, p.nombre);
  }
  return filas.map((f) => ({ ...f, autor: f.usuario_id ? nombres.get(f.usuario_id) ?? null : null }));
}

/** Vuelve a poner lo que había antes de un cambio (solo se llama con el último de su clave). Queda en el historial. */
export async function deshacerCambio(miCuenta: Cuenta, c: CambioAdmin): Promise<void> {
  // Por si otro admin guardó mientras tanto: volver atrás pisaría su cambio.
  const { data: nuevos, error: errorNuevos } = await supabase.from('cambios_admin').select('id').eq('tabla', c.tabla).eq('clave', c.clave).gt('id', c.id).limit(1);
  lanzar(errorNuevos);
  if (nuevos?.length) throw new Error('Hubo un cambio más nuevo mientras mirabas. Volvé a abrir el historial.');
  if (c.tabla === 'textos_app') {
    await guardarTextoApp(miCuenta, c.clave as Parameters<typeof guardarTextoApp>[1], c.antes ?? null);
    return;
  }
  const valores = valoresDeReglamento(c.antes, camposQueCambiaron(c.antes, c.despues));
  if (!valores) throw new Error('No hay valores anteriores para volver.');
  // UPDATE y no upsert: el upsert completa lo que falta con valores por defecto y choca con la escala guardada.
  const { data, error } = await conCuenta(miCuenta).from('reglamento_ajustes').update(valores as never).eq('id', true).select('id');
  lanzar(error);
  if (!data?.length) throw new Error('No se pudo volver atrás: no se encontró el reglamento.');
  await actualizarAjustes();
}
