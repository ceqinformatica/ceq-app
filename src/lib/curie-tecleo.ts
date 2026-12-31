/**
 * Lo que se le arregla a una pregunta de reglamento antes de buscarla en los textos del CEQ. La búsqueda del servidor
 * compara palabras exactas: con "fañto a in ginal" no encontraba nada, y con "falto" no llegaba al artículo que dice
 * "inasistencia". Puro y en el celular.
 *  - `corregirPregunta`: errores de tecleo. Una palabra que existe no se toca.
 *  - `paraBuscar`: suma las palabras con que lo dice el reglamento. Solo viaja a la búsqueda: nunca se muestra.
 */
import { MAX_PREGUNTA } from './asistente.ts';
import { errores, esPalabraReal, IDEAS, perdon, sinTildes } from './curie-entender.ts';
import { PALABRAS_DEL_TECLEO } from './curie-palabras.ts';

/** Palabras de los reglamentos y de los trámites, como se muestran. Las que ya están en el LEXICO de curie-entender no hacen falta. */
const REGLAMENTO = `
académico actividad actividades administrativo admisión agregado agregar anular anulado anteproyecto antecedentes antes apuntes arancel aranceles artículo ausencias autorización auxiliar ayudante
baja biblioteca calculadora calendario cancelar capítulo cátedras categoría cédula celular certificados clases comprobante conducta consejero consejo constancias convocatoria convocatorias coordinación coordinador copia copiar
corrección correo correos correlatividad cuotas créditos curricular curso cursos decanato decano demora derecho desaprobar desaprobé desmatricularse desmatricularte desmatriculación después dirección disciplinario duración
egresado egresados electrónico empezar enfermedad enfermo enferma entrega entregan entregar escala especial especiales estudiante examinador exoneración exoneraciones extemporánea extensión
facultades faltaste falté fechas filial formulario formularios fraude gratuidad habilitación habilitar horarios idioma inasistencias inscribirse inscribo inscripto inscripta institucional
justificada justificativo justificación laboratorios legajo límite llegada lluvia llueve machete matriculado matricularse mesa método mínima módulo movilidad
nombramiento obligación obligaciones pasantías perder perdió permiso perceptoría plagio práctica prácticas presentar presentarse presento presenté préstamo profesores programa programas promoción prórroga proyecto publican
readmisión recargo rechazar rechazan reclamar reclamos rector rectorado recuperar recuperatorios recusar recusación reemplazar reglamentos regular regularización renuncia renunciar reprobar reprobado requisitos resolución resoluciones resultado resultados retirar revisar revisión
sanción sanciones sancionan secretaría sede semestral simultánea simultáneas solicitud solicitudes suspender suspendida suspensión tardía tarde temprano tesis tolerancia trabajo tránsito traslado trasladar trasladarme tribunal turno
abandonar abandono analítico arrepentirme carnet copio cuenta dejar desistir escrito libros notebook oral papeles presenta presentan recursar retiro teléfono título trampa
universidades vacación valer vigencia vigente visto
`.trim().split(/\s+/);

/** Cómo se muestra una palabra corregida del LEXICO, que ahí está sin tildes. */
const CON_TILDE = 'qué cuándo cuánto cuántos cuántas cómo también semestre práctica inscripción matriculación homologación convalidación reglamento exámenes título trámite trámites mínimo máximo artículo resolución disposición requisito próximo próxima cátedra después según'.split(' ');

const VOCABULARIO = new Map<string, string>();
for (const p of IDEAS.keys()) if (p.length >= 4) VOCABULARIO.set(p, p);
for (const p of [...CON_TILDE, ...REGLAMENTO]) VOCABULARIO.set(sinTildes(p), p);
// Escrituras que el LEXICO entiende tal cual, pero que la búsqueda no: se muestran bien escritas.
for (const [mal, bien] of Object.entries({ komo: 'como', kuando: 'cuando', kuanto: 'cuanto', kiero: 'quiero', keda: 'queda', kedan: 'quedan', kursar: 'cursar' })) if (VOCABULARIO.has(mal)) VOCABULARIO.set(mal, bien);
// En una pregunta de reglamento "que", "como" y "cuando" van sin tilde si la persona las escribió así.
for (const p of ['que', 'cuando', 'cuanto', 'cuantos', 'cuantas', 'como']) if (p.length >= 4) VOCABULARIO.set(p, p);

/** Palabras del vocabulario, para el generador de curie-palabras.ts (lo que existe y se les parece no se corrige). */
export const PALABRAS_DE_REGLAMENTO: readonly string[] = [...VOCABULARIO.keys()];

/** Palabras de dos y tres letras, una por una: el dedo corrido ("in final") y lo que se escribe así en un chat ("ke pasa", "pa rendir"). Ninguna es una palabra: "gay", "mía", "lis" o "ña" no van. */
const CORTAS: Record<string, string> = Object.fromEntries(Object.entries({
  que: 'ke qe wue qye qur quw qie aue qeu uqe', para: 'pa', hay: 'ai hsy',
  un: 'in um ub yn', la: 'ls lq', el: 'ek eñ rl', de: 'dw', en: 'eb wn rn', al: 'ak añ sl', me: 'mw nw', no: 'np',
  una: 'ina uma yna unq', los: 'kos ños', las: 'laa lsa kas ñas', del: 'dek deñ dwl frl', por: 'oor pir pot', con: 'coj vin xon', mis: 'nis',
}).flatMap(([bien, males]) => males.split(' ').map((m) => [m, bien])));

/** "In" se corrige a "un", salvo en lo que se escribe así: "in vitro", "in-situ", "in-house", "check in". */
const LATIN = /^(?:-|["'“”«»\s]+(?:vitro|situ|vivo|silico|utero|útero|absentia|natura|company|memoriam|extenso|extremis|fraganti|house)(?!\p{L}))/iu;
const CHECK_IN = /(?:^|[^\p{L}])(?:check|log|sign|plug|made|all)[\s-]+$/iu;
/** "Ai" es "hay", salvo que hable de la inteligencia artificial: "uso ai para el tp". */
const LA_AI = /(?:^|[^\p{L}])(?:uso|us[aeé]|usar|usando|usan|utilizo|utilizar|con|la|una|el|un|de|por|sin|mi|en|es|open)\s+$/iu;
/** Familias muy usadas con ñ, en todas sus formas; las demás palabras con ñ están en PALABRAS_DEL_TECLEO. */
const CON_ENIE = /^(?:años?|mañana|español|enseñ|niñ|señ|compañ|diseñ|tamañ|pequeñ|acompañ|sueñ|dañ|engañ|desempeñ|contraseñ|reseñ|bañ|campañ|cumpleaños|extrañ|cariñ)/;
/** Existe: no es un error de tecleo. */
const existe = (p: string) => esPalabraReal(p) || PALABRAS_DEL_TECLEO.has(p);

/** Cuánto le erró, contando que una "ñ" casi siempre quiso ser "l" o "n". */
function distancia(conEnie: string, limpia: string, destino: string, tope: number): number {
  const d = errores(limpia, destino, tope);
  return conEnie === limpia ? d : Math.min(d + 0.6, errores(conEnie.replace(/ñ/g, 'l'), destino, tope) + 0.6);
}

/** La palabra que quiso escribir, o null si no hay que tocarla. `cruda` viene en minúsculas. */
function arreglarPalabra(cruda: string): string | null {
  const conEnie = cruda.replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ');
  const limpia = sinTildes(cruda);
  if (limpia.length <= 3) {
    return CORTAS[conEnie] ?? null;
  }
  // Una "ñ" al lado de la "l" es un dedo corrido, salvo que la palabra exista ("uñas", "dueño").
  if (existe(conEnie)) return null;
  const enieRara = conEnie.includes('ñ') && !CON_ENIE.test(conEnie);
  if (!enieRara && VOCABULARIO.has(limpia)) return VOCABULARIO.get(limpia)!;
  if (!enieRara && existe(limpia)) return null;
  const tope = perdon(limpia.length) + (enieRara ? 0.6 : 0);
  let mejor = tope + 0.01, elegida: string | null = null, duda = false;
  for (const [p] of VOCABULARIO) {
    const d = distancia(enieRara ? conEnie : limpia, limpia, p, tope);
    if (d > mejor) continue;
    if (d < mejor - 0.001) { mejor = d; elegida = p; duda = false; continue; }
    // Dos igual de cerca: "falto" o "falta" da lo mismo para buscar; "falto" o "tanto", gana la que dice algo.
    const relleno = (x: string) => IDEAS.get(x)?.has('relleno') ?? false;
    if (elegida && relleno(elegida) !== relleno(p)) { if (relleno(elegida)) { elegida = p; duda = false; } } else if (elegida && elegida.slice(0, 4) !== p.slice(0, 4)) duda = true;
  }
  if (elegida && !duda) return VOCABULARIO.get(elegida)!;
  return null;
}

/** "Mañana" sin una vocal: el vocabulario no la tiene, y se iba a "malla". */
const MANIANA = /^(?:mañna|mañan|mñana|maañna|mañanna|mañaan)$/;

/** Lo ya mirado: la misma pregunta se corrige para buscar, para "Entendí" y para el mensaje final. */
const vistas = new Map<string, string | null>();
function arreglar(cruda: string): string | null {
  if (MANIANA.test(cruda)) return 'mañana';
  let r = vistas.get(cruda);
  if (r === undefined) {
    r = despegar(sinTildes(cruda)) ?? arreglarPalabra(cruda);
    if (vistas.size > 400) vistas.clear();
    vistas.set(cruda, r);
  }
  return r;
}

/** Dos palabras pegadas ("unfinal", "siFalto"). */
function despegar(limpia: string): string | null {
  if (limpia.length < 7 || VOCABULARIO.has(limpia) || existe(limpia)) return null;
  for (const a of ['un', 'una', 'el', 'la', 'los', 'las', 'del', 'al', 'mi', 'que', 'si', 'no', 'me', 'para', 'por']) {
    const b = limpia.slice(a.length);
    if (limpia.startsWith(a) && b.length >= 5 && VOCABULARIO.has(b)) return `${a} ${VOCABULARIO.get(b)}`;
  }
  return null;
}

/** La pregunta sin errores de tecleo, y si hubo que cambiar algo. Un nombre propio en el medio ("Benítez") no se toca. */
export function corregirPregunta(texto: string): { texto: string; cambio: boolean } {
  let primera = true, cambio = false;
  // Una palabra corta toda en mayúsculas es una sigla ("soy de PA"), salvo que haya escrito todo así.
  const todoMayusculas = !/\p{Ll}/u.test(texto);
  const corregida = texto.replace(/[\p{L}\p{M}\d]+/gu, (palabra, desde: number) => {
    const esPrimera = primera;
    primera = false;
    if (/\d/.test(palabra)) return palabra;
    const minuscula = palabra.toLowerCase().normalize('NFC');
    const mayuscula = palabra[0] !== minuscula[0];
    if (mayuscula && !esPrimera && palabra !== palabra.toUpperCase()) return palabra;
    if (!todoMayusculas && palabra.length > 1 && palabra.length <= 4 && palabra === palabra.toUpperCase()) return palabra;
    if (minuscula === 'in' && (LATIN.test(texto.slice(desde + palabra.length)) || CHECK_IN.test(texto.slice(0, desde)))) return palabra;
    if (minuscula === 'ai' && LA_AI.test(texto.slice(0, desde))) return palabra;
    const nueva = arreglar(minuscula);
    if (!nueva || sinTildes(nueva) === sinTildes(minuscula) && !minuscula.includes('ñ')) return palabra;
    cambio = true;
    if (todoMayusculas) return nueva.toUpperCase();
    return mayuscula && esPrimera ? nueva[0].toUpperCase() + nueva.slice(1) : nueva;
  });
  return cambio ? { texto: corregida, cambio } : { texto, cambio };
}

/** Un tema se reconoce si están todas sus señales y ninguna de las que lo cambian. */
type Tema = { si: RegExp[]; no?: RegExp; dice: string };
const FINAL = / (finales|final|examen|examenes|rendir|rindo|mesa) /, PARCIAL = / parcial(es)? /, RECU = / (recu|recuperatorios?|recuperacion) /, REGU = / (regu|regulariz\w+) /;
const FALTAR = / (falto|falte|faltar|falta a|faltaste|ausente|ausencias?|inasistencias?|(?:no|sin) (?:me |pude |puedo |voy a |llego a )?(?:voy|fui|ir|presento|presente|presentarme|asisti|asistir|(?:llego|llegar|llegue)(?! a pagar))|(?:mi|una|la) falta|falta una|no se presenta|perdi (?:un|una|el|la|mi)(?= (?:parcial|final|examen|laboratorio|practica|clase))|enfermo|enferma|enferme|certificado medico) /;
const CLASE = / (clases?|teoricas?|asistencia) /, PRACTICA = / (laboratorios?|practicas?|lab) /, FIRMA = / (firma|firmar|firmas|firmo|firme|habilitacion|habilitan) /;
/** Firmar un papel no es firmar una materia. */
const SIN_PAPELES = /^(?!.* (?:convenio|contrato|pasantias?|lista|planilla|acta|nota) )/;
const CON_PRONOMBRE = '(?:me|te|se|nos|l[eoa]s?)';
/**
 * Las formas de un verbo en -ar, con sus pronombres: "reclamo", "reclamarle", "homologación". Una raíz suelta (`apel\w+`) atrapa
 * palabras ajenas: "apellido", "Acosta", "bochinche". Con `mas` se suman terminaciones propias.
 */
const AR = `o|[ae](?:s|n|mos)?|aste|aron|ad[oa]s?|aba(?:s|n|mos)?|are(?:mos)?|ara[sn]?|aria(?:s|n|mos)?|(?:ar|ando)${CON_PRONOMBRE}?|(?:a|e|en)${CON_PRONOMBRE}|acion(?:es)?`;
const verbo = (raices: string, mas = '') => `(?:${raices})(?:${AR}${mas && `|${mas}`})`;
/** Solo las formas de quien pregunta por lo suyo: "anotarme", "anoté", "anotame". Con "me anotaron ausente" o "recuperaron la clase" lo hace otro. */
const propio = (raices: string) => `(?:${raices})(?:o|e|as|amos|are|aria|(?:ar|ando)${CON_PRONOMBRE}?|[ae]${CON_PRONOMBRE})`;
const senal = (...partes: string[]) => new RegExp(` (?:${partes.join('|')}) `);

/** Al aprobar no van los pasados: "mi novio aprobo fisica 1" cuenta algo, no pregunta por la escala. */
const APROBAR = 'aprueb[aeo][sn]?|aprob(?:ar(?:l[ao]s?|me|se)?|as?|an|acion)';
const APLAZO = senal(verbo('aplaz', 'os'), 'aplace[sn]?', 'boch(?:o|an|ar|aron|e|en|ado|ada|ados|adas|azos?|arme|arte)', 'bocha(?! de)', verbo('reprob|reprueb|desaprob|desaprueb'));
/** "Anoto mal la asistencia" es del profe. */
const ANOTAR = `${propio('anot')}(?! mal )(?! (?:\\w+ )*(?:ausente|asistencia|planilla|acta) )(?! (?:mis?|las?) notas? )|inscrib(?:o|i|is|as|imos|amos|ire|iria|(?:ir|iendo|i)${CON_PRONOMBRE}|ir)|inscripcion(?:es)?`;
const MATRICULAR = `(?!matriculas )${propio('matricul')}|matriculacion`, HOMOLOGAR = verbo('homolog');
/** Lo que sigue no es una regla: "violar normas", "violación al reglamento", "violo esta norma". "A Norma" es una persona. */
const NO_ES_REGLA = '(?! (?!a norma )(?:(?:el|las?|los|un|una|unos|unas|del?|al?|est[aeo]s?|es[aeo]s?|algun[ao]?s?|ningun[ao]?|otr[ao]s?|bari[ao]s|tod[ao]s|cualquier|mis?|sus?|contra) )*(?:reglament\\w*|normas?|normativas?|reglas?|articulos?|estatutos?|ley(?:es)?) )';
/**
 * Lo que le hicieron a la persona no es un trámite: no se le suma ningún tema ni se le dice que "está en los reglamentos".
 * Acá un error de tecleo no tiene perdón, así que van las raíces enteras y se comparan como suenan (`comoSuena`): "acosso",
 * "discriminasion", "avuso". Quedan afuera "Acosta", "acostumbro", "acosejan" (aconsejan) y "clases amenas".
 */
const DELICADO = senal('acos(?!t|ej)\\w*', 'abus\\w*', 'h?ostig\\w*', 'maltrat\\w*', 'mal(?:os)? trat\\w*(?! de \\w+r )', 'd[ei]s?crimi\\w*', 'amena?s\\w+', 'manos[ei]\\w*', 'biolen[st]\\w*',
  // "Violar normas" es una duda de reglamento; con una persona de por medio ("me viola", "la violaron") gana lo delicado, siempre.
  '(?:me|te|nos|les?|los?|las) biol(?:a|e[ns]?)', '(?:me|te|nos|l[aeo]s?) biol(?:o|an|aste|aron|aba[sn]?|ar(?:an?|ia[sn]?))', '(?!toc)\\w+ la biola', 'la biola un',
  'biola a (?:un|una|unas|unos|otr[ao]s?|mis?|sus?|alguien|alumn[ao]s?|companer[ao]s?)', 'biola (?:alumn|companer)[ao]s',
  `biol(?:o|e[ns]?|an|amos|aste|aba(?:s|n|mos)?|ar\\w*|and\\w*|ad\\w*|asion(?:es)?)${NO_ES_REGLA}`);
const comoSuena = (p: string) => p.replace(/z|c(?=[ei])/g, 's').replace(/v/g, 'b').replace(/([a-z])\1+/g, '$1');
/** "¿Cómo reclamo?" es por un examen, salvo que diga que reclama otra cosa: "por la limpieza", "la beca", "que la cantina…". */
const RECLAMAR = verbo('reclam|impugn|apel', 'os');
const ANTES_DEL_OBJETO = 'por|de|del|contra|sobre|al|a|el|la|los|las|lo|mis?|un|una|unos|unas|su|este|esta|ese|esa';
const DE_UN_EXAMEN = 'escrito|mail|email|correo|whatsapp|internet|favor|examen|examenes|parcial|parciales|final|finales|nota|notas|puntaje|puntajes|puntos|correccion|calificacion|resultados?|aplazos?|recu|recuperatorio|regu|prueba|error|eso|esto|algo|tiempo|secretaria|facultad|facu|decanato|consejo|ceq|direccion|mesa|tribunal|decision|distancia|que|quien|donde|\\d+';
const OTRO_RECLAMO = new RegExp(` ${RECLAMAR} (?:(?:urgente|formal|algo|formalmente) )?(?:que |(?:(?:${ANTES_DEL_OBJETO}) )+(?!(?:${ANTES_DEL_OBJETO}|${DE_UN_EXAMEN}) )\\w)`
  + '| (?:becas?|carnet|titulo|certificados?|constancia|cuotas?|arancel|aranceles|pagos?|pague|plata|cobr\\w+|libros?|buzon|wifi|cantina|comida|banos?|horarios?|limpieza|luz|aulas?|app|pagina|matricula|asistencia|profe|profesora?|docente|companer[oa]s?|nombre|apellido) ');

/**
 * Lo que dice la gente y cómo lo dice el texto que lo contesta. Se midió con preguntas de estudiantes contra la búsqueda real.
 * Van solo nombres de temas, sin cifras ni reglas: la IA también lee la pregunta y no tiene que tomarlos como un dato.
 * No usar acá "requisito", "habilitar", "aprobar", "semestre", "cursar" ni "secretaría": la búsqueda las toma como otra pregunta (el plan o los contactos).
 */
const TEMAS: Tema[] = [
  { si: [FALTAR, FINAL], no: /( parcial(es)? | recu| regu| clases? | laborat| practica)/, dice: 'inasistencia, no presentarse, derecho a ese examen final, justificativo' },
  { si: [/ (?:se me paso|me olvide|perdi|me perdi) (?:(?:de|del|la|el|un|mi|a|al|ir|fecha|dia) )*(?:final|examen|rendir|mesa) /], no: / parcial(es)? /, dice: 'inasistencia, no presentarse, derecho a ese examen final' },
  { si: [FALTAR, PARCIAL], dice: 'inasistencia a evaluación parcial teórica, regularizar, doble ausencia' },
  { si: [FALTAR, RECU], no: PRACTICA, dice: 'no presentarse al examen de recuperación, ausente en la planilla' },
  { si: [FALTAR, PRACTICA], dice: 'regularización de una sola práctica de laboratorio, trabajo práctico' },
  { si: [/ (faltas?|asistencia|asistir|faltar) /, CLASE], no: / (final|parcial|justific\w+|lista|planilla) /, dice: 'asistir como mínimo a las clases teóricas, derecho a evaluación final' },
  { si: [/ asistencia /], no: / (justific\w+|lista|planilla) /, dice: 'asistir como mínimo a las clases teóricas, derecho a evaluación final' },
  { si: [REGU], dice: 'examen de regularización, inscribirse, día hábil anterior' },
  { si: [RECU], no: PRACTICA, dice: 'examen de recuperación, promedio de evaluaciones parciales teóricas' },
  { si: [FIRMA, SIN_PAPELES, / (dura|duran|vence|vencen|vencio|vale|valen|sirve|sirven|vigente|vigencia|validez|cuando|tiempo) /], no: / (pierdo|perder|perdi) /, dice: 'méritos académicos adquiridos, vigencia' },
  { si: [FIRMA, SIN_PAPELES, / (verificar|verifico|verificacion|salio|figura|aparece|cargaron|cargada) /], dice: 'verificación de firma' },
  { si: [FIRMA, SIN_PAPELES, / (no|sin|pierdo|perder|perdi) /], no: / (vence|dura|vale|sirve) /, dice: 'promedio requerido, recursar la asignatura' },
  { si: [FIRMA, SIN_PAPELES, / (necesito|necesita|que|cuanto|promedio|con|como|porcentaje|obtener|tener|consigo) /], no: / (no|sin|pierdo|perder|perdi|dura|vence|vale|sirve|vencen|cuando|tiempo|verific\w+|salio|figura|aparece|cargaron|cargada) /, dice: 'derecho a las pruebas de evaluación final, promedio mínimo en evaluaciones parciales' },
  { si: [/ (quede|quedo|quedar|quedas) libre |(cuando|obligan|tengo que|hay que) (?:\w+ )?(?:recurs\w+|volver a cursar)/], dice: 'recursar, reprobado, misma asignatura, promedio requerido' },
  { si: [/ (pago|pagar|pagan|paga|pague) /, / (cuotas?|arancel|aranceles|matricula) /], dice: 'pago de aranceles por cuotas' },
  { si: [/ (cuotas?|arancel|aranceles|debo plata|deuda|deudas|adeudo) /, / (rendir|rindo|final|finales|examen) /], dice: 'obligaciones administrativas y financieras, tasas, derecho a evaluación final' },
  { si: [/ (quien|quienes) (?:me |nos )?(?:toma|toman|corrige|corrigen|evalua|evaluan|esta|estan) |tribunal/, / (final|finales|examen|examenes|mesa|tribunal) /], dice: 'tribunales examinadores integrados por profesores, presidente del tribunal' },
  { si: [/ (nota|pedido|caso|situacion|problema) /, / consejo | consejero/], dice: 'situaciones académicas especiales, consejero estudiantil, consejo directivo' },
  { si: [APLAZO, / (cuantos|cuantas|limite|maximo|tres|3|tercera|tercer|veces|varias|muchas|todos|recursar) /], dice: 'reprobado tres veces la misma asignatura' },
  { si: [/ (cuantas veces|cuantas oportunidades|cuantas chances|cuantos intentos) /, FINAL], no: PARCIAL, dice: 'reprobado, misma asignatura, convocatorias de exámenes finales' },
  { si: [/ (llamados?|convocatorias?|fechas|oportunidades|turnos|mesas) /, / (cuantos|cuantas|hay) /], no: PARCIAL, dice: 'convocatorias de exámenes finales, tribunales examinadores' },
  { si: [senal(APROBAR, 'considera[ns]? aprobad[oa]s?', 'escala|equivale|porcentaje|minimo|minima'), / (nota|cuanto|porcentaje|escala|[1-5]) /], no: / (firma|firmo|firmar|recu\w*|asistencia|clases) /, dice: 'rendimiento mínimo ponderado, escala de calificaciones finales' },
  { si: [/ que (nota|calificacion) (es|seria|corresponde|saco) | (nota|calificacion) (es|seria) /, / \d{2} /], dice: 'escala de calificaciones finales, rendimiento mínimo ponderado' },
  { si: [/ (?:recupero|recuperar|reponer|recuper\w+ (?:(?:un|el|mi|los|mis|ese|este|solo|primer|segundo|tercer|ultimo|\d) )*parcial(?:es)?) /, / parcial(?:es)? /], no: / (?:recu|recuperatorios?|recuperacion) | (?:recuper\w+|reponer) (?:(?:la|las|una|unas|mi|mis|de|dos|tres|\d+) )*(?:clases?|horas?) /, dice: 'examen de regularización, inasistencia a evaluación parcial teórica' },
  { si: [/ (calcula|calculo|calculan|saca|vale|valen|pesa|pesan|promedia|influyen?) /, / (nota|notas|calificacion) /], dice: 'calificación final, ponderación, promedio general y examen final' },
  { si: [senal(RECLAMAR)], no: OTRO_RECLAMO, dice: 'solicitudes de revisión de exámenes, días hábiles' },
  { si: [senal(RECLAMAR, 'revision|revisar|corregido|corrigieron|acuerdo|injusta|ver mi examen|ver el examen|recorregir'), / (examen|examenes|nota|notas|final|parcial|parciales|correccion) /], dice: 'solicitudes de revisión de exámenes, días hábiles' },
  { si: [senal('entreg(?:a|an|ar|aron|aran|arian|ando|uen)|tardan|tarda|demoran|demora|plazo|publican|salen|sale|dan'), / (notas|nota|resultados?) /, PARCIAL], no: / en blanco /, dice: 'plazo máximo de entrega de los resultados de exámenes parciales' },
  { si: [/ (cuando|tardan|tarda|demoran|demora|publican|salen|sale|entregan) /, / (notas|nota|resultados?) /, / (final|finales) /], dice: 'planillas de exámenes finales, plazo máximo, días hábiles' },
  { si: [/ (celular|telefono|calculadora|calculadoras|reloj|tablet|notebook|auriculares) /, / (examen|examenes|final|parcial|rendir|usar|llevar) /], dice: 'utilizar dispositivos electrónicos durante los exámenes, fraude' },
  // "Copiar" y "copia" a secas pueden ser de un papel: cuentan si nombra un examen o un trabajo, o si es copiarse.
  { si: [/ (copiarme|copiarse|copiarte|copiando|machete|machetes|trampa|trencito|chatgpt) | (?:me|te|se|si) copi\w+ |(?= .*(?:copio|copiar|copie|copia|copian|copiaron) ) .*(?:examen|examenes|parcial|parciales|final|prueba|companer[oa]s?|trabajo|tp|informe) /], no: / (documentos?|fotocopias?|programas?|certificados?|cedula|titulo|analitico|apuntes?|libros?|autentica\w*) | (?:una|la|las|unas|mi|sacar|pedir|pido|dan|tener) copias? (?!en )| copias? (?:de|del) /, dice: 'fraude y plagio, reglamento disciplinario, preservación de las pruebas' },
  { si: [/ copi\w+ (?:\w+ ){0,5}en (?:el |un |mi |los |pleno |medio del |plena )?(?:examen|examenes|parcial|parciales|final|finales|prueba) /], no: / (cedula|titulo|certificados?|fotocopias?) /, dice: 'fraude y plagio, reglamento disciplinario, preservación de las pruebas' },
  { si: [/ (tarde|tardia|demora|demoran|esperar|esperan|tolerancia) /, / (clases?|profe|profesor|docente|laboratorio|practica|lluvia|llueve) /], no: / (nota|notas|resultados) /, dice: 'tolerancia, minutos, inicio de las clases, llegada tardía' },
  { si: [senal(propio('mejor|renunci'), 'renuncia|subir|aumentar|levantar|borrar'), / (promedio|promedios) /], dice: 'aumentar el promedio, renunciar por escrito a su promedio de pruebas parciales' },
  { si: [/ (otro|otra|cambiar|cambien|sacar|bronca|rechazar|recusar|recuso|odia|pariente|no quiero que) /, / (profe|profesor|profesora|docente|tribunal) /], dice: 'recusar a los profesores, recusación, tribunales examinadores' },
  { si: [/ (cuantos|cuantas) /, PARCIAL], no: / (falt\w*|veces|recu\w*|nota) /, dice: 'mínimo de evaluaciones parciales teóricas obligatorias en cada asignatura' },
  { si: [senal(ANOTAR), / (final|finales|examen|examenes|rendir) /], no: REGU, dice: 'inscripción a exámenes finales' },
  { si: [senal(ANOTAR, MATRICULAR)], no: / (final|finales|examen|examenes|rendir|regu\w*|desmatricul\w*|dos carreras) /, dice: 'matriculación, inscripción a materias, matricularse' },
  { si: [/ (?:dejar|dejo|baja|borrarme|salirme|salir|abandonar|abandono|sacarme) (?:(?:de|a|en|una|la|las|esta|mi|alguna|unas) )*materias? /], dice: 'desmatricularte de una materia, desmatriculación' },
  { si: [senal(propio('agreg'), 'sumar|anotarme en|meter'), / (materia|materias) /, senal(propio('agreg'), 'mas|otra|sumar')], dice: 'agregar materias, inscripción por agregado' },
  { si: [/ (arrepentirme|arrepiento|desistir|irme|retirarme|salir|salirme|entregar en blanco) /, / (examen|final|mesa) /], no: / parcial /, dice: 'una vez iniciado el examen, desistir del mismo' },
  { si: [/ oral(es)? /], dice: 'exámenes escritos u orales, lista de cotejo' },
  { si: [senal(HOMOLOGAR, 'homologue[sn]?|reconocen|equivalen')], no: / (otra facultad|otra universidad) /, dice: 'homologación de materias' },
  { si: [/ (conducta|antecedentes|sancionado|sancionada) /], dice: 'antecedentes disciplinarios' },
  { si: [/ (otra|otro) (carrera|plan) /, / (sirve|reconocen|vale|valen|cuenta|cuentan|pasar) |homologa/], dice: 'homologación de materias' },
  { si: [/ (otra|otro) (facultad|universidad|facu|uni) /], dice: 'convalidación de materias, traslado desde otra universidad' },
  { si: [/ mesa (especial|extra|extraordinaria|examinadora) |semestre opuesto|no es de este semestre|del otro semestre/], dice: 'apertura de mesa examinadora, semestre opuesto' },
  { si: [/ (diploma|titulo|me recibo|me recibi) /], no: / (nota|notas|certificado) /, dice: 'título de grado, egreso' },
  { si: [/ biblioteca | (?:retiro|retirar|saco|sacar|llevo|llevar|llevarme|prestan|prestar|prestado|devuelvo|devolver) (?:\w+ ){0,2}libros? /], dice: 'carnet de biblioteca, retirar libros' },
  { si: [/ (plata|pagar|exonerar\w*|exoneracion|beca|becas|ayuda economica|gratuidad|arancel cero) | gratis (?:\w+ )*(?:estudiar|carrera|matricula|cuota|cursar) | (?:estudiar|carrera|matricula|cuota|cursar) (?:\w+ )*gratis /, / (no|beca|becas|gratis|gratuidad|arancel cero|exonerar\w*|exoneracion|ayuda) /], no: / (fotocopias?|impresion|impresiones|wifi|comida|cantina|agua|cafe|estacionamiento) /, dice: 'exoneración de cuotas, gratuidad arancel cero, beca de grado' },
  { si: [/ (historial|analitico|certificado|certificados) /, / (notas?|estudios|materias|pido|pedir|necesito) /], no: / medico /, dice: 'certificado oficial de estudios, materias y notas' },
  { si: [/ (constancia|comprobante) | papel (?:que|para|de) /], no: / (medico|falta|faltas) /, dice: 'constancia de alumno regular, de cursado' },
  { si: [/ (cambio|cambiar|cambiarme|pasarme|paso|pasar|trasladarme|traslado) /, / (carrera|bioquimica|farmacia|nutricion|alimentos|ingenieria|quimica industrial) /], no: / (otra facultad|otra universidad|plan) /, dice: 'cambio de carrera dentro de la FCQ, traslado de carrera' },
  { si: [/ (cambio|cambiar|cambiarme|paso|pasar|pasarme) /, / plan /], dice: 'cambio de plan académico, tabla de equivalencias' },
  { si: [/ (dos carreras|otra carrera a la vez|doble carrera|carreras a la vez) |(?:quiero|puedo) (hacer|estudiar) (?:tambien )?(\w+ ){1,3}tambien /], dice: 'matriculación simultánea, dos carreras' },
  { si: [/ (ayudante|auxiliar|ayudantia) /], dice: 'ayudante de cátedra, auxiliar de la enseñanza' },
  { si: [senal(verbo('justific', 'ativos?'), 'justifique[sn]?'), CLASE], dice: 'justificar una ausencia, formulario de justificación' },
  { si: [/ (chocan|choca|coinciden|coincide|mismo dia|misma hora|superponen) /, FINAL], dice: 'cambio de horario de examen final, anteproyecto de horario' },
  { si: [/ (correo|mail|office|word|microsoft) /, / (facu|facultad|una|institucional|consigo|saco|office|word|microsoft) /], dice: 'correo institucional, cuenta una.py' },
];

/** Qué temas toca una pregunta, para las pruebas. */
export const temasDe = (pregunta: string): string[] => {
  const p = ` ${sinTildes(pregunta).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  if (DELICADO.test(comoSuena(p))) return [];
  return [...new Set(TEMAS.filter((t) => t.si.every((r) => r.test(p)) && !t.no?.test(p)).map((t) => t.dice))];
};

/** Con más de estos temas la pregunta ya no apunta a nada: se mandan los primeros. */
const MAX_TEMAS = 2;

/** Agrega las palabras del reglamento, si entran. */
export function paraBuscar(pregunta: string): string {
  const extra = temasDe(pregunta).slice(0, MAX_TEMAS);
  // "pasa si" no es "pasar": la búsqueda lo confundía con los pasos de un trámite o el pase de carrera.
  const base = pregunta.replace(/\b(qu[eé]) pasa\b/gi, '$1 sucede');
  const todo = extra.length ? `${base} (Temas: ${extra.join('; ')})` : base;
  return todo.length <= MAX_PREGUNTA ? todo : pregunta;
}

/**
 * Lo que viaja a buscar, y lo que se le muestra. `charla` es la pregunta con el tema anterior sumado, si era una repregunta.
 * `entendi` sale solo si se corrigió el tecleo, con sus palabras: las del reglamento no se ven nunca. Si corregida no entra en
 * lo que acepta el servidor, va como la escribió.
 */
export function prepararConsulta(escrita: string, charla: string): { consulta: string; entendi: string } {
  const entera = corregirPregunta(charla);
  if (entera.texto.length > MAX_PREGUNTA) return { consulta: charla, entendi: '' };
  const propia = charla === escrita ? entera : corregirPregunta(escrita);
  return { consulta: paraBuscar(entera.texto), entendi: propia.cambio ? `Entendí: "${propia.texto}"\n\n` : '' };
}

/**
 * Qué decir cuando no salió la respuesta. Si el tema está en los reglamentos, no se dice que no hay nada: se dice que no
 * se encontró esa respuesta. `general` es el mensaje de siempre, para lo demás.
 */
export const sinRespuesta = (pregunta: string, general: string): string =>
  temasDe(corregirPregunta(pregunta).texto).length ? 'Ese tema está en los reglamentos o en la guía de trámites, pero no encontré la respuesta justa a tu pregunta. Consultalo en Secretaría Académica o escribile al CEQ.' : general;
