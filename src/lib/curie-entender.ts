/**
 * Curie entiende preguntas sobre la situación propia ("qué examen me falta rendir") por las IDEAS que nombran
 * y no por frases enteras: cada palabra se lleva a una idea (rendir, faltar, firmar, materia…), se toleran errores
 * de tipeo y se decide con las ideas que quedaron. Puro: no lee datos ni manda nada; lo que sale de acá se
 * contesta en el celular (ver curie-respuestas.ts).
 *
 * Regla de seguridad: TODAS las palabras de la pregunta tienen que entenderse. Si queda una que no se conoce, o una
 * que es de reglamento ("si", "pasa", "inscripción", "mínimo"…), no se adivina: la pregunta sigue a los textos del CEQ.
 */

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
  | { tipo: TipoIntencion; niveles?: number[]; dias?: DiaPedido[] }
  /** `dicha`: lo que la persona escribió como nombre de la materia; falta confirmarlo contra su plan (buscarMateria). */
  | { tipo: 'materia'; accion: AccionMateria; dicha: string };

/** Ideas. `yo` marca que habla de sí misma; `general` corta: es una pregunta de reglamento. */
type Idea =
  | 'relleno' | 'que' | 'cuanto' | 'cuando' | 'como' | 'yo' | 'mio' | 'tener' | 'estar' | 'deber' | 'falta' | 'pendiente' | 'no' | 'sin' | 'si'
  | 'rendir' | 'dar' | 'final' | 'examen' | 'parcial' | 'intento' | 'materia' | 'cursar' | 'hacer' | 'anotar' | 'firmar' | 'aprobar' | 'nota' | 'sacar' | 'promedio'
  | 'recibir' | 'terminar' | 'carrera' | 'avance' | 'bien' | 'porcentaje' | 'semestre' | 'proximo' | 'semana' | 'dia' | 'clase' | 'toca' | 'poder' | 'habilitar'
  | 'necesito' | 'para' | 'optativa' | 'aplazo' | 'veces' | 'recursar' | 'nivel' | 'general';

const LEXICO: [string, ...Idea[]][] = [
  // Palabras que no cambian la pregunta.
  ['hola buenas buenos buen tardes noches dias che curie pasteur oye ey hey favor porfa porfis porfavor plis gracias disculpa perdon consulta amiga amigo bo loco', 'relleno'],
  ['el la los las lo un una unos unas del de al a en por x con o y e u ya ahora actualmente actual actuales todavia aun hasta momento mismo nomas pues entonces tambien asi algo alguna algun alguno algunas algunos ninguna ningun todo toda todos todas ais tipo eso esto esa ese esos esas este esta estos es son era fue seria hay sea total general lista listado igual tanto otra otro otras otros mas solo cosa cosas etc jaja jajaja jeje ah eh bueno ok dale mira', 'relleno'],
  ['decime dime contame mostrame muestrame pasame listame avisame saber ver conocer fijate sabes sabe sabras quiero kiero quisiera queria gustaria digas tan', 'relleno'],
  // Cómo pregunta.
  ['que cual cuales q k ke qe cuales qué', 'que'],
  ['cuanto cuantos cuanta cuantas cto ctos cuant', 'cuanto'],
  ['cuando cuándo cdo kuando', 'cuando'],
  ['como komo', 'como'],
  ['me m yo mi mis', 'yo'],
  ['tengo', 'yo', 'tener'], ['tener', 'tener'],
  ['estoy ando voy soy vengo', 'yo', 'estar'], ['esta estan va', 'estar'],
  ['debo adeudo', 'yo', 'deber'], ['arrastro', 'yo', 'pendiente'],
  ['falta faltan falte falten faltaria faltarian faltaba queda quedan quedaria quedarian quede queden quedaron quedo keda kedan resta restan restaria', 'falta'],
  ['pendiente pendientes atrasada atrasadas atrasado atrasados deuda deudas', 'pendiente'],
  ['no', 'no'], ['sin', 'sin'], ['si', 'si'],
  // De qué habla.
  ['rendir rendirlo rendirla rendirme rendirlos rendirlas rendida rendidas', 'rendir'], ['rindo rendi', 'yo', 'rendir'],
  ['dar da darlo darla', 'dar'], ['doy', 'yo', 'dar'],
  ['final finales', 'final'], ['examen examenes exam evaluaciones mesa mesas prueba pruebas', 'examen'], ['parcial parciales', 'parcial'],
  ['oportunidad oportunidades intento intentos chance chances llamado llamados', 'intento'],
  ['materia materias mates asignatura asignaturas ramo ramos', 'materia'],
  ['cursar cursarla cursarlas cursada cursadas llevar llevarla llevarlas tomar', 'cursar'], ['curso cursando llevo llevando', 'yo', 'cursar'],
  ['hacer hacerla hacerlas aser', 'hacer'], ['hice haciendo', 'yo', 'hacer'],
  ['anotar anotarme matricular matricularme inscribir inscribirme', 'anotar'],
  ['firmar firmarla firmarlas firma firmas firmada firmadas firmado', 'firmar'], ['firme firmo', 'yo', 'firmar'],
  ['aprobar aprobarla aprobada aprobadas aprobado aprobados aprovada aprovadas aprovar', 'aprobar'], ['aprobe aprove apruebo pase', 'yo', 'aprobar'],
  ['nota notas calificacion calificaciones puntaje puntajes', 'nota'], ['saque', 'yo', 'sacar'],
  ['promedio promedios', 'promedio'],
  ['recibirme graduarme egresarme', 'yo', 'recibir'], ['recibir reciba graduar gradue egresar egrese', 'recibir'], ['terminar acabar culminar termine terminarla concluir', 'terminar'],
  ['carrera facu facultad malla uni universidad estudios', 'carrera'],
  ['avance avanzado avanzada avance progreso situacion', 'avance'], ['avanze', 'avance'],
  ['bien mal', 'bien'], ['porcentaje porciento', 'porcentaje'],
  ['semestre semestres nivel ano', 'semestre'],
  ['optativa optativas electiva electivas', 'optativa'],
  ['aplazo aplazos aplazada aplazadas aplazado reprobada reprobadas bochazos', 'aplazo'], ['aplace reprobe', 'yo', 'aplazo'], ['veces', 'veces'],
  ['recursar recursarla recursarlas', 'recursar'],
  ['clase clases horario horarios hora', 'clase'], ['entro salgo', 'yo', 'clase'], ['toca tocan', 'toca'],
  ['puedo podria podre podriamos', 'yo', 'poder'], ['dejan', 'poder'],
  ['habilita habilitan habilitada habilitadas habilitado habilitados desbloquea desbloquean desbloqueada desbloqueadas destraba destraban abre abren disponible disponibles', 'habilitar'],
  ['necesito', 'yo', 'necesito'], ['para pa', 'para'],
  ['prox proximo proxima proximos proximas siguiente siguientes viene', 'proximo'], ['semana', 'semana'],
  // De reglamento, de trámites o de otra persona: con una sola alcanza para no tomarla como personal.
  ['se uno pasa pasaria pasan sucede ocurre porque donde quien quienes cuyo aunque mientras antes despues desde entre segun cada hago hacen haces hacemos', 'general'],
  ['falto faltar faltas faltado ausente ausentes ausencia inasistencia asistencia asistencias justificar justifico justificada', 'general'],
  ['minimo minima minimos minimas maximo maxima obligatorio obligatoria obligatorias necesario necesaria requisito requisitos exige exigen exigir piden pide permite permiten permitido corresponde dura duran duracion vale valen vence vencen venza vencer vencida plazo plazos', 'general'],
  ['inscribo inscripcion inscripciones matriculacion matricula desmatricular desmatriculo desmatricularme tramite tramites tramito tramitar homologar homologo homologan homologacion convalidar convalidan convalidacion equivalencia equivalencias cambio cambiar cambiarme plan', 'general'],
  ['reglamento articulo resolucion disposicion ley norma extraordinario extraordinaria recuperatorio recuperacion recuperar regularizar regularizacion libre online virtual opuesto opuesta ingreso beca becas titulo certificado constancia documento documentos papeles carnet cuota costo cuesta cuestan pagar precio plata', 'general'],
  ['exonerar exonerado eximir promocionar sacar calcula calculan calcular sirve significa reclamo reclamar reclama carga cargan cargar salen sale publican suspenden suspende empiezan empieza empiezo terminan cierra cierran inicia inicio comienza comienzan estudiar estudio llego llegar perder pierdo pierde perdi anterior anteriores correlativa correlativas', 'general'],
  ['alumno alumnos estudiante estudiantes profesor profesora profe docente catedra tp tps tiene tienen tenes tenia debe debes deben necesita necesitan necesitas puede pueden podes poder pude quiere anda andan repruebo desapruebo reprueba llevame llevarme abri abrime abrir ir vamos dos tres varios varias tiempo clave vacaciones calculadora medir pedir vender parecer', 'general'],
];

/** Palabras de nombres de materias: nunca son un error de tipeo de otra cosa. */
const DE_MATERIAS = 'calculo fisica fisico quimica quimico termo termodinamica organica inorganica analitica analisis biologia bioquimica farmacia industrial industriales diseno tecnico tecnica gestion calidad practica proyecto trabajo grado ingles guarani portugues genetica anatomia histologia etica clinica clinico humana salud datos masa masas basica basico aplicada pasantia pasantias laboratorio laboratorial evaluacion recursos colectiva carnes habilidades procesos simulacion resistencia educacion publica metodo metodos'.split(' ');

/** Palabras comunes que se parecen a una idea pero son otra cosa: no se corrigen ("forma" no es "firma"). */
const COMUNES = 'forma formas centro padre madre salvo cuento cuentas anotaciones vista base media medio valor inferior recibo pago paga pagos llega llegan luego foco raro rara cara caro rueda queja quejas duda dudas serie aire rosa cien mando gasta voto vota puse paso pasos poco poca libro libros clima clave claves modo modos carta cartas corto corta fuera cerca cuerpo cuadro jurado fama falso falsa fallo falla fallas fecha fechas noche inicial cartel carrito calle caja mirar martir materno material materiales nadar nata bota rota tomo toma cursos cursillo curioso firmante formar parte partido partidos marcial pascual finalizar finalmente finalidad promesa promedia proximidad noto rendimiento rendidor remedio privada probada pista plaza'.split(' ');

const IDEAS = new Map<string, Set<Idea>>();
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

/** Errores para ir de una palabra a otra: letra de más, de menos, cambiada (menos si es la tecla de al lado) o dos dadas vuelta. */
export function errores(a: string, b: string, tope: number): number {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  let antes: number[] = [], fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      const cambio = a[i - 1] === b[j - 1] ? 0 : vecinas(a[i - 1], b[j - 1]) ? 0.6 : 1;
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + cambio);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nueva[j] = Math.min(nueva[j], antes[j - 2] + 0.6);
    }
    antes = fila; fila = nueva;
  }
  return fila[b.length];
}
/** Cuántos errores se perdonan según el largo: en palabras de 1 a 3 letras, ninguno. */
const perdon = (largo: number) => (largo <= 3 ? 0 : largo <= 5 ? 1 : largo <= 7 ? 1.2 : 2);

/** La palabra conocida más parecida, o null si no hay o si dos parecidas dicen cosas distintas. */
export function corregir(p: string): string | null {
  const tope = perdon(p.length);
  if (!tope || PROTEGIDAS.has(p) || /\d/.test(p)) return null;
  let mejor = tope + 0.01, elegida: string | null = null, duda = false;
  for (const [c, ideas] of IDEAS) {
    if (c.length < 4) continue;
    const d = errores(p, c, tope);
    if (d > tope || d > mejor) continue;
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

export const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const ORDINALES: Record<string, number> = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7, octavo: 8, noveno: 9, decimo: 10, undecimo: 11 };
const DIAS: Record<string, number> = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7 };
const PEDIDO = '(?:decir|decirme|mostrar|mostrarme|contar|contarme|pasar|pasarme|listar|explicar|explicarme|ayudar a saber)';

/** Expresiones de varias palabras que se leen juntas, antes de mirar palabra por palabra. */
const EXPRESIONES: [RegExp, string][] = [
  [new RegExp(` (?:me )?(?:podes|podrias|puedes|podras|podrian) ${PEDIDO} `, 'g'), ' '],
  [/ (?:necesito|quiero|kiero|quisiera|queria|me gustaria) (?:saber|ver|conocer|que me digas) /g, ' '],
  [/ (saber|ver|decime|dime|fijate|sabes) si /g, ' '],
  [/ (?:por|x) (?:favor|fa) /g, ' '], [/ a ver /g, ' '],
  [/ (?:por|x) ?que no puedo /g, ' noporque0 puedo '],
  [/ (?:tengo|tendria|tenga) que volver a (?:cursar|hacer|llevar) /g, ' tengo recursar '], [/ volver a (?:cursar|hacer|llevar) /g, ' recursar '], [/ llevar de nuevo /g, ' recursar '],
  [/ (?:tengo|tendria) que /g, ' debo '], [/ hay que /g, ' requisito '],
  [/ que (?:dia|fecha) /g, ' cuando '], [/ en que momento /g, ' cuando '], [/ a que hora /g, ' que hora '],
  [/ (?:por|x|en un|en cada|cada) (semestre|llamado|dia|ano|periodo) /g, ' requisito '],
  [/ (?:para )?ser (?:ingenier[oa]|bioquimic[oa]|farmaceutic[oa]|nutricionista|licenciad[oa]|quimic[oa]) /g, ' recibirme '],
  [/ (?:en )?(?:este|el) (?:semestre|ano|periodo|cuatrimestre) que viene /g, ' proximo '], [/ (?:el )?(?:proximo|siguiente) (?:semestre|ano|periodo) /g, ' proximo '],
  [/ (?:en )?(?:este|esta) (?:semestre|ano|periodo|cuatrimestre) /g, ' ahora '],
  [/ (?:en|para) (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre) /g, ' proximo '],
  [/ para poder /g, ' para '],
  [/ se (desbloquea|desbloquean|habilita|habilitan|destraba|destraban|abre|abren) /g, ' $1 '],
  [/ se me (desbloquea|desbloquean|habilita|habilitan|abre|abren) /g, ' me $1 '],
  [/ (?:de|en) (?:toda )?la (?:manana|tarde|noche) /g, ' '], [/ pasado manana /g, ' dia2 '], [/ (?:para )?manana /g, ' dia1 '], [/ (?:para )?hoy /g, ' dia0 '],
  [/ o sea /g, ' '], [/ mas o menos /g, ' '],
];

type Leida = { ideas: Set<Idea>; dicha: string; sueltas: number; pegadaA: string | null; orden: string[]; niveles?: number[]; dias: DiaPedido[] };

/** Lleva la pregunta a ideas. `dicha` es lo que no se entendió, si quedó todo junto (puede ser el nombre de una materia). */
function leer(texto: string): Leida | null {
  let t = ` ${sinTildes(texto).replace(/(\d)\s*(?:er|ro|do|to|mo|vo|no|°|º)(?![a-z])/g, '$1o').replace(/[^a-z0-9 ]/g, ' ').replace(/([a-z])\1{2,}/g, (todo, c: string) => (todo === 'iii' ? todo : c)).replace(/\s+/g, ' ').trim()} `;
  const r: Leida = { ideas: new Set(), dicha: '', sueltas: 0, pegadaA: null, orden: [], dias: [] };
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
  let abierto = false, enlaces: string[] = [], previa: string | null = null;
  const sumar = (c: string) => {
    const ideas = IDEAS.get(c)!;
    for (const i of ideas) r.ideas.add(i);
    if (c === 'mi' || c === 'mis') r.ideas.add('mio');
    if (!ideas.has('relleno')) r.orden.push(...ideas);
  };
  for (const p of palabras) {
    if (/^dia[012]$/.test(p)) { r.dias.push({ en: Number(p[3]) }); r.ideas.add('dia'); abierto = false; previa = p; continue; }
    if (p === 'noporque0') { r.ideas.add('no').add('que'); previa = p; continue; }
    let c = IDEAS.has(p) || p in DIAS ? p : corregir(p);
    if (!c && !PROTEGIDAS.has(p) && p.length > 4) c = Object.keys(DIAS).find((d) => errores(p, d, 1) <= 1) ?? null;
    // Un número, una letra suelta o "general" ("física 2", "cálculo I", "química general") es parte del nombre que venía.
    const cola = abierto && (/^(general|avanzada)$/.test(p) || /^\d{1,2}o?$/.test(p) || /^(i|ii|iii|iv|v)$/.test(p));
    if (c && c in DIAS) { r.dias.push({ semana: DIAS[c] }); r.ideas.add('dia'); abierto = false; previa = p; continue; }
    if (!c || cola) {
      if (!abierto) { tramos.push([]); if (tramos.length === 1) r.pegadaA = previa; abierto = true; } else tramos[tramos.length - 1].push(...enlaces);
      tramos[tramos.length - 1].push(p);
      enlaces = [];
      continue;
    }
    // "balances de masa y energía", "algoritmia para ingeniería": los enlaces no cortan el nombre, si después sigue.
    if (abierto && /^(de|del|la|las|el|los|y|e|a|al|en|por|para|mas)$/.test(c)) { enlaces.push(c); continue; }
    for (const x of enlaces) sumar(x);
    sumar(c);
    abierto = false; enlaces = []; previa = c;
  }
  for (const x of enlaces) sumar(x);
  if (tramos.length > 1) return null; // dos pedazos sin entender: no es una materia
  r.dicha = (tramos[0] ?? []).join(' ');
  r.sueltas = tramos[0]?.length ?? 0;
  return r;
}

/** `ideas` tiene alguna de `de`, y nada que no esté en `de` o en `ademas`. */
const LIBRES: Idea[] = ['relleno', 'yo', 'mio', 'que'];
function encaja(ideas: Set<Idea>, permite: Idea[]): boolean {
  for (const i of ideas) if (!LIBRES.includes(i) && !permite.includes(i)) return false;
  return true;
}

/** La pregunta sin materia puntual. */
function deLaCarrera({ ideas, orden, niveles, dias }: Leida): Intencion | null {
  const h = (...x: Idea[]) => x.some((i) => ideas.has(i));
  const solo = (...x: Idea[]) => encaja(ideas, x);
  const yo = ideas.has('yo');
  const examen = h('final', 'examen');
  const con = (tipo: TipoIntencion): Intencion => ({ tipo, ...(niveles ? { niveles } : {}), ...(dias.length ? { dias } : {}) });
  // "no firmé", "sin rendir": lo que no se hizo es lo que falta.
  const falta = h('falta', 'pendiente', 'deber') || (h('no') && h('firmar', 'aprobar', 'hacer', 'cursar', 'rendir') && !h('poder')) || (h('sin') && h('firmar', 'rendir', 'final'));
  const mia = yo || h('pendiente');

  if (h('dia', 'clase')) {
    if (yo && examen && solo('dia', 'final', 'examen', 'tener', 'cuando', 'clase', 'rendir', 'toca', 'parcial')) return con('proximo_examen');
    if (yo && h('dia') && solo('dia', 'clase', 'tener', 'toca', 'materia', 'cuanto', 'cuando', 'cursar', 'estar') && h('clase', 'tener', 'toca', 'materia')) return con('clases');
    if (yo && h('clase') && solo('clase', 'tener', 'toca', 'cuanto', 'cuando')) return { tipo: 'clases', dias: [{ en: 0 }] };
    return yo && h('rendir', 'parcial') && solo('dia', 'rendir', 'parcial', 'tener', 'cuando') ? con('proximo_examen') : null;
  }
  if (h('promedio')) return yo && solo('promedio', 'cuanto', 'tener', 'como', 'estar', 'carrera', 'cursar', 'dar') ? con('promedio') : null;
  if (h('aplazo')) return yo && solo('aplazo', 'cuanto', 'tener', 'materia', 'veces', 'final', 'cursar') ? con('aplazos') : null;
  if (h('recursar')) return yo && solo('recursar', 'materia', 'tener', 'deber', 'toca', 'cuanto') ? con('recursar') : null;
  if (h('optativa')) return yo && solo('optativa', 'falta', 'pendiente', 'deber', 'cuanto', 'cursar', 'hacer', 'poder', 'aprobar', 'tener', 'materia', 'no', 'recibir', 'habilitar') ? con('optativas') : null;
  if (h('nota', 'sacar')) return yo && solo('nota', 'sacar', 'tener', 'final', 'materia', 'aprobar') && h('nota') ? con('notas') : null;
  if (h('semestre')) return yo && h('estar') && ideas.has('que') && solo('semestre', 'estar', 'carrera') ? con('semestre') : null;

  // Exámenes con fecha: "mi próximo examen", "cuándo rindo", "qué exámenes tengo".
  const deExamen = examen || h('parcial', 'rendir');
  if (deExamen && h('proximo', 'cuando', 'semana', 'parcial') && !h('poder') && !(h('deber') && !h('cuando', 'semana', 'parcial'))) {
    const quien = yo || (h('proximo') && !h('cuando'));
    return quien && solo('proximo', 'cuando', 'semana', 'final', 'examen', 'parcial', 'rendir', 'dar', 'tener', 'toca', 'falta', 'cuanto', 'para', 'pendiente') ? con('proximo_examen') : null;
  }
  if (examen && ideas.has('examen') && h('tener') && !falta) return solo('examen', 'tener', 'cuanto') ? con('proximo_examen') : null;

  if (mia && (h('rendir', 'final', 'examen', 'intento') || (h('dar') && h('materia')))) {
    const deRendir = solo('rendir', 'final', 'examen', 'dar', 'intento', 'materia', 'falta', 'pendiente', 'deber', 'tener', 'cuanto', 'toca', 'firmar', 'aprobar', 'sin', 'no', 'para', 'poder', 'habilitar', 'hacer', 'carrera', 'proximo');
    if (!deRendir) return null;
    if (falta && !h('poder')) return con('finales_pendientes');
    // "¿qué finales puedo rendir?", pero no "¿cuántos finales puedo rendir?" (eso es del reglamento).
    if (h('poder', 'habilitar') && ideas.has('que') && h('materia', 'final', 'examen') && !h('cuanto', 'no', 'para')) return con('finales_pendientes');
    if (h('aprobar')) return h('materia', 'final') && !h('poder', 'no', 'rendir', 'dar') ? con('aprobadas') : null;
    if (h('tener', 'toca') && !h('poder', 'no')) return con('finales_pendientes');
    return null;
  }
  if (falta && mia && h('firmar')) return solo('firmar', 'materia', 'falta', 'pendiente', 'deber', 'no', 'sin', 'cuanto', 'tener') ? con('por_firmar') : null;
  if (h('poder', 'habilitar')) {
    return yo && ideas.has('que') && h('materia', 'cursar') && solo('poder', 'habilitar', 'materia', 'cursar', 'hacer', 'anotar', 'proximo', 'tener', 'para') ? con('puedo_cursar') : null;
  }
  if (falta && mia) {
    const de = h('materia', 'cursar', 'aprobar', 'recibir', 'terminar', 'carrera') || (h('falta') && (h('cuanto') || ideas.has('que')));
    return de && solo('materia', 'falta', 'pendiente', 'deber', 'no', 'cuanto', 'cursar', 'hacer', 'aprobar', 'recibir', 'terminar', 'carrera', 'para', 'tener') ? con('materias_pendientes') : null;
  }
  if (!yo) return h('avance') && h('cuanto') && solo('avance', 'cuanto', 'carrera') ? con('avance') : null; // "cuánto avancé", sin tilde
  if (h('avance', 'porcentaje', 'bien')) return solo('avance', 'porcentaje', 'bien', 'cuanto', 'tener', 'estar', 'carrera', 'como', 'cursar', 'aprobar') ? con('avance') : null;
  if (h('como')) return h('estar') && solo('como', 'estar', 'carrera', 'materia') ? con('avance') : null;
  if (h('cuanto') && h('carrera')) return solo('cuanto', 'carrera', 'cursar', 'tener', 'aprobar') ? con('avance') : null;
  if (h('aprobar')) return solo('aprobar', 'materia', 'cuanto', 'tener', 'cursar', 'final', 'carrera') ? con('aprobadas') : null;
  if (h('firmar')) return solo('firmar', 'materia', 'cuanto', 'tener', 'cursar') ? con('firmadas') : null;
  if (h('cursar', 'hacer')) return (orden.includes('yo') && h('materia', 'cursar')) && solo('cursar', 'hacer', 'materia', 'cuanto', 'estar', 'tener') && !h('para') ? con('materias_cursando') : null;
  // "mis materias", "qué materias tengo", "en qué materias estoy".
  if (h('materia')) return (h('mio', 'tener', 'estar')) && solo('materia', 'cuanto', 'tener', 'estar') ? con('materias_cursando') : null;
  return null;
}

/** La pregunta nombra algo que puede ser una materia. */
function deUnaMateria({ ideas, orden, dicha }: Leida): Intencion | null {
  const h = (...x: Idea[]) => x.some((i) => ideas.has(i));
  const solo = (...x: Idea[]) => encaja(ideas, x);
  const m = (accion: AccionMateria): Intencion => ({ tipo: 'materia', accion, dicha });
  const rendir = h('rendir', 'final', 'examen', 'dar');
  if (h('cuando')) return h('rendir', 'final', 'examen', 'parcial') && solo('cuando', 'rendir', 'final', 'examen', 'parcial', 'proximo', 'toca', 'tener') ? m('cuando') : null;
  if (!ideas.has('yo')) return null;
  if (h('sacar', 'nota')) return solo('sacar', 'nota', 'cuanto', 'tener', 'final') ? m('nota') : null;
  if (h('si')) return h('aprobar', 'firmar') && h('poder', 'habilitar') && ideas.has('que') && solo('si', 'aprobar', 'firmar', 'poder', 'habilitar', 'cursar', 'materia', 'hacer') ? m('habilita') : null;
  if (h('habilitar') && ideas.has('que') && !h('cursar', 'rendir', 'poder')) return solo('habilitar', 'materia', 'aprobar', 'firmar') ? m('habilita') : null;
  // "qué me falta para cursar X", "qué necesito para rendir X", "por qué no puedo cursar X".
  if ((h('falta', 'necesito', 'deber') && h('para')) || (h('no') && h('poder'))) {
    if (!solo('falta', 'necesito', 'deber', 'para', 'no', 'poder', 'cursar', 'rendir', 'dar', 'final', 'examen', 'materia', 'hacer', 'aprobar', 'intento', 'cuanto')) return null;
    if (h('intento')) return m('finales');
    return rendir ? m('requisitos_rendir') : h('cursar', 'hacer') ? m('requisitos_cursar') : null;
  }
  if (h('falta', 'tener') && h('cuanto') && h('final', 'intento')) return solo('falta', 'tener', 'cuanto', 'final', 'intento', 'rendir') ? m('finales') : null;
  if (h('poder', 'habilitar')) {
    if (h('cuanto') || !solo('poder', 'habilitar', 'rendir', 'dar', 'final', 'examen', 'cursar', 'hacer', 'para', 'proximo', 'estar', 'materia')) return null;
    return rendir ? m('rendir') : h('cursar', 'hacer') ? m('cursar') : null;
  }
  if (h('cuanto')) return h('aprobar') && solo('cuanto', 'aprobar', 'final') ? m('nota') : null;
  if (h('como')) return h('estar') && solo('como', 'estar', 'materia') ? m('estado') : null;
  if (h('aprobar', 'firmar') && !h('falta', 'deber')) return orden.includes('yo') && solo('aprobar', 'firmar', 'tener', 'materia', 'final', 'no') && !ideas.has('mio') ? m('estado') : null;
  if (h('falta', 'deber') && rendir) return solo('falta', 'deber', 'rendir', 'final', 'examen', 'dar') ? m('rendir') : null;
  return null;
}

/** Después de estas palabras, lo que no se entendió puede cambiar toda la pregunta ("…para la pasantía"). */
const ENGANCHES = new Set(['para', 'pa', 'de', 'del', 'en', 'con', 'por', 'x', 'a', 'al', 'el', 'la', 'los', 'las', 'un', 'una', 'mi', 'mis', 'si', 'sin', 'no', 'puedo']);

/** Qué pregunta de su carrera, o null si no es sobre ella (o no hay seguridad). */
export function entender(texto: string): Intencion | null {
  const l = leer(texto);
  if (!l || l.ideas.has('general')) return null;
  if (!l.dicha) return l.ideas.has('si') ? null : deLaCarrera(l);
  const materia = deUnaMateria(l);
  if (materia) return materia;
  // Una sola palabra suelta al final o al principio, sin nada que la enganche, no cambia un "me falta rendir".
  if (l.sueltas === 1 && !/\d/.test(l.dicha) && !l.ideas.has('si') && !(l.pegadaA && ENGANCHES.has(l.pegadaA))) {
    const c = deLaCarrera(l);
    if (c && (c.tipo === 'finales_pendientes' || c.tipo === 'materias_pendientes')) return c;
  }
  return null;
}

/**
 * Una repregunta sobre lo mismo: "¿y para cursar?" después de "¿qué me falta rendir?", o "¿y Física II?" después de
 * "¿puedo rendir Física I?". Null si lo nuevo no alcanza para saberlo.
 */
export function entenderRepregunta(previa: Intencion | null, texto: string): Intencion | null {
  if (!previa) return null;
  if (!/^[\s¿¡]*(y|e|pero|ah)\b/i.test(texto)) {
    // Contesta con el nombre solo ("Física II") a "¿de cuál materia?".
    const sola = previa.tipo === 'materia' ? leer(texto) : null;
    return previa.tipo === 'materia' && sola?.dicha && encaja(sola.ideas, []) ? { ...previa, dicha: sola.dicha } : null;
  }
  const directa = entender(texto);
  if (directa) return directa;
  const l = leer(texto);
  if (!l || l.ideas.has('general') || l.ideas.has('si')) return null;
  if (l.dicha) return previa.tipo === 'materia' && encaja(l.ideas, ['final', 'rendir', 'cursar', 'para']) ? { ...previa, dicha: l.dicha } : null;
  if (!['finales_pendientes', 'materias_pendientes', 'por_firmar'].includes(previa.tipo)) return null;
  if (l.niveles && encaja(l.ideas, [])) return { ...previa, niveles: l.niveles } as Intencion;
  l.ideas.add('yo').add('falta').delete('para');
  const c = deLaCarrera(l);
  return c && ['finales_pendientes', 'materias_pendientes', 'por_firmar', 'optativas'].includes(c.tipo) && encaja(l.ideas, ['falta', 'rendir', 'cursar', 'firmar', 'aprobar', 'final', 'examen', 'materia', 'optativa', 'recibir']) && l.ideas.size > 3 ? c : null;
}

/** ¿Habla de su cursada aunque no se haya entendido del todo? Para ofrecerle adónde mirar en vez de un "no encontré" seco. */
export function rondaLaCarrera(texto: string): boolean {
  const l = leer(texto);
  if (!l) return false;
  const h = (...x: Idea[]) => x.some((i) => l.ideas.has(i));
  return h('yo', 'pendiente') && h('rendir', 'final', 'examen', 'materia', 'cursar', 'firmar', 'aprobar', 'nota', 'promedio', 'recibir', 'aplazo', 'optativa');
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

/**
 * Las materias del plan que pueden ser lo que escribió ("calculo 2", "termo 1", "quimica org"). Vacío si ninguna;
 * más de una si no alcanza para elegir ("fenómenos" → I, II y III).
 */
export function buscarMateria<T extends { nombre: string }>(dicha: string, materias: T[]): T[] {
  const buscadas = partir(dicha);
  const letras = buscadas.filter((p) => !esNumero(p));
  const numero = buscadas.find(esNumero) ?? null;
  if (!letras.length || !letras.some((p) => p.length >= 2)) return [];
  /** Qué tan lejos está lo escrito de una palabra del nombre: 0 igual, 0,1 apodo o comienzo, más si hay errores; null si no es. */
  const lejos = (p: string, n: string): number | null => {
    if (p === n) return 0;
    if ((p.length >= 3 && n.startsWith(p)) || (APODOS[p] ?? '').split(' ').includes(n)) return 0.1;
    const e = p.length >= 4 ? errores(p, n, perdon(p.length)) : Infinity;
    return e <= perdon(p.length) ? e : null;
  };
  const calza = (p: string, n: string) => lejos(p, n) != null;
  let puntos: { m: T; exacta: boolean; numeroOk: boolean; lejos: number; desdeElPrincipio: boolean }[] = [];
  for (const m of materias) {
    const partes = partir(m.nombre), nombres = partes.filter((p) => !esNumero(p)), n = partes.find(esNumero) ?? null;
    // Todo lo que escribió tiene que estar en el nombre.
    if (!letras.every((p) => nombres.some((x) => calza(p, x)))) continue;
    // "química orgánica 1" en un plan que tiene una sola Química Orgánica, sin número.
    if (numero != null && n !== numero && !(numero === '1' && n == null)) continue;
    // "analítica 2": el "Química" del principio se suele callar.
    const propios = nombres[0] === 'quimica' && nombres.length > 1 ? nombres.slice(1) : nombres;
    if (!nombres.length) continue;
    const desdeElPrincipio = [nombres[0], propios[0]].some((x) => letras.some((p) => calza(p, x)));
    puntos.push({ m, desdeElPrincipio, exacta: propios.every((x) => letras.some((p) => calza(p, x))), numeroOk: n === numero, lejos: letras.reduce((s, p) => s + Math.min(...nombres.map((x) => lejos(p, x) ?? Infinity)), 0) });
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
