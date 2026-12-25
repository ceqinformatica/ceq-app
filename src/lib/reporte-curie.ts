/**
 * Reportar una respuesta de Curie. El reporte le llega al CEQ como una sugerencia más, con su
 * propia categoría, así lo lee y lo responde en el panel que ya usa. Acá se arma el texto, y la hoja
 * muestra estas mismas partes antes de enviar: lo que se ve es lo que sale.
 */
import { mensajesParaIa, type MensajeGuardadoCharla } from './curie-charla.ts';

export const CATEGORIA_REPORTE = 'Reporte de Curie';
export const MOTIVOS_REPORTE = ['Ofensiva o inapropiada', 'Información incorrecta', 'Otro problema'] as const;
export type MotivoReporte = (typeof MOTIVOS_REPORTE)[number];

/** Tope del texto de una sugerencia en la base. */
export const MAX_REPORTE = 2000;
export const MAX_COMENTARIO_REPORTE = 300;
const MAX_PREGUNTA_REPORTE = 500;

export type ParteReporte = { clave: 'motivo' | 'comentario' | 'pregunta' | 'respuesta'; titulo: string; texto: string };
export type DatosReporte = {
  motivo: MotivoReporte;
  comentario?: string;
  pregunta: string | null;
  /** null: la respuesta no se manda (usó los datos académicos de la persona). */
  respuesta: string | null;
};

type MensajeChat = MensajeGuardadoCharla & { id: number };

/** Solo se reporta lo que redactó la IA: los avisos, la agenda y los textos citados tal cual no. */
export const sePuedeReportar = (m: MensajeGuardadoCharla) => m.de === 'bot' && m.automatica === true;

/**
 * Lo que se puede mandar de una respuesta y la pregunta que la originó. Si la respuesta usó las materias o las
 * notas de la persona, su texto no sale del celular: el CEQ no ve notas (política de privacidad).
 */
export function paraReportar(mensajes: MensajeChat[], id: number): { id: number; pregunta: string | null; respuesta: string | null } | null {
  const i = mensajes.findIndex((m) => m.id === id);
  const m = mensajes[i];
  if (!m || !sePuedeReportar(m)) return null;
  const previa = mensajes[i - 1];
  return { id, pregunta: previa?.de === 'yo' ? previa.texto : null, respuesta: mensajesParaIa([m]).length ? m.texto : null };
}

/** Recorta por letras completas (un emoji no se parte a la mitad) y lo marca con puntos suspensivos. */
function recortar(t: string, n: number): string {
  const letras = Array.from(t);
  return letras.length <= n ? t : `${letras.slice(0, Math.max(0, n - 1)).join('').trimEnd()}…`;
}

const linea = (p: ParteReporte) => `${p.titulo}: ${p.texto}`;

/** Las partes del reporte, en orden y ya recortadas. La respuesta usa el lugar que dejan las demás. */
export function partesReporte({ motivo, comentario, pregunta, respuesta }: DatosReporte): ParteReporte[] {
  const partes: ParteReporte[] = [{ clave: 'motivo', titulo: 'Motivo', texto: motivo }];
  const c = recortar((comentario ?? '').trim(), MAX_COMENTARIO_REPORTE);
  if (c) partes.push({ clave: 'comentario', titulo: 'Comentario', texto: c });
  const p = recortar((pregunta ?? '').trim(), MAX_PREGUNTA_REPORTE);
  if (p) partes.push({ clave: 'pregunta', titulo: 'Pregunta', texto: p });
  const r = (respuesta ?? '').trim();
  if (r) {
    const parte: ParteReporte = { clave: 'respuesta', titulo: 'Respuesta de Curie', texto: '' };
    const usado = Array.from([...partes, parte].map(linea).join('\n')).length;
    partes.push({ ...parte, texto: recortar(r, MAX_REPORTE - usado) });
  }
  return partes;
}

/** La línea fija arriba del botón: qué más sale, aunque la vista previa haya quedado más abajo, y quién lo lee. */
export function avisoDeEnvio(partes: Pick<ParteReporte, 'clave'>[]): string {
  const pregunta = partes.some((p) => p.clave === 'pregunta');
  const respuesta = partes.some((p) => p.clave === 'respuesta');
  const envio = pregunta && respuesta ? 'También se envían tu pregunta y la respuesta. ' : pregunta ? 'También se envía tu pregunta. ' : respuesta ? 'También se envía la respuesta. ' : '';
  return `${envio}Lo lee el CEQ, que puede ver quién lo mandó.`;
}

/** El texto que se guarda: una parte por renglón. */
export const textoReporte = (d: DatosReporte): string => partesReporte(d).map(linea).join('\n');
