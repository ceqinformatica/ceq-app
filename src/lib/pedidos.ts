/**
 * Lo que se hace con cada pedido a Supabase, y la única puerta para guardar. Sin React Native, para probarlo con
 * node --test y la biblioteca de verdad. Lo arma `supabase.ts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { cuentaAbierta, turnoDeCuenta, type Cuenta } from './cuenta-abierta.ts';
import { esEscritura, esEscrituraDeArchivo, marcarEscritura } from './escrituras.ts';
import { esLecturaDeDatos, esRenovacionDeSesion, LIMITE_RENOVACION_MS, motivoParaNoGuardar, saleSinSesion } from './red-sesion.ts';

/** Lleva la cuenta con la que empezó cada guardado hasta el `fetch`. No sale del celular. */
const CABECERA_CUENTA = 'x-ceq-cuenta';

/** Un pedido que se cancela si no termina (respuesta completa) en `ms`, con un error de red ("timeout"). */
async function pedirConLimite(red: typeof fetch, entrada: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1], ms: number): Promise<Response> {
  const corte = new AbortController();
  let vencio = false;
  const t = setTimeout(() => {
    vencio = true;
    corte.abort();
  }, ms);
  try {
    const r = await red(entrada, { ...init, signal: corte.signal });
    // Se lee acá, dentro del límite: la conexión también se puede cortar a mitad de la respuesta.
    const texto = await r.text();
    return new Response(texto, { status: r.status, statusText: r.statusText, headers: r.headers });
  } catch (e) {
    throw vencio ? new Error('timeout') : e;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Por acá pasan todos los pedidos. Rechaza los guardados que empezaron con otra cuenta (o que no dicen con
 * cuál) y anota cuándo se guardó algo, para que las pantallas que recargan al volver avisen que se están
 * actualizando (ver `escrituras.ts`).
 */
export function crearFetchDeLaApp({ red, clavePublica, haySesion }: { red: typeof fetch; clavePublica: string; haySesion: () => boolean }): typeof fetch {
  return async (entrada, opciones) => {
    const direccion = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const cabeceras = new Headers(opciones?.headers);
    const autorizacion = cabeceras.get('Authorization');
    const empezo = cabeceras.get(CABECERA_CUENTA);
    let init = opciones;
    if (empezo !== null) {
      cabeceras.delete(CABECERA_CUENTA);
      init = { ...opciones, headers: cabeceras };
    }
    if (saleSinSesion(direccion, autorizacion, clavePublica, haySesion())) {
      // Se trata como falta de conexión: se ve lo guardado y se vuelve a probar solo.
      throw new TypeError('Network request failed');
    }
    const metodo = init?.method ?? (typeof entrada === 'object' && 'method' in entrada ? entrada.method : undefined);
    const escribe = esEscritura(direccion, metodo);
    if (escribe || esEscrituraDeArchivo(direccion, metodo)) {
      const motivo = motivoParaNoGuardar(empezo, cuentaAbierta().uid, autorizacion);
      if (motivo) throw new Error(motivo);
    }
    const turno = turnoDeCuenta();
    const respuesta = await (esRenovacionDeSesion(direccion) ? pedirConLimite(red, entrada, init, LIMITE_RENOVACION_MS) : red(entrada, init));
    if (respuesta.ok && escribe) marcarEscritura();
    // Lo que se leyó con una cuenta y llega con otra abierta (o ninguna) no se entrega a nadie. Lo que se guardó
    // sí contesta: decir que falló haría que se intente de nuevo.
    if (turno !== turnoDeCuenta() && !escribe && esLecturaDeDatos(direccion)) throw new TypeError('Network request failed');
    return respuesta;
  };
}

/** El mismo cliente, con cada pedido marcado con la cuenta con la que empezó el guardado. */
export function clienteDe<B>(cliente: SupabaseClient<B>, cuenta: Cuenta) {
  type Cliente = SupabaseClient<B>;
  const uid = cuenta.uid ?? '';
  const simple = cliente as unknown as SupabaseClient;
  const desde = (tabla: string) => {
    const pedido = simple.from(tabla);
    pedido.headers.set(CABECERA_CUENTA, uid);
    return pedido;
  };
  const rpc = (...datos: Parameters<typeof simple.rpc>) => simple.rpc(...datos).setHeader(CABECERA_CUENTA, uid);
  return {
    // Los tipos de cada tabla y función son los del cliente: acá solo se agrega de quién es.
    from: desde as unknown as Cliente['from'],
    rpc: rpc as unknown as Cliente['rpc'],
    storage: { from: (deposito: string) => cliente.storage.from(deposito).setHeader(CABECERA_CUENTA, uid) },
  };
}
