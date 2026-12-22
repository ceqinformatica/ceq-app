// Función de Supabase: manda por el SMTP de Brevo el correo de una invitación
// para ser admin. La llama la base (pg_net) con {"id": "<invitación>"}.
//
// No recibe el texto ni el destinatario: se los pide a la base con la clave de
// servicio (tomar_correo_invitacion_admin), que solo los da para una invitación
// pendiente y una vez por envío. Así, aunque alguien la llame, no sirve para
// mandar otra cosa ni a otra persona.
//
// Solo atiende pedidos con el header x-ceq-secreto igual al secreto
// CORREO_FUNCION_SECRETO (el mismo que guarda la base en Vault como
// secreto_funcion_correo); si no, responde 401.
//
// Secretos (Edge Functions > Secrets):
//   CORREO_FUNCION_SECRETO  el mismo texto que secreto_funcion_correo en Vault
//   BREVO_SMTP_USUARIO  el "Login" SMTP que muestra Brevo (SMTP y API > SMTP)
//   BREVO_SMTP_CLAVE    una clave SMTP de Brevo (no la clave de API)
//   CORREO_REMITENTE    un remitente verificado en Brevo
//   BREVO_SMTP_PUERTO   opcional: 465 (por defecto) o 2525. Supabase no deja
//                       salir por 25 ni 587; cualquier otro valor se rechaza.
// El servidor es siempre smtp-relay.brevo.com.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
//
// Se sube sin verificar JWT (la llama la base, sin sesión):
//   supabase functions deploy correo-invitacion-admin --no-verify-jwt
import nodemailer from 'npm:nodemailer@10.6.7';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Una sola dirección simple: sin comas, espacios, comillas, <>, ni nombre.
// Así nodemailer no puede leer en ella otra dirección distinta.
const CORREO_SIMPLE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const SERVIDOR = 'smtp-relay.brevo.com';
const PUERTOS = new Set([465, 2525]);

type Correo = { destinatario: string; asunto: string; html: string; texto: string };

function respuesta(estado: number, mensaje: string) {
  return new Response(JSON.stringify({ mensaje }), { status: estado, headers: { 'Content-Type': 'application/json' } });
}

async function rpc(nombre: string, cuerpo: Record<string, unknown>): Promise<unknown> {
  const url = Deno.env.get('SUPABASE_URL');
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !clave) throw new Error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${url}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${nombre} respondió ${r.status}`);
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

/** Anota el resultado; si la base no responde, queda en 'enviando' y se reintenta a los 5 minutos. */
async function marcar(id: string, estado: 'enviado' | 'error' | 'sin_configurar') {
  try {
    await rpc('marcar_correo_invitacion_admin', { p_id: id, p_estado: estado });
  } catch (e) {
    console.error('No se pudo anotar el estado del correo', e instanceof Error ? e.message : e);
  }
}

/** Compara sin cortar en la primera diferencia, para no dar pistas por el tiempo. */
function iguales(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

export async function atender(pedido: Request): Promise<Response> {
  if (pedido.method !== 'POST') return respuesta(405, 'Solo POST');
  const esperado = Deno.env.get('CORREO_FUNCION_SECRETO') ?? '';
  if (esperado.length < 16 || !iguales(pedido.headers.get('x-ceq-secreto') ?? '', esperado)) {
    return respuesta(401, 'No autorizado');
  }
  let id: unknown;
  try {
    id = (await pedido.json())?.id;
  } catch {
    return respuesta(400, 'Cuerpo inválido');
  }
  if (typeof id !== 'string' || !UUID.test(id)) return respuesta(400, 'Falta el id de la invitación');

  let correo: Correo | undefined;
  try {
    const filas = (await rpc('tomar_correo_invitacion_admin', { p_id: id })) as Correo[] | null;
    correo = filas?.[0];
  } catch (e) {
    console.error('No se pudo leer la invitación', e instanceof Error ? e.message : e);
    return respuesta(502, 'La base no respondió');
  }
  if (!correo) return respuesta(200, 'Nada para mandar');
  if (typeof correo.destinatario !== 'string' || !CORREO_SIMPLE.test(correo.destinatario)) {
    await marcar(id, 'error');
    return respuesta(422, 'Destinatario inválido');
  }

  const usuario = Deno.env.get('BREVO_SMTP_USUARIO');
  const clave = Deno.env.get('BREVO_SMTP_CLAVE');
  const remitente = Deno.env.get('CORREO_REMITENTE');
  if (!usuario || !clave || !remitente) {
    await marcar(id, 'sin_configurar');
    return respuesta(503, 'Falta configurar el SMTP de Brevo');
  }
  const puerto = Number(Deno.env.get('BREVO_SMTP_PUERTO') ?? '465');
  if (!PUERTOS.has(puerto) || !CORREO_SIMPLE.test(remitente)) {
    await marcar(id, 'sin_configurar');
    return respuesta(503, 'El puerto o el remitente no son válidos');
  }
  try {
    const transporte = nodemailer.createTransport({
      host: SERVIDOR,
      port: puerto,
      // 465 va cifrado desde el principio; 2525 pasa a cifrado con STARTTLS.
      secure: puerto === 465,
      requireTLS: puerto !== 465,
      auth: { user: usuario, pass: clave },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
    await transporte.sendMail({
      from: { name: 'Portal FCQ', address: remitente },
      to: correo.destinatario,
      // El sobre SMTP va fijo a esa única dirección, aunque nodemailer
      // interpretara distinto el encabezado To.
      envelope: { from: remitente, to: [correo.destinatario] },
      subject: correo.asunto,
      html: correo.html,
      text: correo.texto,
    });
  } catch (e) {
    console.error('No salió el correo de invitación', e instanceof Error ? e.message : e);
    await marcar(id, 'error');
    return respuesta(502, 'El SMTP no aceptó el correo');
  }
  await marcar(id, 'enviado');
  return respuesta(200, 'Enviado');
}

if (import.meta.main) Deno.serve(atender);
