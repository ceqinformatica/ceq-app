// Función de Supabase: manda las notificaciones de la versión web para estudiantes
// (Web Push). La app de Android no pasa por acá: sigue saliendo por Expo.
//
// La llama la base (mandar_notificaciones_web, cada 30 segundos si hay algo) con
// {"lote": "<uuid>"}. No recibe el texto ni a quién: se los pide a la base con la
// clave de servicio (tomar_lote_web), que los entrega una sola vez y solo para un
// lote pendiente. Así, quien la llame sin un número de lote no consigue nada.
//
// La clave que firma los envíos la crea esta función la primera vez que la abren
// (GET) y la guarda en Vault: nadie la copia, no se muestra y no está en el código.
// Abrirla en el navegador después de publicarla deja todo listo y muestra
// {"lista": true}.
//
// No necesita secretos: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
// Se sube sin verificar JWT (la llama la base, sin sesión):
//   supabase functions deploy notificaciones-web --no-verify-jwt
import { cifrar, crearClave, esServicioDeNavegador, firmar, resultadoDe, type Resultado } from './cifrado.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Quién manda: lo piden los servicios de Google, Apple y Mozilla, para saber a quién avisarle si algo anda mal. */
const CONTACTO = 'https://portal-fcq.pages.dev';
const A_LA_VEZ = 25;
const ESPERA_MS = 10_000;

type Clave = { publica: string; privada: string };
type Envio = {
  id: number; endpoint: string; p256dh: string; auth: string; notificacion: string;
  titulo: string; cuerpo: string; ruta: string | null; carrera: string | null; ttl: number;
};

const respuesta = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } });
const queFallo = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function rpc(nombre: string, cuerpo: Record<string, unknown> = {}): Promise<unknown> {
  const url = Deno.env.get('SUPABASE_URL');
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !clave) throw new Error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${url}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  // El código y no el mensaje, que podría repetir un dato.
  if (!r.ok) throw new Error(`${nombre} respondió ${r.status} ${/"code"\s*:\s*"(\w+)"/.exec(texto)?.[1] ?? ''}`);
  return texto ? JSON.parse(texto) : null;
}

const leerClave = async () => ((await rpc('clave_web')) as Clave[] | null)?.[0] ?? null;

/** La clave de los envíos; si todavía no hay, la crea. Si dos llamadas la crean a la vez, vale la que quedó guardada. */
async function claveDeEnvio(): Promise<Clave> {
  const guardada = await leerClave();
  if (guardada) return guardada;
  const nueva = await crearClave();
  await rpc('guardar_clave_web', { p_publica: nueva.publica, p_privada: nueva.privada, p_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/notificaciones-web` });
  const quedo = await leerClave();
  if (!quedo) throw new Error('La clave no quedó guardada');
  return quedo;
}

async function mandar(e: Envio, clave: Clave, firmas: Map<string, Promise<string>>): Promise<Resultado> {
  if (!esServicioDeNavegador(e.endpoint)) return 'error';
  let cuerpo: Awaited<ReturnType<typeof cifrar>>;
  try {
    cuerpo = await cifrar(JSON.stringify({ id: e.notificacion, titulo: e.titulo, cuerpo: e.cuerpo, ruta: e.ruta, carrera: e.carrera }), e);
  } catch {
    // La clave de ese navegador no sirve: probar de nuevo da lo mismo.
    console.error('No se pudo cifrar un envío');
    return 'error';
  }
  try {
    const servicio = new URL(e.endpoint).origin;
    let firma = firmas.get(servicio);
    if (!firma) firmas.set(servicio, (firma = firmar(clave, e.endpoint, CONTACTO)));
    const r = await fetch(e.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(ESPERA_MS),
      headers: { Authorization: await firma, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(e.ttl), Urgency: 'high' },
      body: cuerpo,
    });
    await r.body?.cancel();
    const resultado = resultadoDe(r.status);
    // Sin la dirección: dice de quién es el navegador.
    if (resultado === 'error') console.error(`${servicio} rechazó un envío con ${r.status}`);
    return resultado;
  } catch (error) {
    // Cortado por tiempo o a mitad de camino: pudo haber llegado. El id en la notificación hace que, si llega dos veces, se vea una.
    console.error('No salió un envío', queFallo(error));
    return 'despues';
  }
}

async function mandarLote(lote: string): Promise<void> {
  const clave = await leerClave();
  if (!clave) return;
  const envios = ((await rpc('tomar_lote_web', { p_lote: lote })) as Envio[] | null) ?? [];
  if (!envios.length) return;
  const firmas = new Map<string, Promise<string>>();
  const resultados: { id: number; resultado: Resultado }[] = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, envios.length) }, async () => {
    while (i < envios.length) {
      const e = envios[i++];
      resultados.push({ id: e.id, resultado: await mandar(e, clave, firmas) });
    }
  }));
  await rpc('cerrar_lote_web', { p_lote: lote, p_resultados: resultados });
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

export async function atender(pedido: Request): Promise<Response> {
  if (pedido.method === 'GET') {
    try {
      await claveDeEnvio();
      return respuesta(200, { lista: true });
    } catch (e) {
      console.error('No se pudo preparar la clave', queFallo(e));
      return respuesta(503, { lista: false });
    }
  }
  if (pedido.method !== 'POST') return respuesta(405, { mensaje: 'Solo POST' });
  let lote: unknown;
  try {
    lote = (await pedido.json())?.lote;
  } catch {
    return respuesta(400, { mensaje: 'Cuerpo inválido' });
  }
  if (typeof lote !== 'string' || !UUID.test(lote)) return respuesta(400, { mensaje: 'Falta el lote' });
  const trabajo = mandarLote(lote).catch((e) => console.error('Falló un lote', queFallo(e)));
  // Se contesta enseguida: la base no espera a que salgan todos.
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabajo);
  else await trabajo;
  return respuesta(202, { mensaje: 'Recibido' });
}

if (import.meta.main) Deno.serve(atender);
