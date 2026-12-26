/**
 * Lo que se le arregla a una pregunta de reglamento antes de buscarla en los textos del CEQ. La búsqueda del servidor
 * compara palabras exactas: con "fañto a in ginal" no encontraba nada, y con "falto" no llegaba al artículo que dice
 * "inasistencia". Puro y en el celular.
 *  - `corregirPregunta`: errores de tecleo. Una palabra que existe no se toca.
 *  - `paraBuscar`: suma las palabras con que lo dice el reglamento. Solo viaja a la búsqueda: nunca se muestra.
 */
import { MAX_PREGUNTA } from './asistente.ts';
import { errores, esPalabraReal, IDEAS, perdon, sinTildes } from './curie-entender.ts';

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

/** Palabras cortas que se teclean mal con el dedo corrido. Las de tres letras, una por una; las de dos, si hay una sola posible. */
const CORTAS: Record<string, string> = Object.fromEntries(Object.entries({
  que: 'wue qye qur quw qie aue qeu uqe', una: 'ina uma yna unq', los: 'loa kos ños lis', las: 'laa lsa kas ñas', del: 'dek deñ dwl frl', por: 'oor pir pot', con: 'coj vin cpn xon', mis: 'mia mus nis', hay: 'hsy jay gay',
}).flatMap(([bien, males]) => males.split(' ').map((m) => [m, bien])));
const DE_DOS = ['un', 'la', 'el', 'de', 'en', 'al', 'si', 'me', 'mi', 'no'];
const DE_DOS_REALES = new Set('ah al ay da de di el en es eh fe fu ha he id ir ja la le lo me mi ni no oh os se si so su te ti tu un va ve vi ya yo tp pm am ok ia ii iv vi xq pq tb'.split(' '));

/** "ñ" al lado de la "l": si no es una palabra con ñ, es un dedo corrido. */
const CON_ENIE = /^(?:a[ñn]os?|ma[ñn]anas?|espa[ñn]\w*|ense[ñn]\w*|ni[ñn]\w*|se[ñn]\w*|compa[ñn]\w*|dise[ñn]\w*|tama[ñn]\w*|peque[ñn]\w*|acompa[ñn]\w*|oto[ñn]o|sue[ñn]o\w*|da[ñn]\w*|enga[ñn]\w*|cu[ñn]ad\w*|desempe[ñn]\w*|contrase[ñn]\w*|rese[ñn]\w*|ba[ñn]\w*|monta[ñn]\w*|campa[ñn]\w*|cumplea[ñn]os|extra[ñn]\w*|cari[ñn]\w*|tri[ñn]\w*|viñ\w*|piñ\w*|uñ\w*|leñ\w*|cañ\w*|puñ\w*|riñ\w*)$/;

/** Cuánto le erró, contando que una "ñ" casi siempre quiso ser "l" o "n". */
function distancia(conEnie: string, limpia: string, destino: string, tope: number): number {
  const d = errores(limpia, destino, tope);
  return conEnie === limpia ? d : Math.min(d + 0.6, errores(conEnie.replace(/ñ/g, 'l'), destino, tope) + 0.6);
}

/** La palabra que quiso escribir, o null si no hay que tocarla. `cruda` viene en minúsculas. */
function arreglar(cruda: string): string | null {
  const conEnie = cruda.replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ');
  const limpia = sinTildes(cruda);
  if (limpia.length <= 3) {
    if (CORTAS[limpia]) return CORTAS[limpia];
    if (limpia.length !== 2 || DE_DOS_REALES.has(limpia)) return null;
    const posibles = DE_DOS.filter((c) => (c[0] === limpia[0]) !== (c[1] === limpia[1]) && errores(limpia, c, 0.6) <= 0.6);
    return posibles.length === 1 ? posibles[0] : null;
  }
  const enieRara = conEnie.includes('ñ') && !CON_ENIE.test(cruda);
  if (!enieRara && VOCABULARIO.has(limpia)) return VOCABULARIO.get(limpia)!;
  if (!enieRara && esPalabraReal(limpia)) return null;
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

/** Dos palabras pegadas ("unfinal", "siFalto"). */
function despegar(limpia: string): string | null {
  if (limpia.length < 7 || VOCABULARIO.has(limpia) || esPalabraReal(limpia)) return null;
  for (const a of ['un', 'una', 'el', 'la', 'los', 'las', 'del', 'al', 'mi', 'que', 'si', 'no', 'me', 'para', 'por']) {
    const b = limpia.slice(a.length);
    if (limpia.startsWith(a) && b.length >= 5 && VOCABULARIO.has(b)) return `${a} ${VOCABULARIO.get(b)}`;
  }
  return null;
}

/** La pregunta sin errores de tecleo, y si hubo que cambiar algo. Un nombre propio en el medio ("Benítez") no se toca. */
export function corregirPregunta(texto: string): { texto: string; cambio: boolean } {
  let primera = true, cambio = false;
  const corregida = texto.replace(/[\p{L}\p{M}\d]+/gu, (palabra) => {
    const esPrimera = primera;
    primera = false;
    if (/\d/.test(palabra)) return palabra;
    const minuscula = palabra.toLowerCase().normalize('NFC');
    const mayuscula = palabra[0] !== minuscula[0];
    if (mayuscula && !esPrimera && palabra !== palabra.toUpperCase()) return palabra;
    const nueva = despegar(sinTildes(minuscula)) ?? arreglar(minuscula);
    if (!nueva || sinTildes(nueva) === sinTildes(minuscula) && !minuscula.includes('ñ')) return palabra;
    cambio = true;
    return mayuscula && esPrimera ? nueva[0].toUpperCase() + nueva.slice(1) : nueva;
  });
  return cambio ? { texto: corregida, cambio } : { texto, cambio };
}

/** Un tema se reconoce si están todas sus señales y ninguna de las que lo cambian. */
type Tema = { si: RegExp[]; no?: RegExp; dice: string };
const FINAL = / (finales|final|examen|examenes|rendir|rindo|mesa) /, PARCIAL = / parcial(es)? /, RECU = / (recu|recuperatorios?|recuperacion) /, REGU = / (regu|regulariz\w+) /;
const FALTAR = / (falto|falte|faltar|falta a|faltaste|ausente|ausencias?|inasistencias?|(?:no|sin) (?:me |pude |puedo |voy a |llego a )?(?:voy|fui|ir|presento|presente|presentarme|asisti|asistir|llego|llegar)|(?:mi|una|la) falta|falta una|no se presenta|perdi un|perdi una|perdi el|enfermo|enferma|enferme|certificado medico) /;
const CLASE = / (clases?|teoricas?|asistencia) /, PRACTICA = / (laboratorios?|practicas?|lab) /, FIRMA = / (firma|firmar|firmas|firmo|firme|habilitacion|habilitan) /;
const APLAZO = / (aplazos?|aplazan|aplace|aplazo|aplazaron|bocharon|bochan|reprobe|reprobar|repruebo|reprobaron|desaprobe) /;

/**
 * Lo que dice la gente y cómo lo dice el texto que lo contesta. Se midió con preguntas de estudiantes contra la búsqueda real.
 * Van solo nombres de temas, sin cifras ni reglas: la IA también lee la pregunta y no tiene que tomarlos como un dato.
 * No usar acá "requisito", "habilitar", "aprobar", "semestre", "cursar" ni "secretaría": la búsqueda las toma como otra pregunta (el plan o los contactos).
 */
const TEMAS: Tema[] = [
  { si: [FALTAR, FINAL], no: /( parcial(es)? | recu| regu| clases? | laborat| practica)/, dice: 'inasistencia, no presentarse, derecho a ese examen final, justificativo' },
  { si: [/ (?:se me paso|me olvide|perdi|me perdi) /, FINAL], no: / parcial(es)? /, dice: 'inasistencia, no presentarse, derecho a ese examen final' },
  { si: [FALTAR, PARCIAL], dice: 'inasistencia a evaluación parcial teórica, regularizar, doble ausencia' },
  { si: [FALTAR, RECU], no: PRACTICA, dice: 'no presentarse al examen de recuperación, ausente en la planilla' },
  { si: [FALTAR, PRACTICA], dice: 'regularización de una sola práctica de laboratorio, trabajo práctico' },
  { si: [/ (faltas?|asistencia|asistir|faltar) /, CLASE], no: / (final|parcial|justific\w+) /, dice: 'asistir como mínimo a las clases teóricas, derecho a evaluación final' },
  { si: [/ asistencia /], no: / justific\w+ /, dice: 'asistir como mínimo a las clases teóricas, derecho a evaluación final' },
  { si: [REGU], dice: 'examen de regularización, inscribirse, día hábil anterior' },
  { si: [RECU], no: PRACTICA, dice: 'examen de recuperación, promedio de evaluaciones parciales teóricas' },
  { si: [FIRMA, / (dura|duran|vence|vencen|vencio|vale|valen|sirve|sirven|vigente|vigencia|validez|cuando|tiempo) /], no: / (pierdo|perder|perdi) /, dice: 'méritos académicos adquiridos, vigencia' },
  { si: [FIRMA, / (verificar|verifico|verificacion|salio|figura|aparece|cargaron|cargada) /], dice: 'verificación de firma' },
  { si: [FIRMA, / (no|sin|pierdo|perder|perdi) /], no: / (vence|dura|vale|sirve) /, dice: 'promedio requerido, recursar la asignatura' },
  { si: [FIRMA, / (necesito|necesita|que|cuanto|promedio|con|como|porcentaje|obtener|tener|consigo) /], no: / (no|sin|pierdo|perder|perdi|dura|vence|vale|sirve|vencen|cuando|tiempo|verific\w+|salio|figura|aparece|cargaron|cargada) /, dice: 'derecho a las pruebas de evaluación final, promedio mínimo en evaluaciones parciales' },
  { si: [/ (quede|quedo|quedar|quedas) libre |(cuando|obligan|tengo que|hay que) (?:\w+ )?(?:recurs\w+|volver a cursar)/], dice: 'recursar, reprobado, misma asignatura, promedio requerido' },
  { si: [/ (cuotas?|arancel|aranceles|debo plata|deuda|deudas|adeudo) /, / (rendir|rindo|final|finales|examen) /], dice: 'obligaciones administrativas y financieras, tasas, derecho a evaluación final' },
  { si: [/ (quien|quienes) (?:me |nos )?(?:toma|toman|corrige|corrigen|evalua|evaluan|esta|estan) |tribunal/, / (final|finales|examen|examenes|mesa|tribunal) /], dice: 'tribunales examinadores integrados por profesores, presidente del tribunal' },
  { si: [/ (nota|pedido|caso|situacion|problema) /, / consejo | consejero/], dice: 'situaciones académicas especiales, consejero estudiantil, consejo directivo' },
  { si: [APLAZO, / (cuantos|cuantas|limite|maximo|tres|3|tercera|tercer|veces|varias|muchas|todos|recursar) /], dice: 'reprobado tres veces la misma asignatura' },
  { si: [/ (cuantas veces|cuantas oportunidades|cuantas chances|cuantos intentos) /, FINAL], no: PARCIAL, dice: 'reprobado, misma asignatura, convocatorias de exámenes finales' },
  { si: [/ (llamados?|convocatorias?|fechas|oportunidades|turnos|mesas) /, / (cuantos|cuantas|hay) /], no: PARCIAL, dice: 'convocatorias de exámenes finales, tribunales examinadores' },
  { si: [/ (apruebo|aprueba|aprobar|escala|equivale|porcentaje|minimo|minima) /, / (nota|cuanto|porcentaje|escala|[1-5]) /], no: / (firma|firmo|firmar|recu\w*|asistencia|clases) /, dice: 'rendimiento mínimo ponderado, escala de calificaciones finales' },
  { si: [/ que (nota|calificacion) (es|seria|corresponde|saco) | (nota|calificacion) (es|seria) /, / \d{2} /], dice: 'escala de calificaciones finales, rendimiento mínimo ponderado' },
  { si: [/ (recupero|recuperar|reponer) /, PARCIAL], no: RECU, dice: 'examen de regularización, inasistencia a evaluación parcial teórica' },
  { si: [/ (calcula|calculo|calculan|saca|vale|valen|pesa|pesan|promedia|influyen?) /, / (nota|notas|calificacion) /], dice: 'calificación final, ponderación, promedio general y examen final' },
  { si: [/ (revision|revisar|corregido|corrigieron|reclamar|reclamo|apelar|apelo|acuerdo|injusta|ver mi examen|ver el examen|recorregir) /, / (examen|examenes|nota|notas|final|correccion) /], dice: 'solicitudes de revisión de exámenes, días hábiles' },
  { si: [/ (tardan|tarda|demoran|demora|plazo|publican|salen|sale|entrega|entregan|entregar|entregaron|dan) /, / (notas|nota|resultados?) /, PARCIAL], dice: 'plazo máximo de entrega de los resultados de exámenes parciales' },
  { si: [/ (cuando|tardan|tarda|demoran|demora|publican|salen|sale|entregan) /, / (notas|nota|resultados?) /, / (final|finales) /], dice: 'planillas de exámenes finales, plazo máximo, días hábiles' },
  { si: [/ (celular|telefono|calculadora|calculadoras|reloj|tablet|notebook|auriculares) /, / (examen|examenes|final|parcial|rendir|usar|llevar) /], dice: 'utilizar dispositivos electrónicos durante los exámenes, fraude' },
  { si: [/ (copio|copiar|copiarme|copiando|copie|copia|copiaron|machete|machetes|trampa|trencito|chatgpt) /], no: / (documentos?|fotocopia|programas?|certificado|autentica\w*) /, dice: 'fraude y plagio, reglamento disciplinario, preservación de las pruebas' },
  { si: [/ (tarde|tardia|demora|demoran|esperar|esperan|tolerancia) /, / (clases?|profe|profesor|docente|llego|llega|llegar|laboratorio|lluvia|llueve) /], no: / (nota|notas|resultados) /, dice: 'tolerancia, minutos, inicio de las clases, llegada tardía' },
  { si: [/ (mejorar|subir|aumentar|levantar|renunciar|renuncia|borrar) /, / (promedio|promedios) /], dice: 'aumentar el promedio, renunciar por escrito a su promedio de pruebas parciales' },
  { si: [/ (otro|otra|cambiar|cambien|sacar|bronca|rechazar|recusar|recuso|odia|pariente|no quiero que) /, / (profe|profesor|profesora|docente|tribunal) /], dice: 'recusar a los profesores, recusación, tribunales examinadores' },
  { si: [/ (cuantos|cuantas) /, PARCIAL], no: / (falt\w*|veces|recu\w*|nota) /, dice: 'mínimo de evaluaciones parciales teóricas obligatorias en cada asignatura' },
  { si: [/ (anoto|anotar|anotarme|inscribo|inscribir|inscribirme|inscripcion) /, / (final|finales|examen|examenes|rendir) /], no: REGU, dice: 'inscripción a exámenes finales' },
  { si: [/ (anoto|anotar|anotarme|inscribo|inscribir|inscribirme|matriculo|matricular|matricularme|matricularse|matriculacion|inscripcion|inscribirse) /], no: / (final|finales|examen|examenes|rendir|regu\w*|desmatricul\w*|dos carreras) /, dice: 'matriculación, inscripción a materias, matricularse' },
  { si: [/ (dejar|dejo|baja|borrarme|salirme|salir|abandonar|abandono|sacarme) /, / (materia|materias|curso) /], dice: 'desmatricularte de una materia, desmatriculación' },
  { si: [/ (sumar|agregar|anotarme en|meter) /, / (materia|materias) /, / (mas|otra|agregar|sumar) /], dice: 'agregar materias, inscripción por agregado' },
  { si: [/ (arrepentirme|arrepiento|desistir|irme|retirarme|salir|salirme|entregar en blanco) /, / (examen|final|mesa) /], no: / parcial /, dice: 'una vez iniciado el examen, desistir del mismo' },
  { si: [/ oral(es)? /], dice: 'exámenes escritos u orales, lista de cotejo' },
  { si: [/ (homologo|homologan|homologar|homologacion|reconocen|equivalen) /], no: / (otra facultad|otra universidad) /, dice: 'homologación de materias' },
  { si: [/ (conducta|antecedentes|sancionado|sancionada) /], dice: 'antecedentes disciplinarios' },
  { si: [/ (otra|otro) (carrera|plan) /, / (sirve|reconocen|vale|valen|cuenta|cuentan|pasar|homolog\w+) /], dice: 'homologación de materias' },
  { si: [/ (otra|otro) (facultad|universidad|facu|uni) /], dice: 'convalidación de materias, traslado desde otra universidad' },
  { si: [/ mesa (especial|extra|extraordinaria|examinadora) |semestre opuesto|no es de este semestre|del otro semestre/], dice: 'apertura de mesa examinadora, semestre opuesto' },
  { si: [/ (diploma|titulo|recibo|recibi) /], no: / (nota|notas|certificado) /, dice: 'título de grado, egreso' },
  { si: [/ (libros?|biblioteca) /], dice: 'carnet de biblioteca, retirar libros' },
  { si: [/ (plata|gratis|pagar|exonerar\w*|exoneracion|beca|becas|ayuda economica) /, / (no|beca|becas|gratis|exonerar\w*|exoneracion|ayuda) /], dice: 'exoneración de cuotas, gratuidad arancel cero, beca de grado' },
  { si: [/ (historial|analitico|certificado|certificados) /, / (notas?|estudios|materias|pido|pedir|necesito) /], no: / medico /, dice: 'certificado oficial de estudios, materias y notas' },
  { si: [/ (constancia|papel|comprobante) /], no: / (medico|falta|faltas) /, dice: 'constancia de alumno regular, de cursado' },
  { si: [/ (cambio|cambiar|cambiarme|pasarme|paso|pasar|trasladarme|traslado) /, / (carrera|bioquimica|farmacia|nutricion|alimentos|ingenieria|quimica industrial) /], no: / (otra facultad|otra universidad|plan) /, dice: 'cambio de carrera dentro de la FCQ, traslado de carrera' },
  { si: [/ (cambio|cambiar|cambiarme|paso|pasar|pasarme) /, / plan /], dice: 'cambio de plan académico, tabla de equivalencias' },
  { si: [/ (dos carreras|otra carrera a la vez|doble carrera|carreras a la vez) |quiero (hacer|estudiar) (?:tambien )?(\w+ ){1,3}tambien /], dice: 'matriculación simultánea, dos carreras' },
  { si: [/ (ayudante|auxiliar|ayudantia) /], dice: 'ayudante de cátedra, auxiliar de la enseñanza' },
  { si: [/ (justificar|justifico|justificativo) /, CLASE], dice: 'justificar una ausencia, formulario de justificación' },
  { si: [/ (chocan|choca|coinciden|coincide|mismo dia|misma hora|superponen) /, FINAL], dice: 'cambio de horario de examen final, anteproyecto de horario' },
  { si: [/ (correo|mail|office|word|microsoft) /, / (facu|facultad|una|institucional|consigo|saco|office|word|microsoft) /], dice: 'correo institucional, cuenta una.py' },
];

/** Qué temas toca una pregunta, para las pruebas. */
export const temasDe = (pregunta: string): string[] => {
  const p = ` ${sinTildes(pregunta).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return TEMAS.filter((t) => t.si.every((r) => r.test(p)) && !t.no?.test(p)).map((t) => t.dice);
};

/** Con más de estos temas la pregunta ya no apunta a nada: se mandan los primeros. */
const MAX_TEMAS = 2;

/** Agrega las palabras del reglamento. */
export function paraBuscar(pregunta: string): string {
  const extra = temasDe(pregunta).slice(0, MAX_TEMAS);
  // "pasa si" no es "pasar": la búsqueda lo confundía con los pasos de un trámite o el pase de carrera.
  const base = pregunta.replace(/\b(qu[eé]) pasa\b/gi, '$1 sucede');
  const todo = extra.length ? `${base} (Temas: ${extra.join('; ')})` : base;
  return todo.length <= MAX_PREGUNTA ? todo : pregunta;
}

/**
 * Lo que viaja a buscar, y lo que se le muestra. `charla` es la pregunta con el tema anterior sumado, si era una repregunta.
 * `entendi` sale solo si se corrigió el tecleo, con sus palabras: las del reglamento no se ven nunca.
 */
export function prepararConsulta(escrita: string, charla: string): { consulta: string; entendi: string } {
  const { texto, cambio } = corregirPregunta(escrita);
  return { consulta: paraBuscar(corregirPregunta(charla).texto), entendi: cambio ? `Entendí: "${texto}"\n\n` : '' };
}

/**
 * Qué decir cuando no salió la respuesta. Si el tema está en los reglamentos, no se dice que no hay nada: se dice que no
 * se encontró esa respuesta. `general` es el mensaje de siempre, para lo demás.
 */
export const sinRespuesta = (pregunta: string, general: string): string =>
  temasDe(corregirPregunta(pregunta).texto).length ? 'Ese tema está en los reglamentos o en la guía de trámites, pero no encontré la respuesta justa a tu pregunta. Consultalo en Secretaría Académica o escribile al CEQ.' : general;
