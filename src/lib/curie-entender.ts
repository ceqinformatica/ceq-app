/**
 * Curie entiende preguntas sobre la situación propia ("qué examen me falta rendir") por las IDEAS que nombran
 * y no por frases enteras: cada palabra se lleva a una idea (rendir, faltar, firmar, materia…), se toleran errores
 * de tipeo y se decide con las ideas que quedaron. Puro: no lee datos ni manda nada; lo que sale de acá se
 * contesta en el celular (ver curie-respuestas.ts).
 *
 * Dos reglas de seguridad:
 * 1. TODAS las palabras de la pregunta tienen que entenderse. Si queda una que no se conoce, o una que es de reglamento
 *    ("pasa", "inscripción", "mínimo"…), no se adivina: la pregunta sigue a los textos del CEQ.
 * 2. Hablar en primera persona no alcanza ("¿cuántos intentos tengo?", "¿qué tengo que hacer para firmar?" son del
 *    reglamento). Tiene que pedir algo que esté en sus datos: lo que le falta o debe, lo que ya hizo, lo que está cursando, lo suyo
 *    ("mis…") o qué tiene habilitado. Una obligación, una condición o una costumbre ("tengo que", "sin firma", "apruebo") no lo es.
 */

import { PALABRAS_REALES } from './curie-palabras.ts';

export type TipoIntencion =
  | 'finales_pendientes' | 'materias_pendientes' | 'por_firmar' | 'puedo_cursar' | 'proximo_examen' | 'clases'
  | 'materias_cursando' | 'aprobadas' | 'firmadas' | 'notas' | 'promedio' | 'avance' | 'semestre' | 'optativas'
  | 'aplazos' | 'recursar';
/** Lo que se pregunta de una materia puntual. */
export type AccionMateria = 'rendir' | 'cursar' | 'requisitos_cursar' | 'requisitos_rendir' | 'habilita' | 'nota' | 'estado' | 'finales' | 'cuando';

/** Un día pedido: dentro de cuántos días (0 es hoy) o qué día de la semana (1 lunes a 7 domingo). */
export type DiaPedido = { en: number } | { semana: number };

export type Intencion =
  /** `niveles`: "del tercer semestre" ([3]) o "de segundo año" ([3, 4]). */
  | { tipo: TipoIntencion; niveles?: number[]; dias?: DiaPedido[]; /** Pidió "este semestre" de algo que no se guarda por fecha: la respuesta lo tiene que decir. */ sinPeriodo?: boolean }
  /** `dicha`: lo que la persona escribió como nombre de la materia; falta confirmarlo contra su plan (buscarMateria). */
  | { tipo: 'materia'; accion: AccionMateria; dicha: string };

/**
 * Ideas. `yo` marca que habla de sí misma; `me` solo si va con otra ("me falta", "me toca"). `hecho`: algo ya hecho ("aprobadas", "firmé").
 * `obliga` ("tengo que"), `supuesto` ("si apruebo") y `costumbre` ("cuando rindo") no son datos de la persona.
 * `general` corta: es una pregunta de reglamento.
 */
type Idea =
  | 'relleno' | 'que' | 'cuanto' | 'cuando' | 'como' | 'yo' | 'mio' | 'tener' | 'estar' | 'deber' | 'falta' | 'pendiente' | 'no' | 'sin' | 'si'
  | 'rendir' | 'dar' | 'final' | 'examen' | 'parcial' | 'intento' | 'materia' | 'cursar' | 'hacer' | 'anotar' | 'firmar' | 'aprobar' | 'nota' | 'sacar' | 'promedio'
  | 'recibir' | 'terminar' | 'carrera' | 'avance' | 'bien' | 'porcentaje' | 'semestre' | 'proximo' | 'semana' | 'dia' | 'clase' | 'toca' | 'poder' | 'habilitar'
  | 'necesito' | 'obliga' | 'supuesto' | 'costumbre' | 'hecho' | 'me' | 'todo' | 'para' | 'optativa' | 'aplazo' | 'veces' | 'recursar' | 'nivel' | 'llevar' | 'esa' | 'deuda' | 'plazo' | 'general';

const LEXICO: [string, ...Idea[]][] = [
  // Palabras que no cambian la pregunta en ninguna frase. Las que solo son relleno a veces ("buenas tardes", "quiero ver", "en este momento")
  // no van acá: van con su contexto en EXPRESIONES. Sueltas dicen algo ("cuántas tardes", "ver el examen", "hasta cuándo").
  ['hola buenas buenos buen che curie pasteur oye ey hey porfa porfis porfavor plis gracias disculpa perdon amiga amigo bo loco', 'relleno'],
  ['el la los las lo un una unos unas del de al a en por x con o y e u ya ahora aora actualmente actual actuales todavia aun nomas pues entonces tambien asi algo alguna algun alguno algunas algunos ais es son era fue seria hay sea total general igual tanto otra otro otras otros mas solo cosa cosas mucho mucha muchos muchas etc jaja jajaja jeje ah eh bueno ok dale mira', 'relleno'],
  ['decime dime contame mostrame muestrame pasame listame avisame fijate sabes sabe sabras quiero kiero quisiera queria gustaria digas tan', 'relleno'],
  ['todo toda todos todas', 'todo'],
  // "esa materia", "eso": habla de algo que se dijo antes. Solo se entiende en una repregunta.
  ['eso esto esa ese esos esas este esta estos', 'esa'],
  // Cómo pregunta.
  ['que cual cuales q k ke qe cuales qué', 'que'],
  ['cuanto cuantos cuanta cuantas cto ctos cuant', 'cuanto'],
  ['cuando cuándo cdo kuando', 'cuando'],
  ['como komo', 'como'],
  ['yo mi mis', 'yo'], ['me m', 'me'],
  ['tengo', 'yo', 'tener'],
  ['estoy ando voy soy vengo', 'yo', 'estar'], ['estan va', 'estar'],
  ['debo adeudo', 'yo', 'deber'], ['arrastro', 'yo', 'pendiente'],
  ['falta faltan falte falten faltaria faltarian faltaba queda quedan quedaria quedarian quede queden quedaron quedo keda kedan resta restan restaria faltando quedando', 'falta'],
  ['pendiente pendientes atrasada atrasadas atrasado atrasados', 'pendiente'], ['deuda deudas', 'pendiente', 'deuda'],
  ['no ninguna ningun ninguno', 'no'], ['sin', 'sin'], ['si', 'si'],
  // De qué habla.
  ['rendir rendirlo rendirla rendirme rendirlos rendirlas', 'rendir'], ['rendida rendidas', 'rendir', 'hecho'], ['rindo', 'yo', 'rendir', 'costumbre'], ['rendi', 'yo', 'rendir', 'hecho'],
  ['dar da darlo darla', 'dar'], ['doy', 'yo', 'dar', 'costumbre'],
  ['final finales', 'final'], ['examen examenes exam evaluaciones mesa mesas prueba pruebas', 'examen'], ['parcial parciales', 'parcial'],
  ['oportunidad oportunidades intento intentos chance chances llamado llamados', 'intento'],
  ['materia materias mates asignatura asignaturas ramo ramos', 'materia'],
  ['cursar cursarla cursarlas cursada cursadas', 'cursar'], ['curso cursando', 'yo', 'cursar'],
  // Una materia se lleva o se toma; a un examen se llevan cosas (`llevaCosas`).
  ['llevar llevarla llevarlas tomar tomarla tomarlas', 'cursar', 'llevar'], ['llevo llevando tomando', 'yo', 'cursar', 'llevar'],
  ['hacer hacerla hacerlas aser acer', 'hacer'], ['hice', 'yo', 'hacer', 'hecho'], ['haciendo', 'yo', 'hacer'], ['hecho hecha hechas', 'hacer', 'hecho'],
  ['anotar anotarme matricular matricularme inscribir inscribirme', 'anotar'],
  ['firmar firmarla firmarlas firma firmas', 'firmar'], ['firmada firmadas firmado', 'firmar', 'hecho'], ['firme', 'yo', 'firmar', 'hecho'], ['firmo', 'firmar', 'supuesto'],
  ['aprobar aprobarla aprovar', 'aprobar'], ['aprobada aprobadas aprobado aprobados aprovada aprovadas', 'aprobar', 'hecho'], ['aprobe aprove pase', 'yo', 'aprobar', 'hecho'], ['apruebo', 'aprobar', 'supuesto'],
  ['nota notas calificacion calificaciones puntaje puntajes', 'nota'], ['saque', 'yo', 'sacar', 'hecho'],
  ['promedio promedios', 'promedio'],
  ['recibirme graduarme egresarme', 'recibir'], ['recibir reciba graduar gradue egresar egrese', 'recibir'], ['terminar completar acabar culminar termine terminarla concluir', 'terminar'],
  ['carrera facu facultad malla uni universidad estudios', 'carrera'],
  ['avance avanzado avanzada avance progreso situacion', 'avance'], ['avanze', 'avance'],
  ['bien mal', 'bien'], ['porcentaje porciento', 'porcentaje'],
  ['semestre semestres nivel ano', 'semestre'],
  // Cuánto tiempo: "cuántos días me faltan" no pide materias.
  ['dias semanas meses', 'plazo'],
  ['optativa optativas electiva electivas', 'optativa'],
  ['aplazo aplazos aplazada aplazadas aplazado reprobada reprobadas bochazos', 'aplazo'], ['aplace reprobe', 'yo', 'aplazo', 'hecho'], ['aplazaron', 'aplazo', 'hecho'], ['veces', 'veces'],
  ['recursar recursarla recursarlas', 'recursar'], ['recursando recurso', 'general'],
  ['clase clases horario horarios hora', 'clase'], ['entro salgo', 'yo', 'clase'], ['toca tocan', 'toca'],
  ['puedo podria podre podriamos', 'yo', 'poder'], ['dejan', 'poder'],
  ['habilita habilitan habilitada habilitadas habilitado habilitados desbloquea desbloquean desbloqueada desbloqueadas destraba destraban abre abren disponible disponibles', 'habilitar'],
  ['necesito', 'yo', 'necesito'], ['para pa', 'para'],
  ['prox proximo proxima proximos proximas sig siguiente siguientes viene', 'proximo'], ['semana', 'semana'],
  // De reglamento, de trámites o de otra persona: con una sola alcanza para no tomarla como personal.
  ['se uno pasa pasaria pasan sucede ocurre porque donde quien quienes cuyo aunque mientras antes despues desde entre segun cada hago hacen haces hacemos', 'general'],
  ['falto faltar faltas faltado ausente ausentes ausencia inasistencia asistencia asistencias justificar justifico justificada', 'general'],
  ['minimo minima minimos minimas maximo maxima obligatorio obligatoria obligatorias necesario necesaria requisito requisitos exige exigen exigir piden pide permite permiten permitido corresponde dura duran duracion vale valen vence vencen venza vencer vencida plazo plazos', 'general'],
  ['inscribo inscripcion inscripciones matriculacion matricula desmatricular desmatriculo desmatricularme tramite tramites tramito tramitar homologar homologo homologan homologacion convalidar convalidan convalidacion equivalencia equivalencias cambio cambiar cambiarme plan', 'general'],
  ['reglamento articulo resolucion disposicion ley norma extraordinario extraordinaria recuperatorio recuperacion recuperar regularizar regularizacion libre online virtual opuesto opuesta ingreso beca becas titulo certificado constancia documento documentos papeles carnet cuota costo cuesta cuestan pagar precio plata', 'general'],
  ['exonerar exonerado eximir promocionar sacar calcula calculan calcular sirve significa tener ingresar entrar seguir subir subo mejorar mejoro conviene oral escrito escrita reclamo reclamar reclama carga cargan cargar salen sale publican suspenden suspende empiezan empieza empiezo terminan cierra cierran inicia inicio comienza comienzan estudiar estudio llego llegar perder pierdo pierde perdi anterior anteriores correlativa correlativas', 'general'],
  ['alumno alumnos estudiante estudiantes profesor profesora profe docente catedra tp tps tiene tienen tenes tenia debe debes deben necesita necesitan necesitas puede pueden podes poder pude quiere anda andan repruebo desapruebo reprueba llevame llevarme abri abrime abrir ir vamos dos tres varios varias tiempo clave vacaciones calculadora medir pedir vender parecer', 'general'],
];

/** Palabras de nombres de materias: nunca son un error de tipeo de otra cosa. */
const DE_MATERIAS = 'calculo fisica fisico quimica quimico termo termodinamica organica inorganica analitica analisis biologia bioquimica farmacia industrial industriales diseno tecnico tecnica gestion calidad practica proyecto trabajo grado ingles guarani portugues genetica anatomia histologia etica clinica clinico humana salud datos masa masas basica basico aplicada pasantia pasantias laboratorio laboratorial evaluacion recursos colectiva carnes habilidades procesos simulacion resistencia educacion publica metodo metodos'.split(' ');

/** Palabras comunes que se parecen a una idea pero son otra cosa: no se corrigen ("forma" no es "firma"). */
const COMUNES = 'recuso reprobaron forma formas centro padre madre salvo cuento cuentas anotaciones vista base media medio valor inferior recibo pago paga pagos llega llegan luego foco raro rara cara caro rueda queja quejas duda dudas serie aire rosa cien mando gasta voto vota puse paso pasos poco poca libro libros clima clave claves modo modos carta cartas corto corta fuera cerca cuerpo cuadro jurado fama falso falsa fallo falla fallas dejo deje rinde rinden rinda cuenta santa feriado parte sede practica practico oyente amigo grupo empresa internet noche fecha fechas inicial cartel carrito calle caja mirar martir materno material materiales nadar nata bota rota tomo toma cursos cursillo curioso firmante formar parte partido partidos marcial pascual finalizar finalmente finalidad promesa promedia proximidad noto rendimiento rendidor remedio privada probada pista plaza'.split(' ');

export const IDEAS = new Map<string, Set<Idea>>();
for (const [palabras, ...ideas] of LEXICO) {
  for (const p of palabras.split(' ')) if (!IDEAS.has(p)) IDEAS.set(p, new Set(ideas));
}
const PROTEGIDAS = new Set([...DE_MATERIAS, ...COMUNES]);

const TECLADO = ['qwertyuiop', 'asdfghjkln', 'zxcvbnm'];
const LUGAR = new Map<string, [number, number]>();
TECLADO.forEach((fila, y) => [...fila].forEach((c, x) => { if (!LUGAR.has(c)) LUGAR.set(c, [x + y * 0.5, y]); }));
const vecinas = (a: string, b: string) => {
  const p = LUGAR.get(a), q = LUGAR.get(b);
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1.1 && Math.abs(p[1] - q[1]) <= 1;
};

/** Letras que se confunden al escribir de oído: "nesecito", "devo", "estoi". */
const SONIDOS = ['scz', 'bv', 'gj', 'iy', 'ckq'];
const suenaIgual = (a: string, b: string) => SONIDOS.some((s) => s.includes(a) && s.includes(b));

/** Errores para ir de lo escrito (`a`) a una palabra (`b`): letra de más, de menos (menos si es una vocal o la h: "tngo"), cambiada (menos si es la tecla de al lado o suena igual) o dos dadas vuelta. */
export function errores(a: string, b: string, tope: number): number {
  if (a.length - b.length > tope || (b.length - a.length) * 0.6 > tope) return tope + 1;
  let antes: number[] = [], fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      const cambio = a[i - 1] === b[j - 1] ? 0 : vecinas(a[i - 1], b[j - 1]) || suenaIgual(a[i - 1], b[j - 1]) ? 0.6 : 1;
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + ('aeiouh'.includes(b[j - 1]) ? 0.6 : 1), fila[j - 1] + cambio);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nueva[j] = Math.min(nueva[j], antes[j - 2] + 0.6);
    }
    antes = fila; fila = nueva;
  }
  return fila[b.length];
}
/** Cuántos errores se perdonan según el largo: en palabras de 1 a 3 letras, ninguno. */
export const perdon = (largo: number) => (largo <= 3 ? 0 : largo === 4 ? 0.6 : largo === 5 ? 1 : largo <= 7 ? 1.2 : 1.6);
/** Lo que se perdona al reconocer el nombre de una materia: menos, porque los nombres se parecen a palabras comunes. */
const perdonNombre = (largo: number) => Math.min(perdon(largo), largo > 10 ? 1.6 : 1.2);
/** "rinde" no es "rindo" mal escrito ni "debe", "debo": cambiar la última vocal cambia de quién se habla. */
const otraPersona = (p: string, c: string) => p.length === c.length && p.slice(0, -1) === c.slice(0, -1) && /[aeo]$/.test(p) && /[aeo]$/.test(c);

/** Cuántos errores se perdonan en una palabra del nombre de una materia (0: ninguno). */
export const topeNombre = (largo: number) => (largo >= 4 ? perdonNombre(largo) : 0);

/** La palabra conocida más parecida, o null si no hay o si dos parecidas dicen cosas distintas. */
export function corregir(p: string): string | null {
  const tope = perdon(p.length);
  // Una palabra que existe no es un error de tipeo ("quitaron" no es "quedaron", "meses" no es "mesas"): si no está en el LEXICO, no se la conoce.
  if (!tope || PROTEGIDAS.has(p) || PALABRAS_REALES.has(p) || /\d/.test(p)) return null;
  let mejor = tope + 0.01, elegida: string | null = null, duda = false;
  for (const [c, ideas] of IDEAS) {
    if (c.length < 4) continue;
    const d = errores(p, c, tope);
    // Una palabra de contenido no se borra por parecerse a una de relleno ("centro" no es "entro"): ahí se perdona menos.
    if (d > (ideas.has('relleno') ? 0.6 : tope) || d > mejor || (ideas.has('yo') && otraPersona(p, c))) continue;
    if (d < mejor) { mejor = d; elegida = c; duda = false; }
    else if (elegida && !mismas(ideas, IDEAS.get(elegida)!)) duda = true;
  }
  // Si queda igual de cerca de una materia ("fisca" → física), no se toca.
  if (elegida && DE_MATERIAS.some((m) => errores(p, m, tope) <= mejor)) return null;
  return duda ? null : elegida;
}
const mismas = (a: Set<Idea>, b: Set<Idea>) => a.size === b.size && [...a].every((x) => b.has(x));

/** Dos palabras pegadas ("mefalta", "quefinales"). */
function separar(p: string): [string, string] | null {
  if (p.length < 5 || PROTEGIDAS.has(p) || /\d/.test(p)) return null;
  for (let i = 1; i < p.length - 2; i++) {
    const a = p.slice(0, i), b = p.slice(i);
    if (['q', 'me', 'que', 'de', 'mi', 'mis', 'para', 'no', 'cuantas', 'cuantos'].includes(a) && b.length >= 4 && IDEAS.has(b)) return [a, b];
  }
  return null;
}

/** Existe y no hay que corregirla. */
export const esPalabraReal = (p: string) => PROTEGIDAS.has(p) || PALABRAS_REALES.has(p) || p in DIAS || p in ORDINALES;

export const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const ORDINALES: Record<string, number> = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7, octavo: 8, noveno: 9, decimo: 10, undecimo: 11 };
const DIAS: Record<string, number> = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7 };
const PEDIDO = '(?:decir|decirme|mostrar|mostrarme|contar|contarme|pasar|pasarme|listar|explicar|explicarme|ayudar a saber)';

/** Ver un examen es mirar la hoja corregida: es un trámite, no "¿qué finales tengo?". */
const NO_VER = '(?!(?:(?:el|la|mi|un) )?(?:examen|final|parcial|prueba) de |(?:(?:el|la|mi|un) )?(?:examen|final|parcial|prueba) $|(?:para|en|antes|de|todo) )';

/** Expresiones de varias palabras que se leen juntas, antes de mirar palabra por palabra. */
const EXPRESIONES: [RegExp, string][] = [
  [/ (?:q|k|ke|qe) /g, ' que '], [/ (?:buen|buenos) dias? /g, ' '], [/ buenas (?:tardes|noches) /g, ' '], [/ (?:(?:tengo|hago|hacer|va) )?una consulta /g, ' '],
  [/ (?:hasta|por|de|en|en este|este) (?:ahora|hoy en dia|el momento|momento|aca) /g, ' '], [/ hasta (?:el dia de )?hoy /g, ' '], [/ (hoy|ahora) mismo /g, ' $1 '],
  [/ (?:(?:la|una|el|un) )?(?:lista|listado) (?:de |con )?(?=(?:mis?|las?|los|materias|finales|examenes|notas) )/g, ' '],
  [/ (?:o )?algo (?:asi|tipo eso|de eso|por el estilo) /g, ' '], [/ esta? (?:es|son) /g, ' '], [/ (?:en )?esta semana /g, ' semana '],
  [/ (como|cual|cuanto) esta /g, ' $1 '], [/ esta (?=(?:pendiente|firmada|aprobada|atrasada|habilitada|disponible|bien|mal) )/g, ' '],
  [new RegExp(` (?:me )?(?:podes|podrias|puedes|podras|podrian) ${PEDIDO} `, 'g'), ' '],
  // "quiero ver mis notas", "saber qué me falta": lo que se pide es lo que sigue. "Ver el examen", "saber para rendir" y "qué tengo que saber", no.
  [new RegExp(` (?:necesito|quiero|kiero|quisiera|queria|me gustaria|ya quiero) (?:saber|ver|conocer|que me digas) ${NO_VER}`, 'g'), ' '],
  // "¿puedo ver mi examen?", "puedo ver mis exámenes": la hoja corregida, un trámite. "Puedo ver mis finales", los suyos.
  [/ (?:puedo|podria|se puede) ver (?:el|la|mi|mis|un|los|las) (?:examen|examenes|parcial|parciales|prueba|pruebas|final) (?!de )/g, ' requisito '],
  [new RegExp(`(?:^| puedo| podria| para) (?:saber|ver|conocer) (?=(?:que|cual|cuales|cuantos|cuantas|cuanto|cuando|como|en que|a que|mis?|las?|los|el|lo) )${NO_VER}`, 'g'), ' '],
  [/ (saber|ver|decime|dime|fijate|sabes) si /g, ' '],
  [/ (?:por|x|a) (?:favor|fa) /g, ' '], [/ a ver /g, ' '],
  [/ (?:por|x) ?que no puedo /g, ' noporque0 puedo '],
  // Hasta cuándo, cuándo fue, la plata, el viaje, el pase, otra carrera: nada de eso está en sus materias.
  [/ hasta (?=[a-z0-9])/g, ' requisito '], [/ cuando (?:fue|era|fueron|eran) /g, ' requisito '], [/ (?:el|un|mi|de|del|al) pase /g, ' requisito '],
  [/ cuanto (?:debo|adeudo) (?!(?:rendir|cursar|aprobar|firmar|de la carrera) )/g, ' requisito '],
  [/ (?:voy|vengo|ir|llego) (?:a|hasta|para) (?:la )?(?:facu|facultad|uni|universidad) /g, ' requisito '],
  [/ otras? (?:carreras?|facu|facultad|facultades|uni|universidad|universidades|mallas?|sede) /g, ' requisito '],
  // "no me dejan rendir": algo pasó en la Facultad; lo que dice la app no lo explica.
  [/ no me (?:dejan|deja|dejaron|permiten) /g, ' requisito '],
  [/ (?:tengo|tendria|tenga) que volver a (?:cursar|hacer|llevar) /g, ' obliga0 recursar '], [/ volver a (?:cursar|hacer|llevar) /g, ' recursar '], [/ llevar de nuevo /g, ' recursar '],
  // "tengo que rendir", "debo rendir": una obligación. "Debo el final de…" es una deuda suya y queda como `debo`.
  [/ (?:tengo|tendria|tenia) que /g, ' obliga0 '], [/ (?:debo|deberia) (?=[a-z]+(?:ar|er|ir)(?:me|lo|la|los|las)? )/g, ' obliga0 '], [/ hay que /g, ' requisito '],
  // "¿qué clases hay mañana?" son las de su horario (que mira los feriados); "¿hay clases en enero?" es del calendario.
  [/ (?:(?:que|cuales) )?(?:clases?|materias) (?:hay|ay|habra|dan) (?=(?:para )?(?:hoy|manana|pasado manana|el (?:lunes|martes|miercoles|jueves|viernes|sabado)) $)/g, ' clase '],
  [/ (?:hay|ay|habra) clases? (?=(?:para )?(?:hoy|manana|pasado manana|el (?:lunes|martes|miercoles|jueves|viernes|sabado)) $)/g, ' clase '],
  [/ (?:hay|habra|dan) clases? /g, ' requisito '], [/ clases? (?:hay|habra|dan) /g, ' requisito '],
  [/ cuando (?:es|son) las? proximas? mesas? /g, ' requisito '],
  // "¿hay finales en julio?", "los finales son en julio" preguntan por el calendario de la Facultad, no por los suyos.
  [/ (?:hay|ay|habra|va a haber) (?:algun |alguna |algunos |algunas )?(?:finales|final|examenes|examen|mesas?|parciales) (?=(?:en |este |el |proximo |durante )|$)/g, ' requisito '],
  [/(?<! mis| tus) (?:los )?(?:finales|examenes|parciales) (?:son|seran|empiezan|arrancan|terminan) /g, ' requisito '],
  // En singular es el suyo; "los próximos finales" es el periodo de la Facultad.
  [/ (?:prox|proximo|siguiente) final /g, ' proximo examen '],
  // El final de las clases o del semestre no es un examen.
  [/ (?:el|al) final (?:de |del )(?:las |los |este |esta |el |la )?(?:clases?|semestre|ano|periodo|cuatrimestre|curso|cursada|vacaciones) /g, ' requisito '],
  // "cuántos días faltan para mi examen", "cuánto falta para el final": pide la fecha.
  [/ cuant[oa]s? (?:(?:dias|semanas|meses|tiempo) )?(?:me )?(?:falta|faltan|queda|quedan) para (?:el|mi) (?:proximo )?(?:examen|final|parcial) /g, ' cuando mi examen '],
  [/ que (?:dias?|fechas?) /g, ' cuando '], [/ en (?:que momento|cuantos dias|cuanto tiempo) /g, ' cuando '], [/ a que hora /g, ' que hora '],
  [/ (?:por|x|en un|en cada|cada) (semestre|llamado|dia|ano|periodo) /g, ' requisito '],
  [/ (recibirme|graduarme) (?:de|como) (?:ingenier[oa] quimic[oa]|ingenier[oa]|bioquimic[oa]|farmaceutic[oa]|nutricionista|licenciad[oa]|quimic[oa]) /g, ' recibirme '],
  [/ (?:para )?ser (?:ingenier[oa] quimic[oa]|ingenier[oa]|bioquimic[oa]|farmaceutic[oa]|nutricionista|licenciad[oa]|quimic[oa]) /g, ' recibirme '],
  [/ (?:en )?(?:este|el) (?:semestre|ano|periodo|cuatrimestre) que viene /g, ' proximo '], [/ (?:el )?(?:proximo|siguiente) (?:semestre|ano|periodo) /g, ' proximo '],
  [/ (?:en )?(?:este|esta) (?:semestre|ano|periodo|cuatrimestre) /g, ' periodo0 '],
  [/ (?:en|para) (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre) /g, ' proximo '],
  [/ para poder /g, ' para '], [/ esta[ns]? (faltando|quedando) /g, ' $1 '],
  [/ se (desbloquea|desbloquean|habilita|habilitan|destraba|destraban|abre|abren) /g, ' $1 '],
  [/ se me (desbloquea|desbloquean|habilita|habilitan|abre|abren) /g, ' me $1 '],
  [/ (?:de|en) (?:toda )?la (?:manana|tarde|noche) /g, ' '], [/ pasado manana /g, ' dia2 '], [/ (?:para )?manana /g, ' dia1 '], [/ (?:para )?hoy /g, ' dia0 '],
  [/ o sea /g, ' '], [/ mas o menos /g, ' '],
];

type Leida = { ideas: Set<Idea>; dicha: string; sueltas: number; /** Las palabras (ya corregidas) que van antes de `dicha`. */ antes: string[]; orden: string[]; niveles?: number[]; dias: DiaPedido[]; /** Dijo "este semestre" o "este año". */ periodo?: boolean; /** Dos pedazos sin entender: no es una materia. */ partida?: boolean };

/** Lleva la pregunta a ideas. `dicha` es lo que no se entendió, si quedó todo junto (puede ser el nombre de una materia). */
function leer(texto: string): Leida | null {
  let t = ` ${sinTildes(texto).replace(/(\d)\s*(?:er|ro|do|to|mo|vo|no|°|º)(?![a-z])/g, '$1o').replace(/[^a-z0-9 ]/g, ' ').replace(/([a-z])\1{2,}/g, (todo, c: string) => (todo === 'iii' ? todo : c)).replace(/([aeou])\1(?![a-z0-9])/g, '$1').replace(/\s+/g, ' ').trim()} `;
  const r: Leida = { ideas: new Set(), dicha: '', sueltas: 0, antes: [], orden: [], dias: [] };
  // "del tercer semestre", "de 5to", "de segundo año" (dos semestres).
  t = t.replace(/ (?:de |del |en |el )*(?:(\d{1,2})o?|([a-z]+)) (semestre|nivel|ano)(?= )/g, (todo, num: string | undefined, pal: string | undefined, que: string) => {
    const n = num ? Number(num) : ORDINALES[pal ?? ''];
    if (!n || n > 12) return todo;
    r.niveles = que === 'ano' ? [2 * n - 1, 2 * n] : [n];
    return ' ';
  });
  if (!r.niveles) t = t.replace(/ (?:de|del) (?:(\d{1,2})o|([a-z]+)) $/, (todo, num: string | undefined, pal: string | undefined) => {
    const n = num ? Number(num) : ORDINALES[pal ?? ''];
    if (!n || n > 12) return todo;
    r.niveles = [n];
    return ' ';
  });
  for (let v = 0; v < 2; v++) for (const [re, por] of EXPRESIONES) t = t.replace(re, por);

  const palabras: string[] = [];
  for (const p of t.trim().split(' ').filter(Boolean)) {
    const par = !IDEAS.has(p) && !(p in DIAS) ? separar(p) : null;
    if (par) palabras.push(...par); else palabras.push(p);
  }
  if (!palabras.length || palabras.length > 24) return null;

  const tramos: string[][] = [];
  let abierto = false, enlaces: string[] = [];
  const vistas: string[] = [];
  const sumar = (c: string) => {
    const ideas = IDEAS.get(c)!;
    for (const i of ideas) r.ideas.add(i);
    if (c === 'mi' || c === 'mis') r.ideas.add('mio');
    if (!ideas.has('relleno')) r.orden.push(...ideas);
  };
  for (const p of palabras) {
    if (/^dia[012]$/.test(p)) { r.dias.push({ en: Number(p[3]) }); r.ideas.add('dia'); abierto = false; vistas.push(p); continue; }
    if (p === 'obliga0') { r.ideas.add('yo').add('obliga'); r.orden.push('obliga'); vistas.push(p); continue; }
    if (p === 'periodo0') { r.periodo = true; abierto = false; vistas.push(p); continue; }
    if (p === 'noporque0') { r.ideas.add('no').add('que'); vistas.push(p); continue; }
    let c = IDEAS.has(p) || p in DIAS ? p : corregir(p);
    if (!c && !PROTEGIDAS.has(p) && p.length > 4) c = Object.keys(DIAS).find((d) => errores(p, d, 1) <= 1) ?? null;
    // Un número, una letra suelta o "general" ("física 2", "cálculo I", "química general") es parte del nombre que venía.
    const cola = abierto && (/^(general|avanzada|oral|escrit[ao])$/.test(p) || /^\d{1,2}o?$/.test(p) || /^(i|ii|iii|iv|v)$/.test(p));
    if (c && c in DIAS) { r.dias.push({ semana: DIAS[c] }); r.ideas.add('dia'); abierto = false; vistas.push(p); continue; }
    if (!c || cola) {
      if (!abierto) { tramos.push([]); if (tramos.length === 1) r.antes = [...vistas]; abierto = true; } else tramos[tramos.length - 1].push(...enlaces);
      tramos[tramos.length - 1].push(p);
      enlaces = [];
      continue;
    }
    // "balances de masa y energía", "algoritmia para ingeniería": los enlaces no cortan el nombre, si después sigue.
    if (abierto && /^(de|del|la|las|el|los|y|e|o|a|al|en|por|para|mas)$/.test(c)) { enlaces.push(c); continue; }
    for (const x of enlaces) sumar(x);
    sumar(c);
    abierto = false; enlaces = []; vistas.push(c);
  }
  for (const x of enlaces) sumar(x);
  r.partida = tramos.length > 1;
  r.dicha = (tramos[0] ?? []).join(' ');
  r.sueltas = tramos[0]?.length ?? 0;
  return r;
}

const LIBRES: Idea[] = ['relleno', 'yo', 'mio', 'me', 'que', 'todo', 'llevar'];
/** Las ideas están todas entre las que se permiten (más las que no cambian nada). */
function encaja(ideas: Set<Idea>, permite: Idea[]): boolean {
  for (const i of ideas) if (!(i === 'deuda' && permite.includes('pendiente')) && !LIBRES.includes(i) && !permite.includes(i)) return false;
  return true;
}

/** "me" habla de la persona solo con algunas ideas: "me falta" sí, "me dan la nota" no alcanza. */
const hablaDeSi = (ideas: Set<Idea>) => ideas.has('yo') || (ideas.has('me') && (['falta', 'toca', 'habilitar', 'poder', 'sacar', 'recibir', 'promedio', 'aplazo', 'pendiente'] as Idea[]).some((i) => ideas.has(i)));

/** "¿Qué llevo al examen?", "¿qué tengo que llevar para rendir?": son cosas, no materias. "Cuántos finales llevo" cuenta lo hecho. */
const llevaCosas = (ideas: Set<Idea>) => ideas.has('llevar') && !ideas.has('hecho') && (['rendir', 'final', 'examen', 'parcial', 'dar'] as Idea[]).some((i) => ideas.has(i));
/** Tener una deuda, a secas, es plata; "deudas de materias" o "de finales", no. */
const debePlata = (ideas: Set<Idea>) => ideas.has('deuda') && !(['materia', 'rendir', 'final', 'examen'] as Idea[]).some((i) => ideas.has(i));

/** Lo que se guarda sin saber de qué semestre es: "las que aprobé este año" no se puede separar. */
const SIN_FECHA = new Set<TipoIntencion>(['materias_pendientes', 'aprobadas', 'firmadas', 'notas', 'promedio', 'avance', 'aplazos', 'optativas']);

/** La pregunta sin materia puntual. */
function deLaCarrera({ ideas, orden, niveles, dias, periodo }: Leida): Intencion | null {
  const h = (...x: Idea[]) => x.some((i) => ideas.has(i));
  const solo = (...x: Idea[]) => encaja(ideas, x);
  const yo = hablaDeSi(ideas), que = ideas.has('que');
  const examen = h('final', 'examen');
  /** Un filtro que esa respuesta no sabe aplicar no se calla: o la respuesta lo dice, o no se contesta. */
  const con = (tipo: TipoIntencion): Intencion | null => {
    const deAgenda = tipo === 'clases' || tipo === 'proximo_examen';
    if (deAgenda ? niveles != null : dias.length > 0) return null;
    if (tipo === 'semestre' && niveles) return null;
    return { tipo, ...(niveles ? { niveles } : {}), ...(dias.length ? { dias } : {}), ...(periodo && SIN_FECHA.has(tipo) ? { sinPeriodo: true } : {}) };
  };

  // Una obligación solo es personal si pide la lista: "¿qué finales tengo que rendir?". Con un "cuántas", un "para…" o un "todos" es la regla.
  if (h('obliga')) {
    if (!(que || h('recursar')) || h('todo', 'cuanto', 'cuando')) return null;
    if (h('recursar')) return solo('obliga', 'recursar', 'materia') ? con('recursar') : null;
    if (h('rendir', 'dar') && solo('obliga', 'rendir', 'dar', 'final', 'examen', 'materia', 'proximo')) return con('finales_pendientes');
    return h('materia') && h('cursar', 'aprobar', 'hacer') && solo('obliga', 'materia', 'cursar', 'aprobar', 'hacer', 'recibir', 'para') && (!h('para') || h('recibir')) ? con('materias_pendientes') : null;
  }
  if (h('supuesto')) return null;
  // "¿qué exámenes necesito rendir?": la lista. Con un "para…" o un "cuánto" es la regla.
  if (h('necesito')) return que && h('rendir') && solo('necesito', 'rendir', 'final', 'examen', 'materia') && h('final', 'examen', 'materia') ? con('finales_pendientes') : null;
  // "sin": solo "firmadas sin rendir" y "sin firmar"; "¿qué puedo rendir sin firma?" es la regla.
  const sinHacer = h('sin') && h('tener', 'hecho', 'falta') && !h('poder') && h('firmar', 'rendir', 'final');
  if (h('sin') && !sinHacer) return null;
  // "no firmé", "no aprobé", "no tengo firmadas": lo que no hizo es lo que le falta.
  const noHizo = h('no') && h('hecho') && !h('poder');
  if (h('no') && !noHizo) return null;
  const falta = h('falta', 'pendiente', 'deber') || noHizo || sinHacer;
  const mia = yo || h('pendiente');

  if (h('dia', 'clase')) {
    // "clases hoy", "horario de mañana": sin verbo, pide las suyas. "¿Hay clases hoy?" es de la Facultad.
    if (h('clase') && dias.length && !que && orden.every((i) => i === 'clase')) return con('clases');
    if (yo && examen && solo('dia', 'final', 'examen', 'tener', 'cuando', 'clase', 'rendir', 'toca', 'parcial', 'costumbre')) return con('proximo_examen');
    if (yo && h('dia') && solo('dia', 'clase', 'tener', 'toca', 'materia', 'cuanto', 'cuando', 'cursar', 'estar') && h('clase', 'tener', 'toca', 'materia')) return con('clases');
    if (yo && h('clase') && que && solo('clase', 'tener', 'toca')) return niveles ? null : { tipo: 'clases', dias: [{ en: 0 }] };
    return yo && h('rendir', 'parcial') && solo('dia', 'rendir', 'parcial', 'tener', 'cuando', 'costumbre') ? con('proximo_examen') : null;
  }
  if (h('promedio')) return yo && (h('tener', 'cursar', 'dar', 'estar') || ideas.has('mio')) && solo('promedio', 'cuanto', 'tener', 'como', 'estar', 'carrera', 'cursar', 'dar') ? con('promedio') : null;
  if (h('aplazo')) return yo && (h('tener', 'cursar', 'hecho') || ideas.has('mio')) && solo('aplazo', 'cuanto', 'tener', 'materia', 'veces', 'final', 'cursar', 'hecho') ? con('aplazos') : null;
  if (h('recursar')) return yo && h('tener', 'toca') && solo('recursar', 'materia', 'tener', 'toca', 'cuanto') ? con('recursar') : null;
  if (h('optativa')) {
    if (!yo || !solo('optativa', 'falta', 'pendiente', 'deber', 'cuanto', 'cursar', 'hacer', 'poder', 'aprobar', 'tener', 'materia', 'no', 'recibir', 'habilitar', 'hecho', 'para')) return null;
    // "¿qué optativas puedo hacer?" son las suyas; "¿cuántas puedo hacer?" es la regla.
    return falta || h('hecho', 'tener') || h('cursar') && !h('poder') || (h('poder', 'habilitar') && que && !h('cuanto', 'para')) || ideas.has('mio') ? con('optativas') : null;
  }
  if (h('nota', 'sacar')) return h('nota') && yo && (h('tener', 'hecho') || ideas.has('mio')) && solo('nota', 'sacar', 'tener', 'materia', 'aprobar', 'hecho') ? con('notas') : null;
  if (h('semestre')) return yo && h('estar') && que && solo('semestre', 'estar', 'carrera') ? con('semestre') : null;

  // Exámenes con fecha: "mi próximo examen", "cuándo rindo", "qué exámenes tengo".
  if ((examen || h('parcial', 'rendir')) && h('proximo', 'cuando', 'semana', 'parcial') && !h('poder') && !(h('deber') && !h('cuando', 'semana', 'parcial'))) {
    const quien = (yo && (ideas.has('mio') || h('tener', 'toca', 'falta', 'costumbre', 'proximo'))) || (h('proximo') && (!h('cuando') || h('examen', 'parcial')));
    return quien && solo('proximo', 'cuando', 'semana', 'final', 'examen', 'parcial', 'rendir', 'dar', 'tener', 'toca', 'falta', 'cuanto', 'para', 'pendiente', 'costumbre') ? con('proximo_examen') : null;
  }
  if (h('costumbre')) return null; // "qué llevo cuando rindo"
  if (ideas.has('examen') && (h('tener') || ideas.has('mio')) && !falta && !h('rendir', 'poder', 'materia', 'firmar', 'aprobar')) return solo('examen', 'tener', 'cuanto') ? con('proximo_examen') : null;

  if (mia && (h('rendir', 'final', 'examen', 'intento') || (h('dar') && h('materia')))) {
    if (!solo('rendir', 'final', 'examen', 'dar', 'intento', 'materia', 'falta', 'pendiente', 'deber', 'tener', 'cuanto', 'toca', 'firmar', 'aprobar', 'hecho', 'sin', 'no', 'para', 'poder', 'habilitar', 'hacer', 'carrera', 'proximo')) return null;
    if (falta && !h('poder')) return con('finales_pendientes');
    // "¿qué finales puedo rendir?", pero no "¿cuántos puedo rendir?" ni "¿en qué llamado puedo rendir?" (eso es del reglamento).
    if (h('poder', 'habilitar')) return que && h('materia', 'final', 'examen') && solo('poder', 'habilitar', 'rendir', 'dar', 'final', 'examen', 'materia') ? con('finales_pendientes') : null;
    if (h('aprobar', 'hecho')) return h('materia', 'final') && h('hecho') && !h('rendir', 'dar', 'intento', 'para') ? con('aprobadas') : null;
    // "mis finales", "¿qué finales tengo?", "¿qué materias tengo para rendir?". Los intentos que da la regla no son suyos.
    return !h('intento', 'cuanto') && (ideas.has('mio') || (que && h('tener', 'toca'))) ? con('finales_pendientes') : null;
  }
  if (falta && mia && h('firmar')) return solo('firmar', 'materia', 'falta', 'pendiente', 'deber', 'no', 'sin', 'cuanto', 'tener', 'hecho') ? con('por_firmar') : null;
  if (yo && que && h('tener') && h('para') && h('cursar') && h('materia') && !h('habilitar')) return solo('tener', 'para', 'cursar', 'materia', 'proximo') ? con('puedo_cursar') : null;
  if (h('poder', 'habilitar')) return yo && que && h('materia', 'cursar') && solo('poder', 'habilitar', 'materia', 'cursar', 'hacer', 'anotar', 'proximo', 'tener', 'para') && (!h('para') || h('habilitar')) ? con('puedo_cursar') : null;
  if (falta && mia) {
    const de = h('materia', 'cursar', 'aprobar', 'recibir', 'terminar', 'carrera') || (h('falta') && (h('cuanto') || que));
    return de && solo('materia', 'falta', 'pendiente', 'deber', 'no', 'cuanto', 'cursar', 'hacer', 'aprobar', 'hecho', 'recibir', 'terminar', 'carrera', 'para', 'tener') && (!h('para') || h('recibir', 'terminar', 'cursar', 'aprobar', 'hacer')) ? con('materias_pendientes') : null;
  }
  if (!yo) return h('avance') && h('cuanto') && solo('avance', 'cuanto', 'carrera') ? con('avance') : null; // "cuánto avancé", sin tilde
  if (h('avance', 'porcentaje', 'bien')) return solo('avance', 'porcentaje', 'bien', 'cuanto', 'tener', 'estar', 'carrera', 'como', 'cursar', 'aprobar', 'hecho') ? con('avance') : null;
  if (h('como')) return h('estar') && solo('como', 'estar', 'carrera', 'materia') ? con('avance') : null;
  if (niveles && h('cuanto') && h('cursar') && !h('materia')) return solo('cuanto', 'cursar', 'hecho', 'hacer') ? con('avance') : null; // "cuánto llevo de segundo año"
  if (h('cuanto') && h('carrera')) return h('cursar', 'hecho') && solo('cuanto', 'carrera', 'cursar', 'tener', 'aprobar', 'hacer', 'hecho') ? con('avance') : null;
  if (h('aprobar')) return h('hecho') && solo('aprobar', 'materia', 'cuanto', 'tener', 'cursar', 'carrera', 'hecho') ? con('aprobadas') : null;
  if (h('firmar')) return (h('hecho', 'tener') || ideas.has('mio')) && solo('firmar', 'materia', 'cuanto', 'tener', 'cursar', 'hecho') ? con('firmadas') : null;
  if (h('cursar', 'hacer')) return orden.includes('yo') && h('materia', 'cursar') && !h('para', 'hecho') && solo('cursar', 'hacer', 'materia', 'cuanto', 'estar', 'tener') ? con('materias_cursando') : null;
  // "¿cuántas materias tengo?": ¿las que cursa o las que ya hizo? El avance dice las dos.
  if (h('materia') && h('cuanto') && h('tener')) return solo('materia', 'cuanto', 'tener') ? con('avance') : null;
  // "mis materias", "qué materias tengo", "en qué materias estoy".
  if (h('materia')) return (ideas.has('mio') || h('tener', 'estar')) && solo('materia', 'cuanto', 'tener', 'estar') ? con('materias_cursando') : null;
  return null;
}

/** Lo que va antes del nombre dice si es el nombre de lo que rinde o cursa: "rendir con celular", "cursar y trabajar" o "materias de nutrición" no lo son. */
const NO_ES_OBJETO = new Set(['con', 'y', 'e', 'o', 'por', 'x', 'en', 'a', 'al', 'sin', 'mi', 'mis', 'materias', 'unas', 'una', 'otra', 'otras', 'otro']);

/** La pregunta nombra algo que puede ser una materia. */
function deUnaMateria(l: Leida): Intencion | null {
  const { ideas, orden, dicha, antes } = l;
  const h = (...x: Idea[]) => x.some((i) => ideas.has(i));
  const solo = (...x: Idea[]) => encaja(ideas, x);
  const m = (accion: AccionMateria): Intencion => ({ tipo: 'materia', accion, dicha });
  const [penultima, ultima] = antes.slice(-2).length === 2 ? antes.slice(-2) : [undefined, antes[antes.length - 1]];
  const conAlgo = ultima === 'con';
  const objeto = !NO_ES_OBJETO.has(ultima ?? '') && !(ultima === 'de' && NO_ES_OBJETO.has(penultima ?? '')) && !(ultima === 'la' && penultima === 'a');
  const rendir = h('rendir', 'final', 'examen', 'dar');
  // "saqué 2 en Física I" cuenta algo, no lo pregunta.
  if (/^\d/.test(dicha) || (h('sin', 'obliga') && !h('para'))) return null;
  if (h('cuando')) return objeto && h('rendir', 'final', 'examen', 'parcial') && solo('cuando', 'rendir', 'final', 'examen', 'parcial', 'proximo', 'toca', 'tener', 'costumbre') ? m('cuando') : null;
  // "si apruebo Física II, ¿qué puedo cursar?", "¿qué se abre si firmo Física II?"
  if (h('si', 'supuesto')) return objeto && h('aprobar', 'firmar') && h('poder', 'habilitar') && ideas.has('que') && solo('si', 'supuesto', 'aprobar', 'firmar', 'poder', 'habilitar', 'cursar', 'materia', 'hacer') ? m('habilita') : null;
  if (h('habilitar') && ideas.has('que') && !h('cursar', 'rendir', 'poder')) return (objeto || conAlgo) && solo('habilitar', 'materia') ? m('habilita') : null;
  if (l.niveles || l.dias.length || !hablaDeSi(ideas)) return null;
  // "este semestre" no cambia si la puede cursar o rendir; la nota y si la aprobó no se guardan con fecha.
  if (l.periodo && !h('poder', 'para', 'intento') && !(h('falta', 'tener') && rendir)) return null;
  // "¿cuánto necesito en el final para aprobar?" pide el puntaje.
  if (h('cuanto') && h('necesito', 'obliga')) return null;
  if (h('sacar', 'nota')) return h('hecho', 'tener') || ideas.has('mio') ? (solo('sacar', 'nota', 'cuanto', 'tener', 'hecho', 'aprobar') ? m('nota') : null) : null;
  // "qué me falta para cursar X", "qué necesito para rendir X", "por qué no puedo cursar X".
  if ((h('falta', 'necesito', 'deber', 'obliga') && h('para')) || (h('no') && h('poder'))) {
    if (!objeto || !solo('falta', 'necesito', 'deber', 'obliga', 'para', 'no', 'poder', 'cursar', 'rendir', 'dar', 'final', 'examen', 'materia', 'hacer', 'aprobar', 'intento', 'cuanto', 'firmar')) return null;
    if (h('intento')) return m('finales');
    return rendir ? m('requisitos_rendir') : h('cursar', 'hacer') ? m('requisitos_cursar') : null;
  }
  if (h('falta', 'tener') && h('cuanto') && h('final', 'intento')) return solo('falta', 'tener', 'cuanto', 'final', 'intento', 'rendir', 'para') ? m('finales') : null;
  if (h('poder', 'habilitar')) {
    if (!objeto || h('cuanto', 'no') || !solo('poder', 'habilitar', 'rendir', 'dar', 'final', 'examen', 'cursar', 'hacer', 'para', 'proximo', 'estar', 'materia')) return null;
    return rendir ? m('rendir') : h('cursar', 'hacer') ? m('cursar') : null;
  }
  if (h('cuanto')) return h('aprobar') && h('hecho') && solo('cuanto', 'aprobar', 'final', 'hecho') ? m('nota') : null;
  if (h('como')) return h('estar') && solo('como', 'estar', 'materia') ? m('estado') : null;
  if (h('aprobar', 'firmar') && h('hecho') && !h('falta', 'deber')) return objeto && orden.includes('yo') && solo('aprobar', 'firmar', 'hecho', 'tener', 'materia', 'final', 'no') && !ideas.has('mio') ? m('estado') : null;
  if (h('falta', 'deber') && rendir) return objeto && solo('falta', 'deber', 'rendir', 'final', 'examen', 'dar') ? m('rendir') : null;
  return null;
}

/** Qué pregunta de su carrera, o null si no es sobre ella (o no hay seguridad). */
export function entender(texto: string): Intencion | null {
  const l = leer(texto);
  if (!l || l.partida || l.ideas.has('general') || llevaCosas(l.ideas) || debePlata(l.ideas)) return null;
  // "cuántos finales llevo aprobados" es "cuántos tengo aprobados".
  if (l.ideas.has('llevar') && l.ideas.has('hecho')) { l.ideas.delete('cursar'); l.ideas.add('tener'); }
  if (!l.dicha) return l.ideas.has('si') ? null : deLaCarrera(l);
  // Una palabra que no se conoce puede cambiar toda la pregunta ("cuántos puntos me faltan"): o es una materia, o no se adivina.
  return deUnaMateria(l);
}

const PENDIENTES: TipoIntencion[] = ['finales_pendientes', 'materias_pendientes', 'por_firmar', 'optativas'];

/**
 * Una repregunta sobre lo mismo: "¿y para cursar?" después de "¿qué me falta rendir?", "¿y las aprobadas?" o "¿y Física II?"
 * después de "¿puedo rendir Física I?". Lo nuevo manda: si trae otra acción, es esa. Null si no alcanza para saberlo.
 */
export function entenderRepregunta(previa: Intencion | null, texto: string): Intencion | null {
  if (!previa) return null;
  if (!/^[\s¿¡]*(y|e|pero|ah)\b/i.test(texto)) {
    // Contesta con el nombre solo ("Física II") a "¿de cuál materia?".
    const sola = previa.tipo === 'materia' ? leer(texto) : null;
    return previa.tipo === 'materia' && sola?.dicha && !sola.partida && encaja(sola.ideas, []) ? { ...previa, dicha: sola.dicha } : null;
  }
  const directa = entender(texto);
  // "¿y cuándo la rindo?" después de hablar de una materia es por esa, no por el próximo examen de la agenda.
  if (directa?.tipo === 'proximo_examen' && previa.tipo === 'materia' && !directa.dias && !leer(texto)?.ideas.has('proximo')) return { ...previa, accion: 'cuando' };
  // "¿y qué nota saqué?" es la de esa materia; "¿y mis notas?", todas.
  if (directa?.tipo === 'notas' && previa.tipo === 'materia' && !directa.niveles && leer(texto)?.ideas.has('sacar')) return { ...previa, accion: 'nota' };
  if (directa) return directa;
  const l = leer(texto);
  if (!l || l.partida || l.ideas.has('general') || l.ideas.has('si')) return null;
  const h = (...x: Idea[]) => x.some((i) => l.ideas.has(i));
  if (l.dicha) {
    if (previa.tipo !== 'materia') return null;
    if (encaja(l.ideas, [])) return { ...previa, dicha: l.dicha };
    if (!encaja(l.ideas, ['final', 'rendir', 'cursar', 'para'])) return null;
    const rendir = h('rendir', 'final');
    if (rendir && h('cursar')) return null;
    const pide = previa.accion.startsWith('requisitos_');
    // "¿y el final de Física II?" después de "¿cuándo rindo Física I?" sigue preguntando cuándo.
    if (rendir && ['rendir', 'cuando', 'finales'].includes(previa.accion)) return { ...previa, dicha: l.dicha };
    return { tipo: 'materia', dicha: l.dicha, accion: rendir ? (pide ? 'requisitos_rendir' : 'rendir') : pide ? 'requisitos_cursar' : 'cursar' };
  }
  if (previa.tipo === 'materia') {
    // "¿puedo cursar Física II?" y después "¿y rendirla?": la misma materia, con la otra acción.
    if (!encaja(l.ideas, ['rendir', 'cursar', 'para', 'poder', 'esa', 'materia']) || h('rendir') === h('cursar') || l.niveles || l.dias.length) return null;
    const pide = previa.accion.startsWith('requisitos_');
    return { ...previa, accion: h('rendir') ? (pide ? 'requisitos_rendir' : 'rendir') : pide ? 'requisitos_cursar' : 'cursar' };
  }
  // "¿y las aprobadas?": lo que ya hizo, no lo que le falta.
  if (h('hecho') && !h('no', 'sin', 'falta')) {
    l.ideas.add('yo').add('tener');
    return deLaCarrera(l);
  }
  // "¿qué clases tengo hoy?" y después "¿y mañana?".
  if ((previa.tipo === 'clases' || previa.tipo === 'proximo_examen') && l.dias.length && encaja(l.ideas, ['dia'])) return { tipo: previa.tipo, dias: l.dias };
  if (!PENDIENTES.includes(previa.tipo)) return null;
  if (l.niveles && encaja(l.ideas, [])) return { ...previa, niveles: l.niveles };
  if (l.periodo || l.dias.length) return null;
  if (!h('rendir', 'cursar', 'firmar', 'aprobar', 'final', 'examen', 'materia', 'optativa', 'recibir') || !encaja(l.ideas, ['falta', 'rendir', 'cursar', 'firmar', 'aprobar', 'final', 'examen', 'materia', 'optativa', 'recibir', 'para'])) return null;
  l.ideas.add('yo').add('falta').delete('para');
  const c = deLaCarrera(l);
  return c && PENDIENTES.includes(c.tipo as TipoIntencion) ? c : null;
}

/** ¿Habla de su cursada aunque no se haya entendido del todo? Para ofrecerle adónde mirar en vez de un "no encontré" seco. */
export function rondaLaCarrera(texto: string): boolean {
  const l = leer(texto);
  if (!l) return false;
  const h = (...x: Idea[]) => x.some((i) => l.ideas.has(i));
  return (hablaDeSi(l.ideas) || h('pendiente')) && h('rendir', 'final', 'examen', 'materia', 'cursar', 'firmar', 'aprobar', 'nota', 'promedio', 'recibir', 'aplazo', 'optativa');
}

/* ------------------------------------------------------------------ */
/* El nombre de una materia, como lo escribe un estudiante             */
/* ------------------------------------------------------------------ */

const ROMANOS: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6' };
const VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'para', 'con']);
const APODOS: Record<string, string> = { qca: 'quimica', quimi: 'quimica', mate: 'matematica', feno: 'fenomenos', fenom: 'fenomenos', micro: 'microbiologia', ope: 'operaciones', operaciones: 'operaciones', bio: 'biologia', termo: 'termodinamica', fisico: 'fisicoquimica', fq: 'fisicoquimica', resis: 'resistencia', ing: 'ingenieria', labo: 'laboratorio', lab: 'laboratorio', tfg: 'trabajo grado', tesis: 'trabajo grado', mic: 'metodologia investigacion cientifica' };

const partir = (t: string) =>
  sinTildes(t).replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)o\b/g, '$1').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((p) => p && !VACIAS.has(p)).map((p) => ROMANOS[p] ?? p);
const esNumero = (p: string) => /^\d+$/.test(p);

/** Palabras de todos los días que empiezan nombres de materias: "cursar y trabajar" no es Trabajo de Grado. Solas no nombran a ninguna, salvo que sean el nombre completo. */
const DE_TODOS_LOS_DIAS = new Set('administracion alimentacion alimentos animales auditoria banco calidad ciencia ciencias competencias computacion comunicacion conservacion control cultura direccion diseno educacion envases evaluacion expresion flujo gestion habilidades herramientas higiene innovacion inteligencia introduccion laboratorio legislacion metodologia metodos monitoreo pasantia plan politicas practica primeros procesos produccion proyecto recursos redaccion salud saneamiento seguridad seminario sistema sociologia tecnica tecnicas tecnologia terapia topicos trabajo transferencia'.split(' '));
/** Palabras que no van primeras en el nombre pero alcanzan para nombrarla: "reactores", "orgánica" (el "Química" se suele callar). */
const ALCANZAN = new Set(['reactores', 'polimeros', 'resistencia', 'organica', 'inorganica', 'analitica']);

/**
 * Las materias del plan que pueden ser lo que escribió ("calculo 2", "termo 1", "quimica org"). Vacío si ninguna;
 * más de una si no alcanza para elegir ("fenómenos" → I, II y III) o si nombró varias ("física 1 y 2").
 * Si nombró varias y alguna no se reconoce, vacío: contestar solo por las otras parecería la respuesta completa.
 */
export function buscarMateria<T extends { nombre: string }>(dicha: string, materias: T[]): T[] {
  const numeros = partir(dicha).filter(esNumero);
  if (numeros.length < 2) {
    const entera = buscarUna(dicha, materias);
    if (entera.length) return entera;
  }
  const pedazos: string[] = [];
  let letras = '';
  for (const parte of dicha.split(/ (?:y|e|o) /)) {
    const propias = partir(parte), nums = propias.filter(esNumero), nombre = propias.filter((p) => !esNumero(p)).join(' ');
    if (nombre) letras = nombre;
    pedazos.push(...(nums.length ? nums.map((n) => `${letras} ${n}`) : [letras]));
  }
  if (pedazos.length < 2) return [];
  const halladas = pedazos.map((p) => buscarUna(p, materias));
  return halladas.every((x) => x.length) ? materias.filter((m) => halladas.some((x) => x.includes(m))) : [];
}

function buscarUna<T extends { nombre: string }>(dicha: string, materias: T[]): T[] {
  const buscadas = partir(dicha);
  const letras = buscadas.filter((p) => !esNumero(p));
  const numero = buscadas.find(esNumero) ?? null;
  if (!letras.length || !letras.some((p) => p.length >= 2)) return [];
  /** Qué tan lejos está lo escrito de una palabra del nombre: 0 igual, 0,1 apodo o comienzo, más si hay errores; null si no es. */
  const lejos = (p: string, n: string): number | null => {
    if (p === n) return 0;
    if ((p.length >= 3 && n.startsWith(p)) || (APODOS[p] ?? '').split(' ').includes(n)) return 0.1;
    const tope = PALABRAS_REALES.has(p) ? 0 : topeNombre(p.length);
    const e = tope ? errores(p, n, tope) : Infinity;
    return e <= tope ? e : null;
  };
  const calza = (p: string, n: string) => lejos(p, n) != null;
  const apodo = letras.length === 1 && letras[0] in APODOS;
  let puntos: { m: T; exacta: boolean; numeroOk: boolean; lejos: number; desdeElPrincipio: boolean }[] = [];
  for (const m of materias) {
    const partes = partir(m.nombre), nombres = partes.filter((p) => !esNumero(p)), n = partes.find(esNumero) ?? null;
    // Todo lo que escribió tiene que estar en el nombre.
    if (!nombres.length || !letras.every((p) => nombres.some((x) => calza(p, x)))) continue;
    // "química orgánica 1" en un plan que tiene una sola Química Orgánica, sin número.
    if (numero != null && n !== numero && !(numero === '1' && n == null)) continue;
    // "analítica 2": el "Química" del principio se suele callar.
    const propios = nombres[0] === 'quimica' && ALCANZAN.has(nombres[1]) ? nombres.slice(1) : nombres;
    const exacta = propios.every((x) => letras.some((p) => calza(p, x)));
    const desdeElPrincipio = [nombres[0], propios[0]].some((x) => letras.some((p) => calza(p, x)));
    // Una sola palabra: tiene que ser con la que se la nombra. "celular" no es Biología Celular ni "oral", Comunicación Oral y Escrita.
    if (letras.length === 1 && !exacta && !apodo) {
      const cual = nombres.find((x) => calza(letras[0], x))!;
      if (DE_TODOS_LOS_DIAS.has(cual) || !(desdeElPrincipio || ALCANZAN.has(cual))) continue;
    }
    puntos.push({ m, desdeElPrincipio, exacta, numeroOk: n === numero, lejos: letras.reduce((s, p) => s + Math.min(...nombres.map((x) => lejos(p, x) ?? Infinity)), 0) });
  }
  // "reactores" alcanza para "Diseño de Reactores" porque hay una sola; "industrial" está en varias y no nombra a ninguna.
  const delPrincipio = puntos.filter((p) => p.desdeElPrincipio);
  if (delPrincipio.length) puntos = delPrincipio;
  else if (letras.length < 2 && puntos.length > 1) return [];
  if (!puntos.length) return [];
  // Primero lo mejor escrito: "química orgánica" no es también "Química Inorgánica" con un error.
  const minimo = Math.min(...puntos.map((p) => p.lejos));
  const cerca = puntos.filter((p) => p.lejos <= minimo + 0.3);
  const mejores = cerca.filter((p) => p.exacta && p.numeroOk);
  if (mejores.length) return mejores.map((p) => p.m);
  const exactas = cerca.filter((p) => p.exacta);
  return (exactas.length ? exactas : cerca).map((p) => p.m);
}

/** Lo que usa la pantalla: primero como repregunta ("¿y qué nota saqué?" es la de la materia de recién), y si no, sola. */
export const entenderEnCharla = (previa: Intencion | null, texto: string): Intencion | null => entenderRepregunta(previa, texto) ?? entender(texto) ?? fraseEntera(texto);

/** Frases enteras sobre lo propio que palabra por palabra no se entienden. Se contestan acá con sus datos: antes iban a la IA con un resumen de sus notas. */
const FRASES_ENTERAS: [RegExp, TipoIntencion][] = [
  [/^mi promedio( actual)? academico( actual)?$/, 'promedio'],
  [/^mi (avance|progreso|situacion)( actual)? academic[oa]( actual)?$/, 'avance'],
  [/^que optativas (tengo que (rendir|cursar)|me (faltan|quedan))( para recibirme| para terminar la carrera)?$/, 'optativas'],
  [/^que finales tengo que cursar$/, 'finales_pendientes'],
  [/^que materias tengo que (rendir|cursar) (para recibirme|para terminar la carrera)$/, 'materias_pendientes'],
];
const FRASES_CON_MATERIA: [RegExp, AccionMateria][] = [
  [/^(?:cuando|desde cuando) puedo rendir (?:el final de )?(.+)$/, 'requisitos_rendir'],
  // "¿debo…?" pregunta por una obligación: se contesta qué le falta, no "sí".
  [/^debo rendir (.+)$/, 'requisitos_rendir'], [/^debo cursar (.+)$/, 'requisitos_cursar'], [/^(?:puedo|podria|debo) firmar (.+)$/, 'estado'],
];
function fraseEntera(texto: string): Intencion | null {
  const t = sinTildes(texto).replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(?:(?:hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|che|curie|por favor|disculpa|una consulta|una pregunta) )+/, '')
    .replace(/^(?:cual es|cuales son|como es|como esta|mostrame|decime|quiero ver|quiero saber|ver) /, '');
  const entera = FRASES_ENTERAS.find(([r]) => r.test(t));
  if (entera) return { tipo: entera[1] };
  // Firmar la tesis o la pasantía puede ser un trámite: va a los textos.
  if (/ firmar .*\b(?:tesis|pasantias?|convenio|trabajo (?:final )?de grado)\b/.test(` ${t}`)) return null;
  // Rendir con un mes ("cuándo puedo rendir Física II en febrero") pide la fecha: las de su agenda y las publicadas. Cursar y firmar no tienen fechas ahí.
  const conMes = / (?:en|para) (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)$/.test(t);
  for (const [r, accion] of FRASES_CON_MATERIA) {
    // Lo que sigue tiene que leerse como el nombre de una materia: "debo firmar la lista de Física I" no lo es.
    const dicha = r.exec(t)?.[1], leida = dicha ? entender(`puedo rendir ${dicha}`) : null;
    if (leida?.tipo === 'materia' && leida.accion === 'rendir') return { ...leida, accion: conMes && accion === 'requisitos_rendir' ? 'cuando' : accion };
  }
  return null;
}
