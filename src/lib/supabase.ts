import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { almacenSeguro } from './almacenSeguro';
import type { Cuenta } from './cuenta-abierta';
import { clienteDe, crearFetchDeLaApp } from './pedidos';
import type { Database } from './tipos-db';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const claveAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(url && claveAnon);

/** Hay una cuenta con sesión en la app (la fija SesionProvider). */
let sesionAbierta = false;
export function fijarSesionAbierta(abierta: boolean) {
  sesionAbierta = abierta;
}

// Si faltan las variables, la app muestra un aviso en vez de cerrarse.
export const supabase = createClient<Database>(url || 'https://sin-configurar.supabase.co', claveAnon || 'sin-configurar', {
  global: { fetch: crearFetchDeLaApp({ red: (entrada, opciones) => fetch(entrada, opciones), clavePublica: claveAnon || 'sin-configurar', haySesion: () => sesionAbierta }) },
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

/**
 * Para guardar: el mismo cliente, con la cuenta con la que empezó. `supabase` solo sirve para leer: un guardado
 * que no pasa por acá se rechaza (ver `pedidos.ts`), y la prueba de guardados no lo deja entrar.
 */
export const conCuenta = (cuenta: Cuenta) => clienteDe(supabase, cuenta);

// Refresca el token solo con la app en primer plano.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
