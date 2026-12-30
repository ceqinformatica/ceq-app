import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { almacenSeguro } from './almacenSeguro';
import { turnoDeCuenta } from './cuenta-abierta';
import { esEscritura, marcarEscritura } from './escrituras';
import { esLecturaDeDatos, esRenovacionDeSesion, LIMITE_RENOVACION_MS, saleSinSesion } from './red-sesion';
import type { Database } from './tipos-db';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const claveAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(url && claveAnon);

// Si faltan las variables, la app muestra un aviso en vez de cerrarse.
/**
 * Anota cuándo se guardó algo, para que las pantallas que recargan al volver
 * avisen que se están actualizando (ver `escrituras.ts`).
 */
const fetchQueAnota: typeof fetch = async (entrada, init) => {
  const direccion = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (saleSinSesion(direccion, new Headers(init?.headers).get('Authorization'), claveAnon || 'sin-configurar', sesionAbierta)) {
    // Se trata como falta de conexión: se ve lo guardado y se vuelve a probar solo.
    throw new TypeError('Network request failed');
  }
  const turno = turnoDeCuenta();
  const respuesta = await (esRenovacionDeSesion(direccion) ? pedirConLimite(entrada, init, LIMITE_RENOVACION_MS) : fetch(entrada, init));
  const metodo = init?.method ?? (typeof entrada === 'object' && 'method' in entrada ? entrada.method : undefined);
  const escribe = esEscritura(direccion, metodo);
  if (respuesta.ok && escribe) marcarEscritura();
  // Lo que se leyó con una cuenta y llega con otra abierta (o ninguna) no se entrega a nadie. Lo que se guardó
  // sí contesta: decir que falló haría que se intente de nuevo, en la cuenta que no es.
  if (turno !== turnoDeCuenta() && !escribe && esLecturaDeDatos(direccion)) throw new TypeError('Network request failed');
  return respuesta;
};

/** Hay una cuenta con sesión en la app (la fija SesionProvider). */
let sesionAbierta = false;
export function fijarSesionAbierta(abierta: boolean) {
  sesionAbierta = abierta;
}

/** Un pedido que se cancela si no termina (respuesta completa) en `ms`, con un error de red ("timeout"). */
async function pedirConLimite(entrada: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1], ms: number): Promise<Response> {
  const corte = new AbortController();
  let vencio = false;
  const t = setTimeout(() => {
    vencio = true;
    corte.abort();
  }, ms);
  try {
    const r = await fetch(entrada, { ...init, signal: corte.signal });
    // Se lee acá, dentro del límite: la conexión también se puede cortar a mitad de la respuesta.
    const texto = await r.text();
    return new Response(texto, { status: r.status, statusText: r.statusText, headers: r.headers });
  } catch (e) {
    throw vencio ? new Error('timeout') : e;
  } finally {
    clearTimeout(t);
  }
}

export const supabase = createClient<Database>(url || 'https://sin-configurar.supabase.co', claveAnon || 'sin-configurar', {
  global: { fetch: fetchQueAnota },
  auth: {
    storage: almacenSeguro,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
    // Cada enlace trae el id de su flujo (sb_flow_id): así el enlace del PIN
    // no depende de que no se haya empezado otro inicio de sesión después.
    experimental: { appendPkceFlowIdToRedirects: true },
  },
});

// Refresca el token solo con la app en primer plano.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
