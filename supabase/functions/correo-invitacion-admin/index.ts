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
//                       salir por 25 ni 587.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
//
// Se sube sin verificar JWT (la llama la base, sin sesión):
//   supabase functions deploy correo-invitacion-admin --no-verify-jwt
import nodemailer from 'npm:nodemailer@6.10.1';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const filas = (await rpc('tomar_correo_invitacion_admin', { p_id: id })) as Correo[] | null;
  const correo = filas?.[0];
  if (!correo) return respuesta(200, 'Nada para mandar');

  const usuario = Deno.env.get('BREVO_SMTP_USUARIO');
  const clave = Deno.env.get('BREVO_SMTP_CLAVE');
  const remitente = Deno.env.get('CORREO_REMITENTE');
  if (!usuario || !clave || !remitente) {
    await rpc('marcar_correo_invitacion_admin', { p_id: id, p_estado: 'sin_configurar' });
    return respuesta(503, 'Falta configurar el SMTP de Brevo');
  }
  const puerto = Number(Deno.env.get('BREVO_SMTP_PUERTO') ?? '465');
  try {
    const transporte = nodemailer.createTransport({
      host: Deno.env.get('BREVO_SMTP_HOST') ?? 'smtp-relay.brevo.com',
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
      from: { name: 'Portal CEQ', address: remitente },
      to: correo.destinatario,
      subject: correo.asunto,
      html: correo.html,
      text: correo.texto,
    });
  } catch (e) {
    console.error('No salió el correo de invitación', e instanceof Error ? e.message : e);
    await rpc('marcar_correo_invitacion_admin', { p_id: id, p_estado: 'error' });
    return respuesta(502, 'El SMTP no aceptó el correo');
  }
  await rpc('marcar_correo_invitacion_admin', { p_id: id, p_estado: 'enviado' });
  return respuesta(200, 'Enviado');
}

if (import.meta.main) Deno.serve(atender);
