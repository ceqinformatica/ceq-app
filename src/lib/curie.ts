/**
 * Curie, el asistente del Portal FCQ: lo que se resuelve sin consultar a la base
 * (saludos, ayuda), cómo se entienden las repreguntas y dónde se muestra el botón flotante.
 * Puro (sin React ni Supabase) para poder probarlo.
 */
import { MAX_PREGUNTA, limpiarPregunta } from './asistente.ts';

export const NOMBRE_ASISTENTE = 'Curie';

export const BIENVENIDA =
  `Hola, soy ${NOMBRE_ASISTENTE}. Te ayudo con el reglamento, los trámites, las materias que se pueden homologar, las correlativas y los contactos del CEQ. También te digo qué clases tenés hoy, cuándo es tu próximo examen y te llevo a una pantalla. Escribime tu duda como se la preguntarías a un compañero.`;

export const AYUDA =
  'Puedo buscar en los textos que cargó el CEQ y mostrarte de dónde sale cada dato. Probá, por ejemplo:\n' +
  '• ¿Cuántas veces puedo faltar a un parcial?\n' +
  '• ¿Qué necesito para rendir el final?\n' +
  '• ¿Puedo homologar Física I?\n' +
  '• ¿Con quién hablo en Secretaría de Informática?\n' +
  '• ¿Qué clases tengo hoy? / ¿Cuándo es mi próximo examen?\n' +
  '• Llevame a trámites (o al calendario, la agenda, el carnet…)\n' +
  'Después podés repreguntar ("¿y si falto a dos?") y entiendo que seguimos con el mismo tema.';

/** Textos que pueden venir del servidor o del panel y todavía nombrar al asistente con su nombre anterior. */
export const aCurie = (t: string): string =>
  // Solo cuando Pasteur es el nombre del asistente ("soy Pasteur", "asistente Pasteur", "Pasteur te ayuda"):
  // "Louis Pasteur", "Instituto Pasteur" o "pipeta Pasteur" son otra cosa y no se tocan.
  t.replace(/\b(soy|me llamo|llamo|asistente|asistenta|bot|hola,? soy|con) Pasteur\b/gi, (_, previa: string) => `${previa} ${NOMBRE_ASISTENTE}`)
    .replace(/(^|[.!?¡¿]\s*)Pasteur(?=[,:]| te | puede| est[aá]| busca| responde)/g, (_, ini: string) => `${ini}${NOMBRE_ASISTENTE}`);

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palabras = (t: string) => sinAcentos(t).replace(/[^a-zñ0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

const SALUDOS = new Set(['hola', 'holaa', 'holaaa', 'buenas', 'buen', 'buenos', 'hey', 'ey', 'che', 'saludos', 'dias', 'tardes', 'noches', 'dia', 'que', 'tal', 'como', 'estas', 'andas', 'va']);
const NUCLEO_SALUDO = new Set(['hola', 'holaa', 'holaaa', 'buenas', 'buen', 'buenos', 'hey', 'ey', 'saludos']);
const GRACIAS = new Set(['gracias', 'graciass', 'genial', 'perfecto', 'listo', 'ok', 'oka', 'dale', 'buenisimo', 'excelente', 'joya', 'barbaro', 'muchas', 'mil', 'te', 'lo', 'agradezco']);
const NUCLEO_GRACIAS = new Set(['gracias', 'graciass', 'genial', 'perfecto', 'listo', 'ok', 'oka', 'dale', 'buenisimo', 'excelente', 'joya', 'barbaro', 'agradezco']);
const DESPEDIDAS = new Set(['chau', 'chao', 'adios', 'hasta', 'luego', 'nos', 'vemos', 'bye', 'gracias']);
const NUCLEO_DESPEDIDA = new Set(['chau', 'chao', 'adios', 'bye', 'luego', 'vemos']);

/** Elige una al azar, para que el mismo saludo no reciba siempre el mismo texto (`al` se inyecta en las pruebas). */
export const una = <T,>(lista: readonly T[], al: () => number = Math.random): T => lista[Math.min(lista.length - 1, Math.floor(al() * lista.length))];
export const VARIANTES_DESPEDIDA = [
  '¡Hasta luego! Acá voy a estar cuando me necesites.',
  '¡Hasta luego! Cualquier duda, me escribís.',
  '¡Hasta luego! Suerte con la cursada.',
] as const;
export const VARIANTES_GRACIAS = [
  '¡De nada! Si te queda otra duda, preguntame nomás.',
  '¡De nada! Acá estoy para lo que necesites.',
  '¡De nada! Si surge otra cosa, escribime.',
] as const;
const variantesSaludo = () => [
  `¡Hola! Soy ${NOMBRE_ASISTENTE}. ¿Qué querés saber del reglamento, los trámites o las materias?`,
  `¡Hola! Soy ${NOMBRE_ASISTENTE}. Contame, ¿qué duda tenés?`,
  `¡Buenas! Soy ${NOMBRE_ASISTENTE}. ¿En qué te puedo dar una mano con la facultad?`,
] as const;

/**
 * Respuesta inmediata a lo básico (saludar, agradecer, "qué podés hacer"), sin gastar
 * una consulta del día. Devuelve null si hay que buscar en los textos.
 */
export function respuestaBasica(texto: string): string | null {
  const p = palabras(texto).filter((w) => w !== NOMBRE_MINUSCULA && w !== 'pasteur');
  if (p.length === 0 || p.length > 6) return null;
  const todas = (c: Set<string>) => p.every((w) => c.has(w));
  const algunaDe = (c: Set<string>) => p.some((w) => c.has(w));
  if (todas(DESPEDIDAS) && algunaDe(NUCLEO_DESPEDIDA)) return una(VARIANTES_DESPEDIDA);
  if (todas(GRACIAS) && algunaDe(NUCLEO_GRACIAS)) return una(VARIANTES_GRACIAS);
  if (todas(SALUDOS) && algunaDe(NUCLEO_SALUDO)) return una(variantesSaludo());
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
const SIN_BOTON = ['/asistente', '/login', '/onboarding', '/pin', '/auth', '/admin', '/privacidad', '/terminos', '/verificar', '/carnet-validar', '/invitacion-admin', '/extracto', '/carrera', '/firma', '/materia', '/perfil', '/tramite'];

export function mostrarBotonCurie(ruta: string | null | undefined): boolean {
  if (!ruta) return false;
  return !SIN_BOTON.some((r) => ruta === r || ruta.startsWith(`${r}/`));
}

/** Rutas de las pestañas inferiores: ahí el botón sube para no taparse con la cápsula. */
export function esPestana(ruta: string): boolean {
  return ['/', '/index', '/carrera', '/firma', '/agenda', '/ceq'].includes(ruta);
}

/** En Agenda hay otro botón flotante ("+ Clase") en la misma esquina: Curie va encima. */
export const ALTO_BOTON_AGENDA = 52 + 12;

/** Alto del botón flotante más su separación: el final de las pantallas deja este lugar. */
export const ALTO_BOTON_CURIE = 54 + 12;

/* ------------------------------------------------------------------ */
/* Cosas básicas: llevar a una pantalla y consultar "mi" agenda        */
/* ------------------------------------------------------------------ */

export type Destino = { ruta: string; nombre: string; funcion?: 'finales_fechas' | 'homologaciones' | 'calendario' | 'tramites' };

/** Texto sin acentos ni signos, y sin el nombre ni las cortesías del principio ("hola curie, por favor…"). */
function normalizarOrden(texto: string): string {
  let t = sinAcentos(texto).replace(/[^a-zñ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const cortesias = new RegExp(`^(${['hola', NOMBRE_MINUSCULA, 'pasteur', 'por favor', 'porfa', 'porfis', 'oye', 'che', 'decime', 'dime', 'y'].join('|')}) `);
  for (let i = 0; i < 4 && cortesias.test(t); i++) t = t.replace(cortesias, '');
  return t.replace(new RegExp(` (por favor|porfa|${NOMBRE_MINUSCULA}|pasteur)$`), '');
}

/** Pantalla → cómo se la nombra (la frase entera, sin nada más). */
const DESTINOS: { nombres: RegExp; destino: Destino }[] = [
  { nombres: /^(cambio de plan|cambiarme de plan|si me cambio de plan)$/, destino: { ruta: '/cambio-plan', nombre: 'Si me cambio de plan' } },
  { nombres: /^(materias )?(homologables|homologaciones|equivalencias|convalidaciones)$/, destino: { ruta: '/homologaciones', nombre: 'Materias homologables', funcion: 'homologaciones' } },
  { nombres: /^(guia de )?tramites$/, destino: { ruta: '/tramites', nombre: 'Trámites', funcion: 'tramites' } },
  { nombres: /^calendario( academico)?$/, destino: { ruta: '/calendario', nombre: 'Calendario académico', funcion: 'calendario' } },
  { nombres: /^(fechas de )?finales$/, destino: { ruta: '/finales-fechas', nombre: 'Fechas de finales', funcion: 'finales_fechas' } },
  { nombres: /^(agenda|horario)$/, destino: { ruta: '/agenda', nombre: 'Agenda' } },
  { nombres: /^carnet$/, destino: { ruta: '/carnet', nombre: 'Carnet' } },
  { nombres: /^(estadisticas|promedio)$/, destino: { ruta: '/estadisticas', nombre: 'Promedio y estadísticas' } },
  { nombres: /^calculadora( de firma)?$/, destino: { ruta: '/calculadora-firma', nombre: 'Calculadora de firma' } },
  { nombres: /^avisos$/, destino: { ruta: '/avisos', nombre: 'Avisos' } },
  { nombres: /^perfil$/, destino: { ruta: '/perfil', nombre: 'Perfil' } },
  { nombres: /^(carrera|malla|materias)$/, destino: { ruta: '/carrera', nombre: 'Mi carrera' } },
  { nombres: /^firma$/, destino: { ruta: '/firma', nombre: 'Firma' } },
  { nombres: /^(inicio|home)$/, destino: { ruta: '/', nombre: 'Inicio' } },
  { nombres: /^contactos (del )?ceq$/, destino: { ruta: '/contactos?grupo=ceq', nombre: 'Contactos del CEQ' } },
  { nombres: /^(contactos|representantes( estudiantiles)?)$/, destino: { ruta: '/contactos', nombre: 'Contactos' } },
  // "más" solo no alcanza: "mostrame más" es pedir que siga, no abrir la pestaña.
  { nombres: /^(ceq|(pestana|pantalla|seccion) (de )?mas|buzon( de sugerencias)?|sugerencias)$/, destino: { ruta: '/ceq', nombre: 'Más: CEQ, trámites y buzón' } },
];

const VERBO_IR = /^(?:(?:podes|puedes|me) )*(?:llevame|llevarme|llevas|llevar|lleves|abri|abrime|abrir|anda|ir|ve|mostrame|quiero ir|quiero ver|quiero abrir|necesito ir)(?: que me lleves)?(?: (?:a|al|el|la|los|las|mi|mis|lo de))* /;

/**
 * "Llevame a trámites" → la pantalla. Solo si la frase es el verbo y el nombre de la pantalla, nada más:
 * "quiero ver si puedo homologar Física I" es una pregunta y va a buscar. `activa` dice qué funciones sigue ofreciendo el CEQ.
 */
export function destinoDe(texto: string, activa: (f: NonNullable<Destino['funcion']>) => boolean = () => true): Destino | null {
  const t = normalizarOrden(texto);
  const m = VERBO_IR.exec(`${t} `);
  if (!m) return null;
  const resto = t.slice(m[0].length - 1).trim();
  for (const d of DESTINOS) {
    if (!d.nombres.test(resto)) continue;
    if (d.destino.funcion && !activa(d.destino.funcion)) return null;
    return d.destino;
  }
  return null;
}

export type ConsultaPersonal = 'clases_hoy' | 'proximo_examen' | 'materias_cursando';

const CLASES_HOY = [
  /^(que |cuales |cuantas )?clases? (tengo|hay|me tocan?) hoy$/,
  /^(que |cuales |cuantas )?materias (tengo|hay|me tocan?) hoy$/,
  /^tengo clases? hoy$/,
  /^(mis )?clases( de)? hoy$/,
  /^que tengo hoy$/,
  /^a que hora (tengo|es) (la )?clase hoy$/,
];
const PROXIMO_EXAMEN = [
  /^(cuando|que dia|que fecha|cual) (es|tengo|me toca|rindo|viene)( mi| el| un)?( proximo| siguiente)? (examen|parcial|final)$/,
  /^cuando rindo( mi| el| un)?( proximo| siguiente)? (examen|parcial|final)$/,
  /^(mi |el )?(proximo|siguiente) (examen|parcial|final)$/,
  /^(que |cuales )?examenes tengo$/,
];

const MATERIAS_CURSANDO = [
  /^(que |cuales )?materias (llevo|curso|estoy cursando|estoy llevando|tengo cursando)( ahora| este semestre| actualmente)?$/,
  /^(mis materias|mis materias actuales|cuales son mis materias|materias que (llevo|curso|estoy cursando))$/,
  /^(que|cuales|cuantas) materias (tengo|llevo|curso)( cursando)?( este (semestre|ano|periodo))?$/,
  /^cuantas materias (llevo|curso|estoy cursando)( ahora| este (semestre|ano))?$/,
  /^que (estoy cursando|curso|llevo)( ahora| este semestre)?$/,
];

/** Preguntas sobre la agenda propia, que se contestan con los datos del celular y no con los reglamentos (frase entera: nada de "si falto al próximo parcial…"). */
export function consultaPersonal(texto: string): ConsultaPersonal | null {
  const t = normalizarOrden(texto);
  if (CLASES_HOY.some((r) => r.test(t))) return 'clases_hoy';
  if (PROXIMO_EXAMEN.some((r) => r.test(t))) return 'proximo_examen';
  if (MATERIAS_CURSANDO.some((r) => r.test(t))) return 'materias_cursando';
  return null;
}
