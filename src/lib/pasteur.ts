/**
 * Pasteur, el asistente del Portal FCQ: lo que se resuelve sin consultar a la base
 * (saludos, ayuda), cómo se entienden las repreguntas y dónde se muestra el botón flotante.
 * Puro (sin React ni Supabase) para poder probarlo.
 */
import { MAX_PREGUNTA, limpiarPregunta } from './asistente.ts';

export const NOMBRE_ASISTENTE = 'Pasteur';

export const BIENVENIDA =
  `Hola, soy ${NOMBRE_ASISTENTE}. Te ayudo con el reglamento, los trámites, las materias que se pueden homologar, las correlativas y los contactos del CEQ. Escribime tu duda como se la preguntarías a un compañero.`;

export const AYUDA =
  'Puedo buscar en los textos que cargó el CEQ y mostrarte de dónde sale cada dato. Probá, por ejemplo:\n' +
  '• ¿Cuántas veces puedo faltar a un parcial?\n' +
  '• ¿Qué necesito para rendir el final?\n' +
  '• ¿Puedo homologar Física I?\n' +
  '• ¿Con quién hablo en Secretaría de Informática?\n' +
  'Después podés repreguntar ("¿y si falto a dos?") y entiendo que seguimos con el mismo tema.';

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palabras = (t: string) => sinAcentos(t).replace(/[^a-zñ0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

const SALUDOS = new Set(['hola', 'holaa', 'buenas', 'buen', 'buenos', 'hey', 'ey', 'che', 'saludos', 'dias', 'tardes', 'noches', 'dia']);
const GRACIAS = new Set(['gracias', 'graciass', 'genial', 'perfecto', 'listo', 'ok', 'oka', 'dale', 'buenisimo', 'excelente', 'joya', 'barbaro', 'mil', 'muchas']);
const DESPEDIDAS = new Set(['chau', 'chao', 'adios', 'hasta', 'luego', 'nos', 'vemos', 'bye']);

/**
 * Respuesta inmediata a lo básico (saludar, agradecer, "qué podés hacer"), sin gastar
 * una consulta del día. Devuelve null si hay que buscar en los textos.
 */
export function respuestaBasica(texto: string): string | null {
  const p = palabras(texto);
  if (p.length === 0 || p.length > 6) return null;
  const todas = (c: Set<string>) => p.every((w) => c.has(w));
  const conjunto = new Set(p);
  if (todas(SALUDOS)) return `¡Hola! Soy ${NOMBRE_ASISTENTE}. ¿Qué querés saber del reglamento, los trámites o las materias?`;
  if (todas(GRACIAS) || (p[0] === 'muchas' && conjunto.has('gracias'))) return '¡De nada! Si te queda otra duda, preguntame nomás.';
  if (todas(DESPEDIDAS)) return '¡Hasta luego! Acá voy a estar cuando me necesites.';
  const frase = p.join(' ');
  if (/^(quien|que) (sos|eres)$/.test(frase) || /^(como te llamas|cual es tu nombre|quien sos vos)$/.test(frase)) {
    return `Soy ${NOMBRE_ASISTENTE}, el asistente del Portal FCQ. Busco en los reglamentos y guías que cargó el CEQ y te muestro la fuente. No reemplazo a Secretaría Académica: ante la duda, confirmalo ahí.`;
  }
  if (/^(ayuda|ayudame|help|que (podes|puedes|sabes|haces) (hacer|responder)?|que sabes hacer|en que (me )?(podes|puedes) ayudar|como funciona|para que servis|que haces)$/.test(frase)) return AYUDA;
  return null;
}

/** Palabras que, al empezar, delatan una repregunta ("¿y si…?", "¿eso también…?"). */
const COMIENZOS_REPREGUNTA = new Set(['y', 'e', 'entonces', 'eso', 'esto', 'ese', 'esa', 'esos', 'esas', 'ahi', 'tambien', 'pero', 'si']);
const MAX_PALABRAS_REPREGUNTA = 6;

/**
 * Una repregunta corta ("¿y si falto a dos?") no se entiende sola: se le antepone la
 * pregunta anterior para buscar con el mismo tema. Preguntas largas o completas van solas.
 */
export function preguntaConContexto(anterior: string | null, nueva: string): string {
  const actual = limpiarPregunta(nueva);
  const previa = anterior ? limpiarPregunta(anterior) : '';
  if (!previa) return actual;
  const p = palabras(actual);
  const corta = p.length <= MAX_PALABRAS_REPREGUNTA;
  const empiezaComoRepregunta = p.length > 0 && COMIENZOS_REPREGUNTA.has(p[0]);
  const pocoContenido = p.length <= 3;
  if (!(pocoContenido || (corta && empiezaComoRepregunta))) return actual;
  // Lo nuevo manda: del contexto se recorta lo que sobre.
  const resto = MAX_PREGUNTA - actual.length - 1;
  if (resto < 20) return actual;
  const contexto = previa.length > resto ? previa.slice(0, resto).replace(/\s+\S*$/, '') : previa;
  return contexto ? `${contexto} ${actual}` : actual;
}

/** Pantallas donde NO se muestra el botón flotante (acceso, ajustes de seguridad, el propio chat, el panel). */
const SIN_BOTON = ['/asistente', '/login', '/onboarding', '/pin', '/auth', '/admin', '/privacidad', '/terminos', '/verificar', '/carnet-validar', '/invitacion-admin'];

export function mostrarBotonPasteur(ruta: string | null | undefined): boolean {
  if (!ruta) return false;
  return !SIN_BOTON.some((r) => ruta === r || ruta.startsWith(`${r}/`));
}

/** Rutas de las pestañas inferiores: ahí el botón sube para no taparse con la cápsula. */
export function esPestana(ruta: string): boolean {
  return ['/', '/index', '/carrera', '/firma', '/agenda', '/ceq'].includes(ruta);
}
