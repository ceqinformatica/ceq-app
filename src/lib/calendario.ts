/**
 * Calendario académico oficial de la FCQ: categorías, qué está pasando
 * ahora y qué viene. Sin dependencias, para probarlo con node --test.
 * Las fechas son días (AAAA-MM-DD) en hora de Paraguay.
 */

export const CATEGORIAS_CALENDARIO = ['clases', 'inscripcion', 'examenes', 'aranceles', 'solicitudes', 'horarios', 'feriado', 'asueto', 'ingresantes'] as const;
export type CategoriaCalendario = (typeof CATEGORIAS_CALENDARIO)[number];

export const NOMBRE_CATEGORIA: Record<CategoriaCalendario, string> = {
  clases: 'Clases',
  inscripcion: 'Inscripciones',
  examenes: 'Finales',
  aranceles: 'Aranceles',
  solicitudes: 'Solicitudes',
  horarios: 'Horario de finales',
  feriado: 'Feriados',
  asueto: 'Asuetos',
  ingresantes: 'Ingresantes',
};

export interface EventoCalendario {
  id: string;
  anio: number;
  semestre: number | null;
  categoria: CategoriaCalendario;
  titulo: string;
  desde: string;
  hasta: string;
  detalle: string | null;
}

export type Momento = 'ahora' | 'proximo' | 'pasado';

/** Hoy en Paraguay como AAAA-MM-DD (el celular puede estar en otra zona). */
export function hoyPy(ahora = new Date()): string {
  // Paraguay usa UTC-3 todo el año desde 2024.
  return new Date(ahora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Hoy en Paraguay como fecha (mediodía local), para comparar con fechas de documentos sin depender de la zona del celular. */
export const ahoraPy = (): Date => new Date(`${hoyPy()}T12:00:00`);

export function momento(e: Pick<EventoCalendario, 'desde' | 'hasta'>, hoy: string): Momento {
  if (e.hasta < hoy) return 'pasado';
  if (e.desde > hoy) return 'proximo';
  return 'ahora';
}

/** Días enteros entre dos fechas AAAA-MM-DD (b - a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const partes = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return { a, m, d };
};

/** "23 nov", "23 al 27 nov", "28 ene al 11 feb", "28 dic 2026 al 2 ene 2027". */
export function rango(desde: string, hasta: string): string {
  const x = partes(desde);
  const y = partes(hasta);
  if (desde === hasta) return `${x.d} ${MESES_CORTOS[x.m - 1]}`;
  if (x.a !== y.a) return `${x.d} ${MESES_CORTOS[x.m - 1]} ${x.a} al ${y.d} ${MESES_CORTOS[y.m - 1]} ${y.a}`;
  if (x.m === y.m) return `${x.d} al ${y.d} ${MESES_CORTOS[y.m - 1]}`;
  return `${x.d} ${MESES_CORTOS[x.m - 1]} al ${y.d} ${MESES_CORTOS[y.m - 1]}`;
}

/** "Hoy", "Mañana", "En 5 días", "Hasta el 3 dic", "Termina hoy". */
export function cuando(e: Pick<EventoCalendario, 'desde' | 'hasta'>, hoy: string): string {
  const m = momento(e, hoy);
  if (m === 'pasado') return 'Terminó';
  if (m === 'ahora') {
    if (e.desde === e.hasta) return 'Hoy';
    const faltan = diasEntre(hoy, e.hasta);
    if (faltan === 0) return 'Termina hoy';
    if (faltan === 1) return 'Termina mañana';
    const { d, m: mes } = partes(e.hasta);
    return `Hasta el ${d} ${MESES_CORTOS[mes - 1]}`;
  }
  const dias = diasEntre(hoy, e.desde);
  if (dias === 1) return 'Mañana';
  if (dias < 30) return `En ${dias} días`;
  const { d, m: mes } = partes(e.desde);
  return `El ${d} ${MESES_CORTOS[mes - 1]}`;
}

const orden = (a: EventoCalendario, b: EventoCalendario) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta) || a.titulo.localeCompare(b.titulo);

/**
 * Lo que importa ahora: lo que está en curso y lo próximo, sin feriados
 * largos de relleno. Para la tarjeta de Inicio.
 */
export function destacados(eventos: EventoCalendario[], hoy: string, max = 3): EventoCalendario[] {
  const utiles = eventos.filter((e) => momento(e, hoy) !== 'pasado' && e.categoria !== 'clases');
  // Primero lo que está en curso (lo que cierra antes arriba), después lo próximo.
  const enCurso = utiles.filter((e) => momento(e, hoy) === 'ahora').sort((a, b) => a.hasta.localeCompare(b.hasta) || orden(a, b));
  const proximos = utiles.filter((e) => momento(e, hoy) === 'proximo').sort(orden);
  return [...enCurso, ...proximos].slice(0, max);
}

export interface MesCalendario {
  clave: string;
  titulo: string;
  eventos: EventoCalendario[];
}

/** "Diciembre 2026" a partir de "2026-12". */
export function tituloMes(clave: string): string {
  const { a, m } = partes(`${clave}-01`);
  return `${MESES[m - 1].charAt(0).toUpperCase()}${MESES[m - 1].slice(1)} ${a}`;
}

/** Agrupa por el mes en que empieza cada actividad, en orden. */
export function porMes(eventos: EventoCalendario[]): MesCalendario[] {
  const grupos = new Map<string, EventoCalendario[]>();
  for (const e of [...eventos].sort(orden)) {
    const k = e.desde.slice(0, 7);
    grupos.set(k, [...(grupos.get(k) ?? []), e]);
  }
  return [...grupos.entries()].map(([k, ev]) => ({ clave: k, titulo: tituloMes(k), eventos: ev }));
}

/** Feriados y asuetos: los días en que no hay clases. Valen para todas las carreras (el calendario no distingue carrera). */
const SIN_CLASES: readonly CategoriaCalendario[] = ['feriado', 'asueto'];

/** Solo los feriados y asuetos (para guardarlos y calcular el día al mostrarlo). */
export const soloDiasLibres = (eventos: readonly EventoCalendario[]): EventoCalendario[] => eventos.filter((e) => SIN_CLASES.includes(e.categoria));

/** El feriado o asueto que cae ese día (AAAA-MM-DD), o null. Si hay los dos, manda el feriado. */
export function diaLibre(eventos: readonly EventoCalendario[], dia: string): EventoCalendario | null {
  const ese = soloDiasLibres(eventos).filter((e) => e.desde <= dia && dia <= e.hasta);
  return ese.find((e) => e.categoria === 'feriado') ?? ese[0] ?? null;
}

/** "Feriado: Navidad" o "Asueto: Nochebuena". */
export function textoDiaLibre(e: Pick<EventoCalendario, 'categoria' | 'titulo'>): string {
  return `${e.categoria === 'feriado' ? 'Feriado' : 'Asueto'}: ${e.titulo.trim()}`;
}

/** Una fecha del celular como AAAA-MM-DD, sin pasar por UTC. */
export const isoDeFecha = (f: Date): string => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const diaYNumero = (iso: string) => `${DIAS_SEMANA[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${partes(iso).d}`;

/**
 * Los días sin clases de una semana en una frase, para la grilla: "Sin clases:
 * jueves 24 (asueto: Nochebuena) y viernes 25 (feriado: Navidad)". Los días
 * seguidos por el mismo motivo van juntos. null si no hay ninguno.
 */
export function textoSemanaLibre(eventos: readonly EventoCalendario[], dias: readonly string[]): string | null {
  const grupos: { desde: string; hasta: string; motivo: string }[] = [];
  let anteriorLibre = false;
  for (const dia of dias) {
    const e = diaLibre(eventos, dia);
    if (e) {
      const motivo = textoDiaLibre(e).replace(/^./, (c) => c.toLowerCase());
      const g = grupos.at(-1);
      if (anteriorLibre && g?.motivo === motivo) g.hasta = dia;
      else grupos.push({ desde: dia, hasta: dia, motivo });
    }
    anteriorLibre = e != null;
  }
  if (!grupos.length) return null;
  const textos = grupos.map((g) => `${g.desde === g.hasta ? diaYNumero(g.desde) : `${diaYNumero(g.desde)} a ${diaYNumero(g.hasta)}`} (${g.motivo})`);
  return `Sin clases: ${textos.length > 1 ? `${textos.slice(0, -1).join(', ')} y ${textos.at(-1)}` : textos[0]}.`;
}

/** Filtra por categoría y, si no se piden, saca lo que ya pasó. */
export function filtrar(eventos: EventoCalendario[], hoy: string, categoria: CategoriaCalendario | null, verPasadas: boolean): EventoCalendario[] {
  return eventos.filter((e) => (categoria == null || e.categoria === categoria) && (verPasadas || momento(e, hoy) !== 'pasado'));
}

/**
 * Qué va en "Hasta" al editar una fecha: vacío si es de un solo día. Con el mismo día escrito, al
 * mover solo "Desde" un feriado quedaba de varios días.
 */
export const hastaParaEditar = (e: Pick<EventoCalendario, 'desde' | 'hasta'>): string => (e.hasta === e.desde ? '' : e.hasta);

/** Revisa una fila antes de guardarla. Devuelve el problema o null. */
export function problemaEvento(e: { titulo: string; desde: string; hasta: string }): string | null {
  if (e.titulo.trim().length < 3) return 'Escribí qué es (al menos 3 letras).';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.desde)) return 'Elegí la fecha de inicio.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.hasta)) return 'Elegí la fecha de fin.';
  if (e.hasta < e.desde) return 'La fecha de fin no puede ser antes del inicio.';
  return null;
}

/**
 * La nota dice que la fecha falta confirmar ("Fecha a confirmar", "por
 * confirmar", "tentativa", "provisoria"), como el tercer período cargado en
 * enero de 2027 cuando la web de la FCQ lo publica con 2026. Antes bastaba con
 * que la nota citara otro año, y eso marcaba fechas firmes (quinta revisión).
 */
export function esFechaTentativa(e: Pick<EventoCalendario, 'detalle'>): boolean {
  const nota = (e.detalle ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /\b(a|por|sin) confirmar\b|\btentativ|\bprovisori/.test(nota);
}
