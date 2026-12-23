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

const SALUDOS = new Set(['hola', 'holaa', 'holaaa', 'buenas', 'buen', 'buenos', 'hey', 'ey', 'che', 'saludos', 'dias', 'tardes', 'noches', 'dia', 'que', 'tal', 'como', 'estas', 'andas', 'va']);
const NUCLEO_SALUDO = new Set(['hola', 'holaa', 'holaaa', 'buenas', 'buen', 'buenos', 'hey', 'ey', 'saludos']);
const GRACIAS = new Set(['gracias', 'graciass', 'genial', 'perfecto', 'listo', 'ok', 'oka', 'dale', 'buenisimo', 'excelente', 'joya', 'barbaro', 'muchas', 'mil', 'te', 'lo', 'agradezco']);
const NUCLEO_GRACIAS = new Set(['gracias', 'graciass', 'genial', 'perfecto', 'listo', 'ok', 'oka', 'dale', 'buenisimo', 'excelente', 'joya', 'barbaro', 'agradezco']);
const DESPEDIDAS = new Set(['chau', 'chao', 'adios', 'hasta', 'luego', 'nos', 'vemos', 'bye', 'gracias']);
const NUCLEO_DESPEDIDA = new Set(['chau', 'chao', 'adios', 'bye', 'luego', 'vemos']);

/**
 * Respuesta inmediata a lo básico (saludar, agradecer, "qué podés hacer"), sin gastar
 * una consulta del día. Devuelve null si hay que buscar en los textos.
 */
export function respuestaBasica(texto: string): string | null {
  const p = palabras(texto).filter((w) => w !== NOMBRE_MINUSCULA);
  if (p.length === 0 || p.length > 6) return null;
  const todas = (c: Set<string>) => p.every((w) => c.has(w));
  const algunaDe = (c: Set<string>) => p.some((w) => c.has(w));
  if (todas(DESPEDIDAS) && algunaDe(NUCLEO_DESPEDIDA)) return '¡Hasta luego! Acá voy a estar cuando me necesites.';
  if (todas(GRACIAS) && algunaDe(NUCLEO_GRACIAS)) return '¡De nada! Si te queda otra duda, preguntame nomás.';
  if (todas(SALUDOS) && algunaDe(NUCLEO_SALUDO)) return `¡Hola! Soy ${NOMBRE_ASISTENTE}. ¿Qué querés saber del reglamento, los trámites o las materias?`;
  const frase = p.join(' ');
  if (/^(hola )?(que tal|como estas|como andas|como va|como te va)$/.test(frase)) return `¡Todo bien! Soy ${NOMBRE_ASISTENTE}. ¿En qué te ayudo?`;
  if (/^(hola |buenas )?(quien|que) (sos|eres)( vos)?$/.test(frase) || /^(como te llamas|cual es tu nombre)$/.test(frase)) {
    return `Soy ${NOMBRE_ASISTENTE}, el asistente del Portal FCQ. Busco en los reglamentos y guías que cargó el CEQ y te muestro la fuente. No reemplazo a Secretaría Académica: ante la duda, confirmalo ahí.`;
  }
  if (/^(hola )?(ayuda|ayudame|help|que (podes|puedes|sabes|haces)( hacer| responder)?|que sabes hacer|en que (me )?(podes|puedes) ayudar|como funciona( esto)?|para que servis|como te uso|como se usa( esto)?)$/.test(frase)) return AYUDA;
  return null;
}

const NOMBRE_MINUSCULA = sinAcentos(NOMBRE_ASISTENTE);

/** Conectores que delatan una repregunta ("¿y si…?", "¿eso también…?"). "si" abre muchas preguntas completas: se exige más corta. */
const CONECTORES = new Set(['y', 'e', 'entonces', 'eso', 'esto', 'ese', 'esa', 'esos', 'esas', 'ahi', 'tambien', 'pero']);
const FRAGMENTOS = new Set(['a', 'en', 'con', 'sin', 'para', 'por', 'de', 'del']);
const INTERROGATIVOS = new Set(['que', 'como', 'cuando', 'donde', 'cual', 'cuales', 'cuanto', 'cuantos', 'cuanta', 'cuantas', 'quien', 'quienes']);
const MAX_PALABRAS_CONECTOR = 10;
const MAX_PALABRAS_SI = 6;
const MAX_PALABRAS_FRAGMENTO = 4;

/**
 * Una repregunta corta ("¿y si falto a dos?") no se entiende sola: se le antepone la
 * pregunta de fondo anterior para buscar con el mismo tema. Preguntas completas van solas.
 */
export function preguntaConContexto(anterior: string | null, nueva: string): string {
  const actual = limpiarPregunta(nueva);
  const previa = anterior ? limpiarPregunta(anterior) : '';
  if (!previa) return actual;
  const p = palabras(actual);
  if (p.length === 0) return actual;
  const primera = p[0];
  const esRepregunta =
    (CONECTORES.has(primera) && p.length <= MAX_PALABRAS_CONECTOR) ||
    (primera === 'si' && p.length <= MAX_PALABRAS_SI) ||
    (FRAGMENTOS.has(primera) && p.length <= MAX_PALABRAS_FRAGMENTO && !p.some((w) => INTERROGATIVOS.has(w)));
  if (!esRepregunta) return actual;
  // Lo nuevo manda: del contexto se recorta lo que sobre.
  const resto = MAX_PREGUNTA - actual.length - 1;
  if (resto < 20) return actual;
  const contexto = previa.length > resto ? previa.slice(0, resto).replace(/\s+\S*$/, '') : previa;
  return contexto ? `${contexto} ${actual}` : actual;
}

/** Pantallas donde NO se muestra el botón flotante (acceso, seguridad, el propio chat, el panel y donde tapa controles). */
const SIN_BOTON = ['/asistente', '/login', '/onboarding', '/pin', '/auth', '/admin', '/privacidad', '/terminos', '/verificar', '/carnet-validar', '/invitacion-admin', '/extracto', '/carrera'];

export function mostrarBotonPasteur(ruta: string | null | undefined): boolean {
  if (!ruta) return false;
  return !SIN_BOTON.some((r) => ruta === r || ruta.startsWith(`${r}/`));
}

/** Rutas de las pestañas inferiores: ahí el botón sube para no taparse con la cápsula. */
export function esPestana(ruta: string): boolean {
  return ['/', '/index', '/carrera', '/firma', '/agenda', '/ceq'].includes(ruta);
}

/** En Agenda hay otro botón flotante ("+ Clase") en la misma esquina: Pasteur va encima. */
export const ALTO_BOTON_AGENDA = 52 + 12;

/* ------------------------------------------------------------------ */
/* Cosas básicas: llevar a una pantalla y consultar "mi" agenda        */
/* ------------------------------------------------------------------ */

export type Destino = { ruta: string; nombre: string };

const DESTINOS: { re: RegExp; destino: Destino }[] = [
  { re: /\b(cambio|cambiar|cambiarme|pasarme) (de )?plan\b/, destino: { ruta: '/cambio-plan', nombre: 'Si me cambio de plan' } },
  { re: /\bhomologa\w*|\bconvalida\w*|\bequivalen\w*/, destino: { ruta: '/homologaciones', nombre: 'Materias homologables' } },
  { re: /\btramites?\b/, destino: { ruta: '/tramites', nombre: 'Trámites' } },
  { re: /\bcalendario\b/, destino: { ruta: '/calendario', nombre: 'Calendario académico' } },
  { re: /\bfechas? de (los )?finales\b|\bfinales\b/, destino: { ruta: '/finales-fechas', nombre: 'Fechas de finales' } },
  { re: /\bagenda\b|\bhorario\b/, destino: { ruta: '/agenda', nombre: 'Agenda' } },
  { re: /\bcarnet\b/, destino: { ruta: '/carnet', nombre: 'Carnet' } },
  { re: /\bestadisticas?\b|\bpromedio\b/, destino: { ruta: '/estadisticas', nombre: 'Promedio y estadísticas' } },
  { re: /\bcalculadora\b/, destino: { ruta: '/calculadora-firma', nombre: 'Calculadora de firma' } },
  { re: /\bavisos?\b/, destino: { ruta: '/avisos', nombre: 'Avisos' } },
  { re: /\bperfil\b/, destino: { ruta: '/perfil', nombre: 'Perfil' } },
  { re: /\b(mi )?carrera\b|\bmalla\b|\bmaterias\b/, destino: { ruta: '/carrera', nombre: 'Mi carrera' } },
  { re: /\bcontactos?\b|\brepresentantes?\b|\bbuzon\b/, destino: { ruta: '/ceq', nombre: 'CEQ: contactos y buzón' } },
];

const VERBO_IR = /^(hola )?(llevame|llevarme|abri|abrime|abrir|anda|ir|ve|mostrame|quiero ir|quiero ver|quiero abrir|necesito ir)\b/;

/** "Llevame a trámites" → la pantalla. Solo si la frase empieza con un verbo de ir/abrir y es corta. */
export function destinoDe(texto: string): Destino | null {
  const t = sinAcentos(texto).replace(/[^a-zñ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!VERBO_IR.test(t) || t.split(' ').length > 8) return null;
  for (const d of DESTINOS) if (d.re.test(t)) return d.destino;
  return null;
}

export type ConsultaPersonal = 'clases_hoy' | 'proximo_examen';

/** Preguntas sobre la agenda propia, que se contestan con los datos del celular y no con los reglamentos. */
export function consultaPersonal(texto: string): ConsultaPersonal | null {
  const t = sinAcentos(texto).replace(/[^a-zñ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.split(' ').length > 12 || /\b(examen|parcial|final|finales) de\b/.test(t)) return null;
  if (/\b(que|cuales|cuantas)? ?(clases|materias) (tengo|hay|me tocan?|tengo que ir|cursos?) (hoy|el dia de hoy)\b/.test(t) || /\b(mis )?clases de hoy\b/.test(t) || /\bque tengo hoy\b/.test(t)) return 'clases_hoy';
  if (/\b(cuando|que dia|que fecha) (es|tengo|me toca|rindo|viene) (mi |el |un )?(proximo |siguiente )?(examen|parcial|final)\b/.test(t) || /\b(mi )?(proximo|siguiente) (examen|parcial|final)\b/.test(t)) return 'proximo_examen';
  return null;
}
