/**
 * Suspensión de cuentas y apelación: lógica pura (sin React ni Supabase) con pruebas.
 * Por dentro se llama "veto"; en todo lo que se lee va "suspendida" (pedido de Josie, 30/12/2026).
 * La suspensión la pone siempre una persona del CEQ desde el panel, con un motivo; la base
 * es la que corta el acceso (migración 20261231080000) y la app solo lo muestra.
 */
import { MESES } from './calendario.ts';
import { CORREO_CONTACTO, DURACION_SUSPENSION } from './legal.ts';

/** Lo que ve la persona vetada. No dice quién la vetó ni nada de la publicación reportada. */
export type MiVeto = {
  motivo: string; desde: string; hasta: string; apelacion: string | null; apelada_en: string | null; respuesta: string | null; respondida_en: string | null;
};

/** Un veto en el panel del CEQ. Sin nombre ni correo: la persona eliminó su cuenta. */
export type VetoPanel = {
  id: string; nombre: string | null; correo: string | null; motivo: string; created_at: string; vetado_por: string | null;
  apelacion: string | null; apelada_en: string | null; respuesta: string | null; respondida_en: string | null; respondida_por: string | null;
  levantado_en: string | null; levantado_por: string | null;
  /** El día en que termina (AAAA-MM-DD), y si terminó sola por la fecha. */
  hasta: string; terminado: boolean;
};

export const MIN_MOTIVO = 10;
export const MAX_MOTIVO = 300;
export const MIN_APELACION = 10;
export const MAX_APELACION = 1000;
export const MAX_RESPUESTA = 500;

export function problemaMotivo(t: string): string | null {
  const n = t.trim().length;
  if (n < MIN_MOTIVO) return 'Escribí el motivo con un poco más de detalle: lo va a leer la persona suspendida.';
  return n > MAX_MOTIVO ? `El motivo puede tener hasta ${MAX_MOTIVO} letras.` : null;
}

export function problemaApelacion(t: string): string | null {
  const n = t.trim().length;
  if (n < MIN_APELACION) return 'Contanos un poco más: qué pasó y por qué pedís que lo revisen.';
  return n > MAX_APELACION ? `La apelación puede tener hasta ${MAX_APELACION} letras.` : null;
}

/** "30 de junio de 2027". La base manda el día solo, sin hora: se lee tal cual, sin pasar por la zona horaria del celular. */
export function diaLargo(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** Lo que se pregunta antes de suspender. A quien publicó, además se le saca la publicación. */
export const detalleSuspender = (esTutor: boolean) =>
  `No va a poder usar la app por ${DURACION_SUSPENSION}${esTutor ? ', y se saca su publicación' : ''}. Va a ver el motivo y puede apelar.`;

/** En qué anda la apelación, para la pantalla de la persona vetada. */
export function estadoApelacion(v: Pick<MiVeto, 'apelada_en' | 'respondida_en'>): 'puede_apelar' | 'en_revision' | 'respondida' {
  if (!v.apelada_en) return 'puede_apelar';
  return v.respondida_en ? 'respondida' : 'en_revision';
}

/** ¿Hay una apelación esperando respuesta? (para marcarla en el panel) */
export const esperaRespuesta = (v: Pick<VetoPanel, 'apelada_en' | 'respondida_en' | 'levantado_en'>) => Boolean(v.apelada_en && !v.respondida_en && !v.levantado_en);

export const nombreVetado = (v: Pick<VetoPanel, 'nombre' | 'correo'>) => v.nombre?.trim() || v.correo || 'Cuenta eliminada';

/** "Hizo 5 reportes: en 3 el CEQ mantuvo la publicación." Ayuda a decidir; no decide nada. */
export function historialDeReportes(hechos: number, desestimados: number): string {
  const total = hechos === 1 ? 'Hizo 1 reporte' : `Hizo ${hechos} reportes`;
  if (!desestimados) return `${total}. Ninguno se desestimó hasta ahora.`;
  if (hechos === 1) return `${total}, y el CEQ mantuvo la publicación.`;
  return `${total}: en ${desestimados} el CEQ mantuvo la publicación.`;
}

/** Al reportar no se nombra la suspensión, para no asustar a quien reporta de buena fe: las razones están en los términos. */
export const AVISO_REPORTE = 'El CEQ ve quién reporta; la persona reportada, no.';
export const CONTACTO_VETO = `Si necesitás algo más, escribí a ${CORREO_CONTACTO}.`;
