/**
 * Formato propio de la app para cargar horarios de clases y fechas de finales
 * (pedido de Josie, 30/12/2026: el OCR de los PDF escaneados lee mal).
 *
 * Es un texto con un dato por columna y una clase o una fecha por renglón. Lo
 * escribe el admin a mano o se lo pide a una IA (Claude, ChatGPT) pegándole
 * `pedidoParaIA`. La app no manda nada a ninguna IA.
 *
 *   PORTAL FCQ - FINALES - V1
 *   Carrera: Ingeniería Química
 *   Período: Segundo semestre 2026
 *   materia | llamado | fecha | hora | aula | planes | opuesto
 *   Química General | 1 | 25/11/2026 | 14:00 | - | 2018, 2026 | sí
 *   FIN
 *
 * "-" es "el documento no lo dice" y "?" es "no se lee". Lo pegado no se da
 * por bueno: lo que no se entiende queda para revisar, con su renglón, y nada
 * se descarta sin decirlo. Sin React ni Supabase, para probarlo con node --test.
 */
import { diaDe, NOMBRE_DIA, textoNivel } from './horario-clases.ts';
import { clave, detectarCarrera, distancia, normalizar, numerarLlamados, parecida, patrones, romanosOcr, textoLlamado, valida, type FichaMateria, type Patron } from './horario-finales.ts';
import type { TipoClase } from './tipo-clase.ts';

export type TipoFormato = 'finales' | 'clases';
export const VERSION_FORMATO = 1;
export const TITULO_FORMATO: Record<TipoFormato, string> = {
  finales: `PORTAL FCQ - FINALES - V${VERSION_FORMATO}`,
  clases: `PORTAL FCQ - CLASES - V${VERSION_FORMATO}`,
};
const INICIO_PEDIDO = 'PEDIDO PARA LA IA - PORTAL FCQ';
const FIN_PEDIDO = 'FIN DEL PEDIDO';
const EJEMPLO = 'Materia de ejemplo';
/** Más que esto no es un horario (y colgaría la pantalla). */
export const MAX_TEXTO = 400_000;
/** Topes de la base: guardar_fechas_finales y guardar_clases_oficiales. */
const MAX_FILAS: Record<TipoFormato, number> = { finales: 2000, clases: 3000 };

export interface DatosFinal {
  materia: string | null;
  /** null: el documento no numera los llamados (o no se entendió). */
  llamado: number | null;
  /** AAAA-MM-DD */
  fecha: string | null;
  hora: string | null;
  aula: string | null;
  /** Vacío = todos los planes. */
  planes: number[];
  opuesto: boolean;
}

export interface DatosClase {
  materia: string | null;
  nivel: number | null;
  seccion: string | null;
  /** 1 = lunes … 7 = domingo */
  dia: number | null;
  inicio: string | null;
  fin: string | null;
  tipo: TipoClase | null;
  aula: string | null;
}

export interface RenglonLeido<D> {
  /** Número de renglón en el texto pegado (empieza en 1). */
  renglon: number;
  texto: string;
  datos: D;
}

/** Renglón al que le falta un dato o que tiene uno que no se entiende. */
export interface RenglonPendiente<D> extends RenglonLeido<D> {
  motivos: string[];
  /** Materia tal como vino, si no es una de la malla. */
  escrito: string | null;
  sugerida: string | null;
}

/** Una materia que no está en la malla, con todos los renglones que la nombran. */
export interface NombreDesconocido<D> {
  escrito: string;
  sugerida: string | null;
  /** Es parte del nombre de una materia de la malla ("Física" por "Física I"): se pregunta aparte. */
  incompleto?: boolean;
  filas: RenglonLeido<D>[];
}

/**
 * Publicar, o guardar lo que ya está publicado, con algo sin resolver le saca
 * fechas de la vista a los estudiantes: pide un segundo toque. Devuelve qué
 * decir antes de ese toque, o null si puede seguir.
 */
export function avisoAntesDe(tipo: 'guardar' | 'publicar' | 'ocultar', h: { que: 'fechas' | 'clases'; publicado: boolean; sinCompletar: number; hayPdf: boolean }): string | null {
  const numeros = h.que === 'fechas' ? ' Los llamados pueden quedar mal numerados.' : '';
  if (tipo === 'publicar' && (h.sinCompletar > 0 || !h.hayPdf)) {
    return [
      h.sinCompletar ? `Falta resolver ${h.sinCompletar}: no se publican.${numeros}` : '',
      h.hayPdf ? '' : 'Falta el PDF original: los estudiantes no lo van a poder ver.',
      'Tocá de nuevo para publicar igual.',
    ].filter(Boolean).join(' ');
  }
  if (tipo === 'guardar' && h.publicado && h.sinCompletar > 0) {
    return `Falta resolver ${h.sinCompletar}: los estudiantes no van a ver esas ${h.que}, aunque hoy las vean.${numeros} Tocá de nuevo para guardar igual.`;
  }
  return null;
}

export interface LecturaFormato<D> {
  /** Lo pegado no sirve (es otra cosa, otra carrera, está vacío): qué hacer. */
  error: string | null;
  filas: RenglonLeido<D>[];
  nombres: NombreDesconocido<D>[];
  pendientes: RenglonPendiente<D>[];
  /** Renglones de adentro de la tabla que no son una fila ("SEGUNDO NIVEL", una nota). */
  sinUsar: { renglon: number; texto: string }[];
  /** Renglones iguales a otro (quedó uno solo). */
  repetidos: number;
  /** Filas de un plan que no se está cargando: plan → cuántas. */
  otrosPlanes: Map<number, number>;
  /** Fechas que vinieron sin año y se completaron con el período. */
  sinAnio: number;
  /** Falta el renglón FIN: la respuesta puede estar cortada. */
  cortado: boolean;
  /** Lo que conviene saber antes de publicar: puede faltar una parte, la carrera no se reconoció. */
  avisos: string[];
  /** Filas de datos que había en el texto. */
  total: number;
  carrera: string | null;
  plan: number | null;
  periodo: Periodo | null;
}

export interface Periodo {
  semestre: 1 | 2;
  anio: number;
}

export interface ContextoFormato {
  fichas: FichaMateria[];
  /** Planes que tiene la carrera. */
  planesCarrera?: number[];
  /** Planes que se están cargando (vacío = todos los de la carrera). */
  planes?: number[];
  carreraId?: string | null;
  carreras?: { id: string; nombre: string; sigla?: string | null }[];
  hoy?: Date;
}

/* ───────────────────────── Columnas ───────────────────────── */

type ColFinal = 'materia' | 'llamado' | 'fecha' | 'hora' | 'aula' | 'planes' | 'opuesto';
type ColClase = 'materia' | 'nivel' | 'seccion' | 'dia' | 'desde' | 'hasta' | 'tipo' | 'aula';
type Col = ColFinal | ColClase;

const COLUMNAS: Record<TipoFormato, Col[]> = {
  finales: ['materia', 'llamado', 'fecha', 'hora', 'aula', 'planes', 'opuesto'],
  clases: ['materia', 'nivel', 'seccion', 'dia', 'desde', 'hasta', 'tipo', 'aula'],
};
/** Las que un renglón escrito a mano puede no traer al final. */
const OPCIONALES = new Set<Col>(['hora', 'aula', 'planes', 'opuesto', 'tipo']);
const TITULOS_COLUMNA: Record<TipoFormato, string> = {
  finales: 'materia | llamado | fecha | hora | aula | planes | opuesto',
  clases: 'materia | nivel | sección | día | desde | hasta | tipo | aula',
};
const ALIAS: Record<string, Col> = {
  materia: 'materia', materias: 'materia', asignatura: 'materia', asignaturas: 'materia',
  // "Per." (período) es el llamado en la planilla de finales de la FCQ.
  llamado: 'llamado', per: 'llamado', 'n llamado': 'llamado', 'nro llamado': 'llamado',
  fecha: 'fecha', hora: 'hora', horario: 'hora',
  aula: 'aula', sala: 'aula', lugar: 'aula',
  plan: 'planes', planes: 'planes', 'carr/plan': 'planes',
  // En la planilla de la FCQ, "Tipo de Asignatura" dice "SEMESTRE OPUESTO", "PLAN 2018" u "OPTATIVAS".
  opuesto: 'opuesto', 'semestre opuesto': 'opuesto', 'tipo de asignatura': 'opuesto',
  nivel: 'nivel', seccion: 'seccion', dia: 'dia',
  desde: 'desde', inicio: 'desde', 'hora inicio': 'desde', 'hora de inicio': 'desde', de: 'desde',
  hasta: 'hasta', fin: 'hasta', 'hora fin': 'hasta', 'hora de fin': 'hasta',
  tipo: 'tipo', 'tipo de clase': 'tipo',
};

/* ───────────────────────── Limpieza ───────────────────────── */

/** Saca lo que agregan las IA y los chats: comillas de código, negritas, citas, marcas de fuente. */
function limpiarRenglon(crudo: string): string {
  return crudo
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u3000]/g, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/【[^】]*】/g, '')
    .replace(/\[cite[^\]]*\]/gi, '')
    .replace(/\\\|/g, '/')
    .replace(/[｜¦│]/g, '|')
    .replace(/^\s*(?:>\s*)+/, '')
    .replace(/[*`]+/g, '')
    .replace(/(^|[\s|])_+(?=\S)|(\S)_+(?=[\s|]|$)/g, '$1$2')
    // Viñeta o número de lista adelante de la fila ("- Física I | …", "12. Física I | …"); un guion solo es una celda vacía.
    .replace(/^\s*(?:[-•]|\d{1,3}[.)])\s+(?=[^\s|])/, '')
    .trim();
}

/** Celda sin las comillas de alrededor. */
const limpiarCelda = (c: string) => c.trim().replace(/^["'“”«»‘’]+|["'“”«»‘’]+$/g, '').replace(/\s+/g, ' ').trim();

/** Parte un renglón de planilla respetando las comillas ("2018, 2026"). */
function partir(renglon: string, sep: string): string[] {
  const celdas: string[] = [];
  let actual = '';
  let comillas = false;
  for (const c of renglon) {
    if (c === '"' && sep !== '|') comillas = !comillas;
    if (c === sep && !comillas) {
      celdas.push(actual);
      actual = '';
    } else actual += c;
  }
  celdas.push(actual);
  if (sep === '|' && celdas.length > 2 && !celdas[0].trim() && /^\s*\|/.test(renglon)) {
    celdas.shift();
    if (!celdas[celdas.length - 1].trim()) celdas.pop();
  }
  return celdas.map(limpiarCelda);
}

const SEPARADORES = ['|', '\t', ';', ','];

/** Columnas de un renglón de títulos, o null si no lo es. */
function encabezadoDe(renglon: string): { sep: string; cols: (Col | null)[]; tipo: TipoFormato } | null {
  for (const sep of SEPARADORES) {
    if (!renglon.includes(sep)) continue;
    const cols = partir(renglon, sep).map((c) => ALIAS[normalizar(c).replace(/[.:]/g, '').trim()] ?? null);
    const conocidas = new Set(cols.filter(Boolean));
    if (!conocidas.has('materia') || conocidas.size < 3) continue;
    const tipo: TipoFormato | null = conocidas.has('fecha') ? 'finales' : conocidas.has('dia') ? 'clases' : null;
    if (tipo) return { sep, cols, tipo };
  }
  return null;
}

const esRaya = (celdas: string[]) => celdas.length > 1 && celdas.every((c) => /^:?[-–—=]{2,}:?$/.test(c));

/* ───────────────────────── Datos sueltos ───────────────────────── */

const dos = (n: number) => String(n).padStart(2, '0');
const VACIO = /^(?:[-–—‐−]+|s\/?d|n\/?a|no dice|sin dato|ninguno?a?)?\.?$/i;
const vacia = (c: string) => VACIO.test(c.trim());
/** "?", "14:?0", "(ilegible)": la IA avisa que no lo lee. */
const noSeLee = (c: string) => /[?¿]|ilegible|no se (?:lee|ve|distingue|entiende)|no (?:es )?(?:legible|visible)|borros[oa]/i.test(c);

const MES: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

/** Año de una fecha sin año: el del período; sin período, el que la deja más cerca de hoy hacia adelante. */
function anioDe(mes: number, dia: number, periodo: Periodo | null, hoy: Date): number {
  if (periodo) return periodo.semestre === 2 && mes <= 4 ? periodo.anio + 1 : periodo.anio;
  const desde = new Date(hoy);
  desde.setMonth(desde.getMonth() - 2);
  const a = hoy.getFullYear();
  return [a - 1, a, a + 1].find((x) => new Date(x, mes - 1, dia) >= desde) ?? a;
}

const textoFecha = (iso: string) => iso.split('-').reverse().join('/');
const diaSemana = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).getDay() || 7;
};

const MAS_DE_UNA = 'Trae más de una fecha, o un número de más. Va una fecha por renglón.';

/** "25/11/2026, 09/12/2026 y 03/02": cada fecha de la celda, o null si no son todas fechas claras. */
function variasFechas(celda: string, periodo: Periodo | null, hoy: Date): string[] | null {
  const partes = celda.split(/\s*[,;|]\s*|\s+[/y-]\s+/i).filter(Boolean);
  if (partes.length < 2) return null;
  const l = partes.map((p) => leerFecha(p, periodo, hoy).fecha);
  return l.every((f) => f != null) ? (l as string[]) : null;
}

function leerFecha(celda: string, periodo: Periodo | null, hoy: Date): { fecha: string | null; sinAnio?: boolean; motivo?: string } {
  const n = normalizar(celda.replace(/\b(\d{1,2})\s*(?:º|°|ro\b)/g, '$1').replace(/[\s.,;]+$/, ''));
  let d: number, m: number, a: number | null;
  let x = /(?:^|\s)(20\d\d)\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{1,2})(?:$|\s)/.exec(n);
  if (x) [a, m, d] = [Number(x[1]), Number(x[2]), Number(x[3])];
  else {
    x = /(?:^|\s)(\d{1,2})\s?[-/.]\s?(\d{1,2})(?:\s?[-/.]\s?(\d{4}|\d{2}))?(?:$|\s)/.exec(n);
    if (x) [d, m, a] = [Number(x[1]), Number(x[2]), x[3] ? Number(x[3]) : null];
    else {
      x = /(?:^|\s)(\d{1,2})\s*(?:-|\/|\bde\b)?\s*([a-z]{3,10})\.?\s*(?:-|\/|\bdel?\b)?\s*(\d{4}|\d{2})?(?:$|\s)/.exec(n);
      const mes = x ? MES[x[2].slice(0, 3)] : undefined;
      if (!x || !mes || (x[2].length > 3 && !/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|sept?|septiembre|setiembre|octubre|noviembre|diciembre)$/.test(x[2]))) return { fecha: null, motivo: `No entendimos la fecha "${celda}". Va así: 25/11/2026.` };
      [d, m, a] = [Number(x[1]), mes, x[3] ? Number(x[3]) : null];
    }
  }
  // Lo que queda al sacar la fecha y la hora: con otro número, es otra fecha (o un dato de más).
  const resto = `${n.slice(0, x.index)} ${n.slice(x.index + x[0].length)}`.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b|\b\d{1,2} ?(?:hs?|hrs?|horas?)\b/g, ' ');
  if (/\d/.test(resto)) return { fecha: null, motivo: MAS_DE_UNA };
  const sinAnio = a == null;
  if (a == null) a = m >= 1 && m <= 12 ? anioDe(m, d, periodo, hoy) : hoy.getFullYear();
  if (a < 100) a += 2000;
  if (!valida(a, m, d)) return { fecha: null, motivo: `La fecha "${celda}" no existe.` };
  const fecha = `${a}-${dos(m)}-${dos(d)}`;
  // Si además dice el día de la semana, tiene que ser ese.
  const dicho = n.split(' ').map((w) => (/^[a-z]{3,}$/.test(w) && !MES[w.slice(0, 3)] ? diaDe(w) : /^(martes|mar)$/.test(w) && !/^\d+\s?mar/.test(n) ? 2 : null)).find((v) => v != null);
  if (dicho && dicho !== diaSemana(fecha)) return { fecha: null, motivo: `Dice ${NOMBRE_DIA[dicho].toLowerCase()}, pero el ${textoFecha(fecha)} es ${NOMBRE_DIA[diaSemana(fecha)].toLowerCase()}.` };
  return { fecha, sinAnio };
}

function leerHora(celda: string): string | null {
  const m = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2})(?::\d{2})?)?\s*(?:(hs?|hrs?|horas?)\.?)?\s*([ap])?\.?\s*(?:m\.?)?$/i.exec(celda.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[4]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (/p/i.test(m[4]) ? 12 : 0);
  }
  return h <= 23 && min <= 59 ? `${dos(h)}:${dos(min)}` : null;
}

/** En la FCQ no hay clases ni finales de madrugada: "02:00" es un 14:00 mal copiado. */
const horaRara = (h: string) => h < '06:00' || h > '23:00';

const ORDINAL: Record<string, number> = { primer: 1, primero: 1, primera: 1, unico: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7, setimo: 7, octavo: 8, noveno: 9, decimo: 10, undecimo: 11, duodecimo: 12 };
const ROMANO: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

/** "1", "1.er", "Primero", "II", "3er. nivel", "Llamado 2". */
function leerNumero(celda: string, max: number): number | null {
  const n = normalizar(celda.replace(/[º°]/g, ' ')).replace(/\b(llamado|nivel|semestre|curso)\b/g, ' ').replace(/[.:]/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(\d{1,2})(?: ?(?:er|ero|do|ro|to|mo|vo|no|o))?$/.exec(n);
  const v = m ? Number(m[1]) : ORDINAL[n] ?? ROMANO[n] ?? null;
  return v != null && v >= 1 && v <= max ? v : null;
}

function leerTipo(celda: string): TipoClase | null {
  const n = normalizar(celda.replace(/[().]/g, ' ')).trim();
  if (/^(l|lab|laboratorio|(clases? )?practicas? (de )?laboratorio)$/.test(n)) return 'laboratorio';
  if (/^(r ?p|resolucion( de)? problemas?|p|pract|practicas?|clases? practicas?)$/.test(n)) return 'rp';
  if (/^(t|teo|teorias?|teoricas?|clases? teoricas?)$/.test(n)) return 'teoria';
  return null;
}

/** Días de la celda ("lunes", "LUN y MIE"), o null si hay algo que no es un día. */
function leerDias(celda: string): number[] | null {
  const palabras = normalizar(celda).split(/[\s,/.-]+/).filter((w) => w && w !== 'y' && w !== 'e');
  const dias = palabras.map(diaDe);
  return dias.length && dias.every((d) => d != null) ? [...new Set(dias as number[])] : null;
}

/** "Segundo semestre 2026", "2.º período 2027", "PRIMER PERIODO ACADÉMICO 2027". */
export function leerPeriodo(texto: string | null): Periodo | null {
  // Entre paréntesis es la indicación del pedido, sin completar.
  if (!texto || texto.startsWith('(')) return null;
  const n = normalizar(texto.replace(/[º°]/g, ' ')).replace(/\./g, ' ').replace(/\s+/g, ' ');
  const m = /\b(1|2|i|ii|primer|segundo)(?: ?(?:er|do|o))? (?:semestre|periodo)\b[^0-9]*(20\d\d)/.exec(n) ?? /\b(?:semestre|periodo)\b (1|2|i|ii|primero|segundo)\b[^0-9]*(20\d\d)/.exec(n);
  if (m) return { semestre: /^(1|i|primero?)$/.test(m[1]) ? 1 : 2, anio: Number(m[2]) };
  // "Diciembre 2026 / Febrero 2027": el semestre sale del primer mes.
  const x = /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b[^0-9]*(20\d\d)/.exec(n);
  if (!x) return null;
  const mes = MES[x[1].slice(0, 3)];
  return mes <= 4 ? { semestre: 2, anio: Number(x[2]) - 1 } : { semestre: mes >= 10 ? 2 : 1, anio: Number(x[2]) };
}

export const textoPeriodo = (p: Periodo) => `${p.semestre === 1 ? '1.er' : '2.º'} semestre ${p.anio}`;

/** Título para el horario: "Horario de finales - 2.º semestre 2026". */
export const tituloDelFormato = (tipo: TipoFormato, p: Periodo | null) => (p ? `Horario de ${tipo} - ${textoPeriodo(p)}` : '');

/* ───────────────────────── Materias ───────────────────────── */

const numeroDe = (c: string) => c.split(' ').filter((w) => ROMANO[w]).join(' ');

/** Nombre de la malla que es exactamente el escrito (sin contar tildes, mayúsculas, abreviaturas ni "1" por "I"). */
function enLaMalla(escrito: string, exactas: Map<string, string>): string | null {
  const formas = [
    escrito,
    romanosOcr(escrito),
    // "IQ001 Química General", "IQ-01 Cálculo I": el código de la planilla.
    escrito.replace(/^[A-Z]{1,3}\s?-?\s?\d{1,3}\s+/, ''),
    // "Optativa 1: Inglés Técnico I", "Química General (T)".
    escrito.replace(/^\s*optativa\s*\S{0,3}\s*[:-]\s*/i, '').replace(/\([^)]*\)/g, ' '),
  ];
  for (const f of formas) {
    const n = exactas.get(clave(f));
    if (n) return n;
  }
  return null;
}

/** "Química Inorgánica Avanzada" no es "Química Inorgánica": le sobra una palabra que la distingue. */
function esOtraMas(escrito: string, sugerida: string): boolean {
  const de = (t: string) => clave(t).split(' ').filter((w) => w.length >= 4);
  const suyas = de(sugerida);
  const dichas = de(escrito);
  return dichas.length > suyas.length && suyas.every((w) => dichas.includes(w));
}

/** La materia que parece ser, para ofrecerla. Nunca se usa sin que el admin la confirme. */
export function sugerirMateria(escrito: string, lista: Patron[]): string | null {
  const s = parecidaA(escrito, lista);
  return s && !esOtraMas(escrito, s) ? s : null;
}

/** "Física" cuando la malla tiene "Física I" y "Física II": todas sus palabras están en una materia, pero le falta algo. */
function esIncompleto(escrito: string, lista: Patron[]): boolean {
  const w = clave(romanosOcr(escrito)).split(' ').filter(Boolean);
  if (!w.some((x) => x.length >= 4)) return false;
  return lista.some((p) => { const suyas = p.clave.split(' '); return suyas.length > w.length && w.every((x) => suyas.includes(x)); });
}

function parecidaA(escrito: string, lista: Patron[]): string | null {
  const c = clave(romanosOcr(escrito));
  if (c.length < 4) return null;
  const num = numeroDe(c);
  // Con el número distinto (o sin número, si hay varias) no se ofrece: "Física" puede ser I, II o III.
  const posibles = lista.filter((p) => numeroDe(p.clave) === num);
  const max = Math.min(4, Math.floor(c.length * 0.25));
  const cerca = posibles
    .map((p) => ({ p, d: distancia(c, p.clave, max) }))
    .filter((x) => x.d <= max)
    .sort((a, b) => a.d - b.d);
  if (cerca.length && (cerca.length === 1 || cerca[0].d < cerca[1].d)) return cerca[0].p.nombre;
  return parecida(c, posibles)?.nombre ?? null;
}

/* ───────────────────────── Lectura ───────────────────────── */

const nuevaLectura = <D>(error: string | null = null): LecturaFormato<D> => ({
  error, filas: [], nombres: [], pendientes: [], sinUsar: [], repetidos: 0, otrosPlanes: new Map(), sinAnio: 0, cortado: false, avisos: [], total: 0, carrera: null, plan: null, periodo: null,
});

/** Saca el pedido si se copió junto con la respuesta (toda la charla). */
function sinPedido(texto: string): { texto: string; habia: boolean } {
  const desde = texto.indexOf(INICIO_PEDIDO);
  if (desde < 0) return { texto, habia: false };
  const fin = texto.indexOf(FIN_PEDIDO, desde);
  // Se conservan los saltos para que el número de renglón siga siendo el del texto pegado.
  const pedido = texto.slice(desde, fin < 0 ? undefined : fin + FIN_PEDIDO.length);
  const resto = texto.slice(0, desde) + pedido.replace(/[^\n]+/g, '') + (fin < 0 ? '' : texto.slice(fin + FIN_PEDIDO.length));
  return { texto: resto, habia: true };
}

interface Bloque {
  sep: string;
  cols: (Col | null)[];
}

interface FilaCruda {
  renglon: number;
  texto: string;
  /** Lo que trae cada columna. */
  c: Partial<Record<Col, string>>;
  /** La cantidad de datos no coincide con los títulos. */
  problema: string | null;
  plan: number | null;
}

/** Separa el texto en filas, sin mirar todavía qué dicen. */
function separar(tipo: TipoFormato, texto: string): LecturaFormato<never> & { crudas: FilaCruda[] } {
  const L = { ...nuevaLectura<never>(), crudas: [] as FilaCruda[] };
  const fallar = (error: string) => ({ ...L, error });
  if (texto.length > MAX_TEXTO) return fallar('El texto es demasiado largo para ser un horario.');
  const { texto: util, habia } = sinPedido(texto);
  let bloque: Bloque | null = null;
  let abierto = false;
  let plan: number | null = null;
  let periodo: string | null = null;
  let visto = false;
  const esperadas = COLUMNAS[tipo];
  const renglones = util.split(/\r\n|\r|\n/);
  for (let i = 0; i < renglones.length; i++) {
    const crudo = renglones[i];
    if (/^\s*(```|~~~)/.test(crudo)) continue;
    // "#" adelante: aclaraciones de la plantilla.
    if (/^\s*#/.test(crudo)) continue;
    const r = limpiarRenglon(crudo);
    if (!r) continue;
    const renglon = i + 1;
    const titulo = /portal\s*fcq\s*\W+\s*(finales|clases)\s*\W+\s*v\s*(\d+)/i.exec(r);
    if (titulo) {
      if (titulo[1].toLowerCase() !== tipo) return fallar(otroTipo(tipo));
      if (Number(titulo[2]) > VERSION_FORMATO) return fallar('Este texto es de una versión más nueva del formato. Actualizá la app o copiá el pedido de nuevo.');
      abierto = true;
      visto = true;
      bloque = null;
      plan = null;
      L.cortado = true;
      continue;
    }
    const dato = /^(carrera|plan(?:es)?|per[ií]odo|t[ií]tulo)\s*:\s*(.*)$/i.exec(r);
    if (dato && !(bloque && r.includes(bloque.sep) && bloque.sep !== ',')) {
      const k = normalizar(dato[1]);
      const v = limpiarCelda(dato[2]);
      if (k === 'carrera' && v && !vacia(v)) L.carrera = L.carrera ?? v;
      if (k.startsWith('plan')) plan = Number(/20\d\d/.exec(v)?.[0]) || null;
      if (k === 'periodo') periodo = periodo ?? v;
      continue;
    }
    if (/^fin\b[^|;\t]{0,40}$/i.test(r) && (abierto || bloque)) {
      bloque = null;
      abierto = false;
      L.cortado = false;
      continue;
    }
    if (/^continu[aá]r?a?\b[^|;\t]{0,40}$/i.test(r)) {
      bloque = null;
      abierto = false;
      L.cortado = true;
      continue;
    }
    const cab = encabezadoDe(r);
    if (cab) {
      if (cab.tipo !== tipo) return fallar(otroTipo(tipo));
      bloque = { sep: cab.sep, cols: cab.cols };
      visto = true;
      L.cortado = true;
      continue;
    }
    if (!bloque) {
      // Sin renglón de títulos: solo si trae todas las columnas, en el orden del formato.
      const c = r.includes('|') ? partir(r, '|') : [];
      if (c.length !== esperadas.length || esRaya(c)) {
        // Parece una fila, pero todavía no se sabe qué es cada columna: se cuenta entre lo que no se usó.
        if (c.length >= 3 && !esRaya(c)) L.sinUsar.push({ renglon, texto: r.slice(0, 200) });
        continue;
      }
      bloque = { sep: '|', cols: esperadas };
      L.cortado = true;
    }
    if (!r.includes(bloque.sep)) {
      L.sinUsar.push({ renglon, texto: r.slice(0, 200) });
      continue;
    }
    const celdas = partir(r, bloque.sep);
    if (esRaya(celdas) || celdas.every((c) => !c)) continue;
    while (celdas.length > bloque.cols.length && !celdas[celdas.length - 1]) celdas.pop();
    const c: Partial<Record<Col, string>> = {};
    bloque.cols.forEach((col, j) => { if (col && celdas[j] != null) c[col] = celdas[j]; });
    let problema: string | null = null;
    if (celdas.length > bloque.cols.length) problema = `Trae ${celdas.length} datos y van ${bloque.cols.length}: puede estar corrido.`;
    else {
      const faltan = bloque.cols.slice(celdas.length).filter((x): x is Col => x != null && !OPCIONALES.has(x));
      if (faltan.length) problema = `Trae ${celdas.length} datos y van ${bloque.cols.length}: puede estar corrido.`;
    }
    L.crudas.push({ renglon, texto: r.slice(0, 300), c, problema, plan });
  }
  L.periodo = leerPeriodo(periodo);
  L.crudas = L.crudas.filter((f) => clave(f.c.materia ?? '') !== clave(EJEMPLO));
  L.total = L.crudas.length;
  if (!L.total) {
    if (habia) return fallar('Eso es el pedido, no la respuesta. Pegalo en Claude o ChatGPT con el PDF, y copiá lo que te conteste.');
    if (!util.trim()) return fallar('No hay nada para leer.');
    return fallar(visto ? 'El texto tiene el formato, pero ninguna fila.' : 'No encontramos el formato en este texto. Copiá la respuesta entera, desde "PORTAL FCQ" hasta "FIN".');
  }
  if (L.total > MAX_FILAS[tipo]) return fallar(`Son ${L.total} renglones y en un horario entran ${MAX_FILAS[tipo]}.`);
  return L;
}

const otroTipo = (tipo: TipoFormato) => (tipo === 'finales' ? 'Esto es un horario de clases. Cargalo en Panel > Horarios de clases.' : 'Estas son fechas de finales. Cargalas en Panel > Horarios de finales.');

/** El texto nombra otra carrera que la elegida. */
function otraCarrera(carrera: string | null, ctx: ContextoFormato): string | null {
  if (!carrera || !ctx.carreraId || !ctx.carreras?.length) return null;
  const id = carreraDelFormato(carrera, ctx.carreras);
  if (!id || id === ctx.carreraId) return null;
  const nombre = (x: string) => ctx.carreras!.find((c) => c.id === x)?.nombre ?? '';
  return `El texto es de ${nombre(id)} y elegiste ${nombre(ctx.carreraId)}. Revisá la carrera antes de cargarlo.`;
}

/** Carrera que nombra el texto pegado ("Carrera: Ingeniería Química" o su sigla). */
export function carreraDelFormato(carrera: string, carreras: { id: string; nombre: string; sigla?: string | null }[]): string | null {
  const c = normalizar(carrera);
  return carreras.find((x) => x.sigla && normalizar(x.sigla) === c)?.id ?? detectarCarrera(`Carrera: ${carrera}`, carreras);
}

/** Lo que dice "Carrera:" en un texto pegado, para elegirla sola. */
export function carreraEscrita(texto: string): string | null {
  const m = /^[\s>*_`]*carrera[\s*_`]*:[\s*_`]*(.+)$/im.exec(sinPedido(texto).texto);
  return m ? limpiarCelda(limpiarRenglon(m[1])) || null : null;
}

/** Junta las filas con la materia sin reconocer por el nombre escrito. */
function agruparNombres<D>(lista: { escrito: string; fila: RenglonLeido<D> }[], materias: Patron[]): NombreDesconocido<D>[] {
  const m = new Map<string, NombreDesconocido<D>>();
  for (const { escrito, fila } of lista) {
    const k = clave(escrito);
    const g = m.get(k) ?? { escrito, sugerida: sugerirMateria(escrito, materias), incompleto: esIncompleto(escrito, materias), filas: [] };
    g.filas.push(fila);
    m.set(k, g);
  }
  return [...m.values()];
}

/** Lo común a clases y finales: separar, reconocer la materia y repartir en listas o para revisar. */
function leer<D extends { materia: string | null }>(
  tipo: TipoFormato,
  texto: string,
  ctx: ContextoFormato,
  interpretar: (f: FilaCruda, motivos: string[], L: LecturaFormato<D>) => D[] | null,
  igual: (d: D) => string,
): LecturaFormato<D> {
  const { crudas, ...base } = separar(tipo, texto);
  const L = base as unknown as LecturaFormato<D>;
  L.error = L.error ?? otraCarrera(L.carrera, ctx);
  if (L.error) return L;
  if (L.cortado) L.avisos.push('Puede faltar una parte: el texto no termina en FIN.');
  const elegida = ctx.carreras?.find((x) => x.id === ctx.carreraId)?.nombre;
  if (L.carrera && elegida && !carreraDelFormato(L.carrera, ctx.carreras!)) L.avisos.push(`El texto dice "${L.carrera.slice(0, 60)}" y estás cargando ${elegida}.`);
  const materias = patrones(ctx.fichas.map((f) => f.nombre));
  const exactas = new Map(materias.map((p) => [p.clave, p.nombre]));
  const desconocidas: { escrito: string; fila: RenglonLeido<D> }[] = [];
  const vistas = new Set<string>();
  for (const f of crudas) {
    const motivos: string[] = f.problema ? [f.problema] : [];
    const escrito = f.c.materia ?? '';
    const sinNombre = vacia(escrito) || noSeLee(escrito) || (escrito.match(/\p{L}/gu) ?? []).length < 2;
    const materia = sinNombre ? null : enLaMalla(escrito, exactas);
    if (sinNombre) motivos.push('No se lee la materia.');
    else if (!materia && escrito.length > 150) motivos.push('El nombre de la materia es demasiado largo.');
    const datos = interpretar(f, motivos, L);
    // null: es de un plan que no se está cargando.
    if (!datos) continue;
    let repetida = true;
    for (const d of datos) {
      d.materia = materia;
      const fila: RenglonLeido<D> = { renglon: f.renglon, texto: f.texto, datos: d };
      if (motivos.length) {
        repetida = false;
        L.pendientes.push({ ...fila, motivos, escrito: sinNombre || materia ? null : escrito, sugerida: materia || sinNombre ? null : sugerirMateria(escrito, materias) });
        continue;
      }
      const k = `${materia ?? clave(escrito)}|${igual(d)}`;
      if (vistas.has(k)) continue;
      vistas.add(k);
      repetida = false;
      if (materia) L.filas.push(fila);
      else desconocidas.push({ escrito, fila });
    }
    if (repetida) L.repetidos++;
  }
  L.nombres = agruparNombres(desconocidas, materias);
  return L;
}

const largo = (celda: string | undefined, max: number, que: string, motivos: string[]): string | null => {
  const v = celda ?? '';
  if (vacia(v)) return null;
  if (noSeLee(v)) { motivos.push(`No se lee ${que}.`); return null; }
  if (v.length > max) { motivos.push(`${que[0].toUpperCase()}${que.slice(1)} es muy largo (hasta ${max} letras).`); return null; }
  return v;
};

export function leerFormatoFinales(texto: string, ctx: ContextoFormato): LecturaFormato<DatosFinal> {
  const hoy = ctx.hoy ?? new Date();
  const deLaCarrera = ctx.planesCarrera ?? [];
  const cargando = ctx.planes?.length ? ctx.planes : deLaCarrera;
  const L = leer<DatosFinal>('finales', texto, ctx, (f, motivos, L) => {
    const { c } = f;
    // Planes: solo los que se están cargando.
    let planes: number[] = [];
    const p = c.planes ?? '';
    if (noSeLee(p)) motivos.push('No se lee el plan.');
    else if (!vacia(p) && !/^(todos|ambos|los dos)$/i.test(p)) {
      const dichos = [...new Set([...p.matchAll(/20\d\d(?!\d)/g)].map((m) => Number(m[0])))];
      if (!dichos.length) motivos.push(`No entendimos el plan "${p}". Va el año: 2018.`);
      // "2018/26", "2018 y 26": el segundo plan vino abreviado. "2008-10" no: 2010 no es un plan de la carrera.
      const cortos = [...p.replace(/20\d\d(?!\d)/g, ' ').matchAll(/(?<!\d)\d\d(?!\d)/g)].map((m) => 2000 + Number(m[0]));
      if (dichos.length && cortos.some((x) => deLaCarrera.includes(x) && !dichos.includes(x))) motivos.push(`No entendimos el plan "${p}". Van los años enteros: 2018, 2026.`);
      planes = dichos.filter((x) => !cargando.length || cargando.includes(x)).sort((a, b) => a - b);
      if (dichos.length && !planes.length) {
        for (const x of dichos) L.otrosPlanes.set(x, (L.otrosPlanes.get(x) ?? 0) + 1);
        return null;
      }
    }
    const llam = c.llamado ?? '';
    let llamado: number | null = null;
    if (noSeLee(llam)) motivos.push('No se lee el llamado.');
    else if (!vacia(llam)) {
      llamado = leerNumero(llam, 5);
      if (llamado == null) motivos.push(`No entendimos el llamado "${llam}". Va un número del 1 al 5.`);
    }
    const fe = c.fecha ?? '';
    let fecha: string | null = null;
    let varias: string[] | null = null;
    if (vacia(fe)) motivos.push('Falta la fecha.');
    else if (noSeLee(fe)) motivos.push('No se lee la fecha.');
    else {
      const r = leerFecha(fe, L.periodo, hoy);
      fecha = r.fecha;
      if (r.motivo) motivos.push(r.motivo);
      if (r.motivo === MAS_DE_UNA) varias = variasFechas(fe, L.periodo, hoy);
      if (r.sinAnio && fecha) L.sinAnio++;
    }
    const ho = c.hora ?? '';
    let hora: string | null = null;
    if (noSeLee(ho)) motivos.push('No se lee la hora.');
    else if (!vacia(ho)) {
      hora = leerHora(ho);
      if (!hora) motivos.push(`No entendimos la hora "${ho}". Va así: 14:00.`);
      else if (horaRara(hora)) motivos.push(`${hora} no parece la hora de un final.`);
    }
    const op = normalizar(c.opuesto ?? '');
    let opuesto = false;
    if (noSeLee(c.opuesto ?? '')) motivos.push('No se lee si es semestre opuesto.');
    else if (/^(si|s|x|true|1|(semestre )?opuesto)$/.test(op)) opuesto = true;
    else if (op && !vacia(op) && !/^(no|n|false|0|normal|plan 20\d\d|optativas?)$/.test(op)) motivos.push(`En "opuesto" va sí o no, y dice "${c.opuesto}".`);
    const aula = largo(c.aula, 60, 'el aula', motivos);
    // Con varias fechas queda una pregunta por cada una: así ninguna se pierde.
    return (varias ?? [fecha]).map((x) => ({ materia: null, llamado: varias ? null : llamado, fecha: x, hora, aula, planes, opuesto }));
  }, (d) => `${d.llamado}|${d.fecha}|${d.hora}|${d.aula}|${d.planes}|${d.opuesto}`);
  L.filas = unirPlanes(L.filas);
  for (const n of L.nombres) n.filas = unirPlanes(n.filas);
  return L;
}

/** La misma mesa en dos renglones, uno por plan, es una sola fila con los dos planes. */
function unirPlanes(filas: RenglonLeido<DatosFinal>[]): RenglonLeido<DatosFinal>[] {
  const m = new Map<string, RenglonLeido<DatosFinal>>();
  for (const f of filas) {
    const d = f.datos;
    const k = `${d.materia}|${d.llamado}|${d.fecha}|${d.hora}|${d.aula}|${d.opuesto}`;
    const p = m.get(k);
    if (!p) m.set(k, { ...f, datos: { ...d } });
    // Sin plan vale para todos.
    else p.datos.planes = !p.datos.planes.length || !d.planes.length ? [] : [...new Set([...p.datos.planes, ...d.planes])].sort((a, b) => a - b);
  }
  return [...m.values()];
}

export function leerFormatoClases(texto: string, ctx: ContextoFormato): LecturaFormato<DatosClase> {
  const L = leer<DatosClase>('clases', texto, ctx, (f, motivos, L) => {
    const { c } = f;
    if (f.plan != null) {
      if (ctx.planes?.length ? !ctx.planes.includes(f.plan) : L.plan != null && L.plan !== f.plan) {
        L.otrosPlanes.set(f.plan, (L.otrosPlanes.get(f.plan) ?? 0) + 1);
        return null;
      }
      L.plan = f.plan;
    }
    const ni = c.nivel ?? '';
    let nivel: number | null = null;
    if (noSeLee(ni)) motivos.push('No se lee el nivel.');
    else if (!vacia(ni)) {
      nivel = leerNumero(ni, 12);
      if (nivel == null) motivos.push(`No entendimos el nivel "${ni}". Va un número.`);
    }
    let seccion = largo(c.seccion?.replace(/^secci[oó]n\s+/i, ''), 20, 'la sección', motivos);
    if (seccion && normalizar(seccion) === 'unica') seccion = 'Única';
    else if (seccion && /^[a-z]$/.test(seccion)) seccion = seccion.toUpperCase();
    const di = c.dia ?? '';
    let dias: number[] | null = null;
    if (vacia(di)) motivos.push('Falta el día.');
    else if (noSeLee(di)) motivos.push('No se lee el día.');
    else {
      dias = leerDias(di);
      if (!dias) motivos.push(`No entendimos el día "${di}".`);
    }
    const hora = (celda: string | undefined, que: string): string | null => {
      const v = celda ?? '';
      if (vacia(v)) motivos.push(`Falta a qué hora ${que}.`);
      else if (noSeLee(v)) motivos.push(`No se lee a qué hora ${que}.`);
      else {
        const h = leerHora(v);
        if (!h) motivos.push(`No entendimos la hora "${v}". Va así: 07:30.`);
        else if (horaRara(h)) motivos.push(`${h} no parece la hora de una clase.`);
        return h;
      }
      return null;
    };
    const inicio = hora(c.desde, 'empieza');
    let fin = hora(c.hasta, 'termina');
    if (inicio && fin && fin <= inicio) {
      motivos.push(`Empieza ${inicio} y termina ${fin}: las horas están al revés.`);
      fin = null;
    }
    const ti = c.tipo ?? '';
    let tipo: TipoClase | null = null;
    if (noSeLee(ti)) motivos.push('No se lee el tipo de clase.');
    else if (!vacia(ti)) {
      tipo = leerTipo(ti);
      if (!tipo) motivos.push(`No entendimos el tipo "${ti}". Va teoría, RP o laboratorio.`);
    }
    const aula = largo(c.aula, 60, 'el aula', motivos);
    return (dias ?? [null]).map((dia) => ({ materia: null, nivel, seccion, dia, inicio, fin, tipo, aula }));
  }, (d) => `${d.nivel}|${d.seccion}|${d.dia}|${d.inicio}|${d.fin}|${d.tipo}|${d.aula}`);
  return L;
}

/* ───────────────────────── Llamados sin número ───────────────────────── */

/**
 * Si el documento no dice el llamado, el número sale del orden de las fechas de
 * cada materia (`numerarLlamados`). La planilla de la FCQ sí lo dice, en la
 * columna "Per.", y una de "2.º y 3.er período" empieza en 2: por eso el pedido
 * lo busca ahí, y lo que numera la app queda avisado. Se vuelve a calcular cada
 * vez que se completa una fila, porque una fecha que faltaba corre a las
 * demás. Solo toca las filas con `auto` (el número no vino escrito).
 */
export function renumerar<F extends { materia: string | null; llamado: number; fecha: string; auto?: boolean }>(filas: F[]): F[] {
  const conAuto = new Set(filas.filter((f) => f.auto && f.materia).map((f) => clave(f.materia!)));
  if (!conAuto.size) return filas;
  const base = filas.filter((f) => f.materia && conAuto.has(clave(f.materia)));
  const n = new Map(numerarLlamados(base.map((f) => ({ materia: f.materia, llamado: f.llamado, fecha: f.fecha, hora: null, aula: null, origen: '' }))).map((x, i) => [base[i], x.llamado]));
  return filas.map((f) => (f.auto && n.has(f) && n.get(f) !== f.llamado ? { ...f, llamado: n.get(f)! } : f));
}

/* ───────────────────────── Controles ───────────────────────── */

/** Algo raro en una fila completa: se carga igual, pero conviene mirarlo. */
export interface Rareza {
  /** Clave de la fila. */
  fila: string;
  /** Para recordar que el admin dijo "Está bien así". */
  id: string;
  motivo: string;
}

interface FinalARevisar { clave: string; materia: string | null; llamado: number; fecha: string; hora: string | null; planes?: number[]; opuesto?: boolean }
interface ClaseARevisar { clave: string; materia: string | null; nivel: number | null; seccion: string | null; dia_semana: number; hora_inicio: string; hora_fin: string }

const seCruzan = (a: number[] | undefined, b: number[] | undefined) => !a?.length || !b?.length || a.some((x) => b.includes(x));

/** ¿La fecha es del período? Los finales del 1.er semestre son de mayo a agosto y los del 2.º de octubre a abril. */
function fueraDelPeriodo(fecha: string, p: Periodo): boolean {
  const mes = fecha.slice(0, 7);
  return p.semestre === 1 ? mes < `${p.anio}-05` || mes > `${p.anio}-09` : mes < `${p.anio}-10` || mes > `${p.anio + 1}-04`;
}

export function revisarFinales(filas: FinalARevisar[], ctx: { fichas: FichaMateria[]; periodo?: Periodo | null; hoy?: Date; incompletas?: Set<string>; autos?: Set<string> }): Rareza[] {
  const l: Rareza[] = [];
  const planesDe = new Map<string, Set<number>>();
  for (const f of ctx.fichas) if (f.plan != null) planesDe.set(clave(f.nombre), (planesDe.get(clave(f.nombre)) ?? new Set()).add(f.plan));
  const poner = (f: FinalARevisar, que: string, motivo: string) => l.push({ fila: f.clave, id: `${f.clave}|${que}|${f.llamado}|${f.fecha}`, motivo });
  const porMateria = new Map<string, FinalARevisar[]>();
  for (const f of filas) {
    if (!f.materia) continue;
    const k = clave(f.materia);
    porMateria.set(k, [...(porMateria.get(k) ?? []), f]);
    if (diaSemana(f.fecha) === 7) poner(f, 'domingo', `${f.materia}: el ${textoFecha(f.fecha)} es domingo.`);
    if (ctx.periodo ? fueraDelPeriodo(f.fecha, ctx.periodo) : false) poner(f, 'periodo', `${f.materia}: el ${textoFecha(f.fecha)} no cae en los finales del ${textoPeriodo(ctx.periodo!)}. Mirá el año.`);
    else if (!ctx.periodo && ctx.hoy && Math.abs(Date.parse(f.fecha) - ctx.hoy.getTime()) > 270 * 86400000) poner(f, 'periodo', `${f.materia}: el ${textoFecha(f.fecha)} queda muy lejos. Mirá el año.`);
    const suyos = planesDe.get(k);
    const ajenos = suyos ? (f.planes ?? []).filter((p) => !suyos.has(p)) : [];
    if (ajenos.length) poner(f, 'plan', `${f.materia} no está en el Plan ${ajenos.join(' ni en el ')}.`);
  }
  for (const [k, de] of porMateria) {
    const orden = [...de].sort((a, b) => a.fecha.localeCompare(b.fecha));
    orden.forEach((f, i) => {
      const otra = orden.slice(0, i).find((x) => x.llamado === f.llamado && x.fecha !== f.fecha && Boolean(x.opuesto) === Boolean(f.opuesto) && seCruzan(x.planes, f.planes));
      if (otra) return poner(f, 'dos', `${f.materia} tiene dos fechas para el ${textoLlamado(f.llamado)}: ${textoFecha(otra.fecha)} y ${textoFecha(f.fecha)}.`);
      const horas = orden.slice(0, i).find((x) => x.llamado === f.llamado && x.fecha === f.fecha && x.hora !== f.hora && seCruzan(x.planes, f.planes));
      if (horas) return poner(f, 'horas', `${f.materia} tiene dos horas para el ${textoLlamado(f.llamado)}: ${horas.hora ?? 'sin hora'} y ${f.hora ?? 'sin hora'}.`);
      const despues = orden.slice(0, i).find((x) => x.llamado > f.llamado && seCruzan(x.planes, f.planes));
      if (despues) poner(f, 'orden', `${f.materia}: el ${textoLlamado(f.llamado)} (${textoFecha(f.fecha)}) es después del ${textoLlamado(despues.llamado)} (${textoFecha(despues.fecha)}).`);
    });
    if (ctx.incompletas?.has(k)) for (const f of de) if (ctx.autos?.has(f.clave)) poner(f, 'numero', `${f.materia}: hay otro renglón de esta materia sin completar. Cuando lo completes, el número de llamado puede cambiar.`);
  }
  return l;
}

export function revisarClases(filas: ClaseARevisar[]): Rareza[] {
  const l: Rareza[] = [];
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const poner = (f: ClaseARevisar, que: string, motivo: string) => l.push({ fila: f.clave, id: `${f.clave}|${que}|${f.dia_semana}|${f.hora_inicio}|${f.hora_fin}`, motivo });
  const conMateria = filas.filter((f) => f.materia);
  conMateria.forEach((f, i) => {
    if (f.dia_semana === 7) poner(f, 'domingo', `${f.materia} figura un domingo.`);
    if (min(f.hora_fin) - min(f.hora_inicio) > 6 * 60) poner(f, 'larga', `${f.materia} dura más de 6 horas: de ${f.hora_inicio} a ${f.hora_fin}.`);
    const pisa = conMateria.slice(0, i).find((x) => clave(x.materia!) === clave(f.materia!) && x.dia_semana === f.dia_semana && (x.seccion ?? '') === (f.seccion ?? '') && x.hora_inicio < f.hora_fin && f.hora_inicio < x.hora_fin);
    if (pisa) poner(f, 'pisa', `${f.materia} se pisa con ella misma el ${NOMBRE_DIA[f.dia_semana].toLowerCase()}: ${pisa.hora_inicio} a ${pisa.hora_fin} y ${f.hora_inicio} a ${f.hora_fin}.`);
  });
  return l;
}

/** "A, B, C y 9 más": los avisos quedan de un par de renglones. */
const algunas = (l: string[], max = 4) => (l.length <= max + 1 ? l.join(', ') : `${l.slice(0, max).join(', ')} y ${l.length - max} más`);

/** Cosas que no son de una fila sola y pueden ser así en el documento: choques del mismo nivel y lo que no aparece. */
export function paraMirarFinales(filas: FinalARevisar[], fichas: FichaMateria[], planes: number[] = []): string[] {
  const l: string[] = [];
  const nivel = new Map<string, number>();
  for (const f of fichas) if (f.nivel != null && f.plan != null) nivel.set(`${f.plan}|${clave(f.nombre)}`, f.nivel);
  const todos = planes.length ? planes : [...new Set(fichas.flatMap((f) => (f.plan != null ? [f.plan] : [])))];
  const con = filas.filter((f) => f.materia);
  if (!con.length) return l;
  const choques = new Set<string>();
  con.forEach((f, i) => {
    if (!f.hora) return;
    for (const x of con.slice(0, i)) {
      if (x.fecha !== f.fecha || x.hora !== f.hora || clave(x.materia!) === clave(f.materia!)) continue;
      const mismo = todos.some((p) => (!f.planes?.length || f.planes.includes(p)) && (!x.planes?.length || x.planes.includes(p)) && nivel.get(`${p}|${clave(f.materia!)}`) != null && nivel.get(`${p}|${clave(f.materia!)}`) === nivel.get(`${p}|${clave(x.materia!)}`));
      if (mismo) choques.add(`${x.materia} y ${f.materia}, ${textoFecha(f.fecha)} ${f.hora}`);
    }
  });
  if (choques.size) l.push(`Finales del mismo nivel a la misma hora: ${[...choques].join('; ')}.`);
  // Una fila salteada se nota en que a esa materia le falta un llamado que las demás tienen.
  const cuantos = new Map<string, Set<number>>();
  for (const f of con) cuantos.set(f.materia!, (cuantos.get(f.materia!) ?? new Set()).add(f.llamado));
  const maximo = Math.max(...[...cuantos.values()].map((x) => x.size));
  const menos = [...cuantos].filter(([, x]) => x.size < maximo).map(([n, x]) => `${n} (${x.size})`);
  if (maximo > 1 && menos.length && menos.length <= cuantos.size / 2) l.push(`La mayoría tiene ${maximo} llamados. Tienen menos: ${algunas(menos)}.`);
  const estan = new Set(con.map((f) => clave(f.materia!)));
  for (const p of todos) {
    const faltan = [...new Set(fichas.filter((f) => f.plan === p && f.nivel != null && !estan.has(clave(f.nombre))).map((f) => f.nombre))];
    if (faltan.length) l.push(`Del Plan ${p} no ${faltan.length === 1 ? 'aparece 1 materia' : `aparecen ${faltan.length} materias`}: ${algunas(faltan)}.`);
  }
  return l;
}

export function paraMirarClases(filas: ClaseARevisar[], fichas: FichaMateria[], plan: number | null): string[] {
  const l: string[] = [];
  const con = filas.filter((f) => f.materia);
  const choques = new Set<string>();
  con.forEach((f, i) => {
    for (const x of con.slice(0, i)) {
      if (x.nivel == null || x.nivel !== f.nivel || x.dia_semana !== f.dia_semana || clave(x.materia!) === clave(f.materia!)) continue;
      if (x.seccion && f.seccion && x.seccion !== f.seccion) continue;
      if (x.hora_inicio < f.hora_fin && f.hora_inicio < x.hora_fin) choques.add(`${x.materia} y ${f.materia}, ${NOMBRE_DIA[f.dia_semana].toLowerCase()} (${textoNivel(f.nivel!)})`);
    }
  });
  if (choques.size) l.push(`Clases del mismo nivel que se pisan: ${[...choques].join('; ')}.`);
  if (plan != null) {
    const estan = new Set(con.map((f) => clave(f.materia!)));
    for (const n of [...new Set(con.map((f) => f.nivel).filter((x): x is number => x != null))].sort((a, b) => a - b)) {
      const faltan = fichas.filter((f) => f.plan === plan && f.nivel === n && !estan.has(clave(f.nombre))).map((f) => f.nombre);
      if (faltan.length) l.push(`En ${textoNivel(n)} no aparece${faltan.length === 1 ? '' : 'n'}: ${algunas(faltan)}.`);
    }
  }
  return l;
}

/** "Leímos 52 renglones: 46 listos y 6 para revisar." y lo que se dejó afuera, para que las cuentas cierren. */
export function resumenLectura(tipo: TipoFormato, L: LecturaFormato<unknown>): string {
  const que = tipo === 'finales' ? ['fecha', 'fechas'] : ['clase', 'clases'];
  const n = (x: number, [uno, varios]: string[]) => `${x} ${x === 1 ? uno : varios}`;
  const revisar = L.pendientes.length + L.nombres.reduce((t, x) => t + x.filas.length, 0);
  const partes = [`Leímos ${n(L.total, ['renglón', 'renglones'])}: ${n(L.filas.length, que)} para cargar${revisar ? ` y ${revisar} para revisar` : ''}.`];
  if (L.repetidos) partes.push(L.repetidos === 1 ? '1 estaba repetido.' : `${L.repetidos} estaban repetidos.`);
  for (const [p, x] of [...L.otrosPlanes].sort((a, b) => a[0] - b[0])) partes.push(`${x} ${x === 1 ? 'es' : 'son'} del Plan ${p} y no se ${x === 1 ? 'carga' : 'cargan'}.`);
  if (L.sinAnio) partes.push(L.periodo ? `Pusimos el año del ${textoPeriodo(L.periodo)}.` : 'Pusimos el año según la fecha de hoy.');
  return partes.join(' ');
}

/* ───────────────────────── Pedido y plantilla ───────────────────────── */

export interface DatosPedido {
  carrera: string;
  fichas: FichaMateria[];
  /** Planes a transcribir (vacío = todos los de las fichas). */
  planes: number[];
}

const nombrePlanes = (p: number[]) => (p.length === 1 ? `Plan ${p[0]}` : `Planes ${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}`);

function listaDeMaterias({ fichas, planes }: DatosPedido): string {
  const anios = planes.length ? planes : [...new Set(fichas.flatMap((f) => (f.plan != null ? [f.plan] : [])))].sort((a, b) => a - b);
  return anios
    .map((p) => {
      const del = fichas.filter((f) => f.plan === p).sort((a, b) => (a.nivel ?? 99) - (b.nivel ?? 99) || (a.orden ?? 999) - (b.orden ?? 999));
      const niveles = [...new Set(del.map((f) => f.nivel))];
      return [`Plan ${p}`, ...niveles.map((n) => `${n == null ? 'Otras' : `Nivel ${n}`}: ${[...new Set(del.filter((f) => f.nivel === n).map((f) => f.nombre))].join('; ')}`)].join('\n');
    })
    .join('\n');
}

/** Lo que el admin pega en Claude o ChatGPT junto con el PDF. */
export function pedidoParaIA(tipo: TipoFormato, d: DatosPedido): string {
  const planes = d.planes;
  const finales = tipo === 'finales';
  const columnas = finales
    ? [
        '- materia: el nombre de la lista de abajo. Si en el documento está abreviado o sin tildes, usá el de la lista. Si no está en la lista, copialo como figura y no elijas uno parecido.',
        '- llamado: 1, 2 o 3. En la planilla de la facultad es el número de la columna "Per." (período). Si el documento no lo dice, escribí - (no los numeres vos).',
        '- fecha: día/mes/año, por ejemplo 25/11/2026. Si el documento no trae el año, escribí solo día/mes (25/11).',
        '- hora: de 00:00 a 23:59, por ejemplo 14:00.',
        '- aula: como figura en el documento.',
        '- planes: el año del plan de esa fila. Si la fila vale para varios, separalos con coma: 2018, 2026.',
        '- opuesto: sí, si la fila dice "SEMESTRE OPUESTO". Si no, no.',
      ]
    : [
        '- materia: el nombre de la lista de abajo. Si en el documento está abreviado o sin tildes, usá el de la lista. Si no está en la lista (por ejemplo, una optativa), copialo como figura y no elijas uno parecido.',
        '- nivel: el número de nivel que dice la hoja.',
        '- sección: como figura en el documento.',
        '- día: lunes, martes, miércoles, jueves, viernes o sábado. En la planilla de la facultad cada día ocupa dos columnas, TEORIA y PRACT.: seguí la columna de cada hora hasta arriba para ver de qué día es.',
        '- desde y hasta: a qué hora empieza y a qué hora termina, por ejemplo 07:30. En la planilla de la facultad, "De" es desde y "A" es hasta, y se leen en la misma columna.',
        '- tipo: teoría, RP o laboratorio. (RP) es RP y (L) es laboratorio. Si está en la columna PRACT. y no tiene marca, escribí -.',
        '- aula: como figura en el documento.',
      ];
  const ejemplo = finales
    ? [`${EJEMPLO} | 1 | 25/11/2026 | 14:00 | Aula 12 | 2018 | no`, `${EJEMPLO} | 2 | 09/12/2026 | ? | - | 2018 | no`]
    : [`${EJEMPLO} | 2 | - | lunes | 07:30 | 09:30 | teoría | Aula 12`, `${EJEMPLO} | 2 | - | jueves | 13:00 | ? | laboratorio | -`];
  const alcance = finales
    ? planes.length ? `Transcribí solo las filas del ${nombrePlanes(planes)}${planes.length === 1 ? '' : ' (si una materia está en varios planes, cada fila va en su renglón)'}.`.replace('del Planes', 'de los Planes') : 'Transcribí las filas de todos los planes.'
    : planes.length ? `Transcribí solo las hojas del ${nombrePlanes(planes)}, de todos los niveles.`.replace('del Planes', 'de los Planes') : 'Transcribí las hojas de todos los niveles.';
  return [
    INICIO_PEDIDO,
    '',
    `Te adjunto el ${finales ? 'horario de exámenes finales' : 'horario de clases'} de ${d.carrera}, de la FCQ-UNA (Paraguay). Transcribilo al formato de abajo para cargarlo en una app.`,
    '',
    'REGLAS',
    '1. Copiá solo lo que se lee en el documento. No inventes, no completes y no corrijas nada.',
    '2. Si un dato no se lee bien, escribí ? en su lugar. Es mejor un ? que un dato dudoso.',
    '3. Si el documento no trae ese dato, escribí -.',
    `4. Un renglón por cada ${finales ? 'fila del documento' : 'clase: si una materia se da tres veces por semana, son tres renglones'}. No agrupes, no resumas y no saltees ninguna, aunque parezca repetida.`,
    `5. ${alcance}`,
    '6. Contestá solo con el formato, dentro de un bloque de código, sin explicaciones.',
    '7. Cuando termines, escribí FIN en el último renglón. Si no te entra todo en una respuesta, escribí CONTINÚA en lugar de FIN, y cuando te diga "seguí", repetí el encabezado y continuá desde donde quedaste.',
    `8. Antes de contestar, contá ${finales ? 'las filas' : 'las clases'} que tenías que transcribir y tus renglones: tiene que haber la misma cantidad.`,
    '',
    'COLUMNAS',
    ...columnas,
    '',
    'FORMATO (los renglones de ejemplo no van en tu respuesta)',
    TITULO_FORMATO[tipo],
    `Carrera: ${d.carrera}`,
    ...(finales ? [] : [`Plan: ${planes.length === 1 ? planes[0] : '(el año del plan)'}`]),
    'Período: (como figura en el documento, por ejemplo: Segundo semestre 2026)',
    TITULOS_COLUMNA[tipo],
    ...ejemplo,
    'FIN',
    '',
    'MATERIAS DE LA CARRERA',
    listaDeMaterias(d),
    '',
    FIN_PEDIDO,
  ].join('\n');
}

/** Para escribirlo a mano: el encabezado y una guía. Los renglones con # no se leen. */
export function plantilla(tipo: TipoFormato, d: { carrera: string | null; plan?: number | null }): string {
  return [
    TITULO_FORMATO[tipo],
    `Carrera: ${d.carrera ?? ''}`,
    ...(tipo === 'clases' ? [`Plan: ${d.plan ?? ''}`] : []),
    'Período: ',
    '# Un renglón por ' + (tipo === 'finales' ? 'fecha' : 'clase') + ', con los datos separados por |',
    '# Si algo no lo sabés, poné un guion. Los renglones con # no se leen.',
    tipo === 'finales' ? '# Ejemplo: Química General | 1 | 25/11/2026 | 14:00 | Aula 12 | 2018, 2026 | no' : '# Ejemplo: Química General | 1 | Única | lunes | 07:30 | 09:30 | teoría | Aula 12',
    TITULOS_COLUMNA[tipo],
    '',
    'FIN',
  ].join('\n');
}
