/**
 * Reglas de las invitaciones para ser admin (las mismas que aplica la base en
 * 20261216010000_invitaciones_panel_admin.sql; acá solo sirven para mostrar y avisar antes).
 */

export type EstadoInvitacion = 'pendiente' | 'aceptada' | 'rechazada' | 'revocada' | 'vencida';
export type EstadoCorreo = 'pendiente' | 'enviando' | 'enviado' | 'sin_configurar' | 'error';

export interface InvitacionParaMostrar {
  estado: EstadoInvitacion;
  vence_en: string;
  envios: number;
  ultimo_envio: string;
  correo_estado: EstadoCorreo;
}

/** Espera mínima entre dos envíos de la misma invitación. */
export const ESPERA_REENVIO_MS = 10 * 60 * 1000;
/** Envíos por invitación, contando el primero. */
export const MAX_ENVIOS = 5;

const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** El correo como lo guarda la base: sin espacios alrededor y en minúsculas. */
export function normalizarCorreo(texto: string): string {
  return texto.trim().toLowerCase();
}

/** Mensaje si el correo no sirve, o null si sirve. */
export function problemaCorreo(texto: string): string | null {
  const c = normalizarCorreo(texto);
  if (!c) return 'Escribí el correo de la persona.';
  if (c.length > 254 || !CORREO.test(c)) return 'Ese correo no parece válido. Revisalo.';
  return null;
}

/** Estado que se ve: una pendiente que ya pasó su fecha cuenta como vencida. */
export function estadoVisible(inv: Pick<InvitacionParaMostrar, 'estado' | 'vence_en'>, ahora: number): EstadoInvitacion {
  return inv.estado === 'pendiente' && new Date(inv.vence_en).getTime() <= ahora ? 'vencida' : inv.estado;
}

export const TEXTO_ESTADO: Record<EstadoInvitacion, string> = {
  pendiente: 'Esperando respuesta',
  aceptada: 'Aceptó',
  rechazada: 'La rechazó',
  revocada: 'Revocada',
  vencida: 'Venció',
};

export const TEXTO_CORREO: Record<EstadoCorreo, string> = {
  pendiente: 'Mandando el correo',
  enviando: 'Mandando el correo',
  enviado: 'Correo enviado',
  sin_configurar: 'El correo no salió: falta configurar el envío por SMTP en Supabase. Podés compartirle la invitación.',
  error: 'El correo no salió. Podés reenviarlo o compartirle la invitación.',
};

/** Link de la invitación: la página de enlaces abre la app en la invitación. */
export const ENLACE_INVITACION = 'https://ceqinformatica.github.io/abrir.html?ruta=invitacion-admin';

/** Mensaje para mandar la invitación a mano (WhatsApp u otra app), por si el correo no llega. */
export function textoParaCompartir(correo: string): string {
  return `Te invité a ser admin del Portal FCQ. Abrí este link y entrá con ${normalizarCorreo(correo)} para aceptar: ${ENLACE_INVITACION}`;
}

/**
 * Si se puede reenviar ahora: solo las que siguen abiertas (pendientes o
 * vencidas sin responder), con 10 minutos desde el último envío y hasta 5 envíos.
 * Devuelve el motivo si no se puede, o null si se puede.
 */
export function motivoSinReenvio(inv: InvitacionParaMostrar, ahora: number): string | null {
  if (inv.estado !== 'pendiente') return 'Ya no está pendiente.';
  if (inv.envios >= MAX_ENVIOS) return 'Ya la mandaste 5 veces.';
  const falta = new Date(inv.ultimo_envio).getTime() + ESPERA_REENVIO_MS - ahora;
  if (falta > 0) {
    const min = Math.ceil(falta / 60000);
    return `Podés reenviarla en ${min} ${min === 1 ? 'minuto' : 'minutos'}.`;
  }
  return null;
}

/** "vence el 23/12" o "venció el 23/12", con la fecha en hora de Paraguay (UTC-3 todo el año desde 2024). */
export function textoVencimiento(venceIso: string, ahora: number): string {
  const t = new Date(venceIso).getTime();
  const py = new Date(t - 3 * 3600 * 1000);
  return `${t <= ahora ? 'venció' : 'vence'} el ${py.getUTCDate()}/${py.getUTCMonth() + 1}`;
}
