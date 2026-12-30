/**
 * Fechas de finales: elegir cuáles rendir y ver cómo quedan repartidos en el
 * calendario. Sin dependencias de React ni de Supabase, para probarlo con
 * node --test. Las fechas son días (AAAA-MM-DD) en hora de Paraguay.
 */
import { diasEntre, rango, tituloMes } from './calendario.ts';
import { textoLlamado } from './horario-finales.ts';

export interface FechaElegible {
  materia: string;
  llamado: number;
  fecha: string;
  hora: string | null;
}

/** La hora que lleva el final en la agenda: sin hora publicada, 07:00. */
const horaDe = (f: Pick<FechaElegible, 'hora'>) => (f.hora ?? '07:00').slice(0, 5);

/**
 * Lo que identifica a un final elegido. No usa el id de la fila, porque el CEQ
 * puede volver a guardar el horario con ids nuevos. Dos filas con la misma
 * clave (dos aulas) son un solo final en la agenda.
 */
export const claveFinal = (f: FechaElegible): string => `${f.materia}|${f.llamado}|${f.fecha}T${horaDe(f)}`;

/** Un final por clave, en el orden en que venían. */
export function sinRepetir<T extends FechaElegible>(lista: readonly T[]): T[] {
  return [...new Map(lista.map((f) => [claveFinal(f), f] as const).reverse()).values()].reverse();
}

/** El título con el que un final queda en la agenda. Por el título se sabe qué fecha de la agenda es de qué llamado. */
export const tituloEnAgenda = (f: Pick<FechaElegible, 'materia' | 'llamado'>): string => `Final de ${f.materia} (${textoLlamado(f.llamado)})`;

/** Un examen que ya está en la agenda: agregado desde acá, cargado a mano o de otra carrera. */
export interface ExamenAgendado {
  id: string;
  titulo: string;
  materiaId: string | null;
  /** Nombre de la materia si es de tu plan. */
  materia: string | null;
  fecha: string;
  /** null si se cargó sin hora. */
  hora: string | null;
}

const mismoMomento = (e: ExamenAgendado, f: FechaElegible) => e.fecha === f.fecha && (e.hora == null || e.hora === horaDe(f));

/** De una materia de otro plan (la otra carrera): el título puede ser el mismo, pero no es este final. */
const deOtroPlan = (e: ExamenAgendado) => e.materiaId != null && e.materia == null;

/**
 * Los finales de la agenda con una fecha u hora que el CEQ ya no publica: por
 * cada mesa nueva (`claveFinal`), lo que dice la agenda. Se cruzan por el título
 * lo agendado que no coincide con ninguna mesa y las mesas que no están en la
 * agenda. Si no sobra de los dos lados no hay cambio: ni quien agendó una de dos
 * mesas, ni quien ya tiene la fecha nueva y le quedó también la vieja.
 */
export function cambiosDeFecha(publicadas: readonly FechaElegible[], agenda: readonly ExamenAgendado[]): Map<string, ExamenAgendado> {
  const mesas = new Map<string, FechaElegible[]>();
  for (const f of sinRepetir(publicadas)) mesas.set(tituloEnAgenda(f), [...(mesas.get(tituloEnAgenda(f)) ?? []), f]);
  const cambios = new Map<string, ExamenAgendado>();
  for (const [titulo, lista] of mesas) {
    const propios = agenda.filter((e) => e.titulo === titulo && !deOtroPlan(e));
    const viejas = propios.filter((e) => !lista.some((f) => mismoMomento(e, f))).sort((x, y) => x.fecha.localeCompare(y.fecha));
    const nuevas = lista.filter((f) => !propios.some((e) => mismoMomento(e, f))).sort((x, y) => x.fecha.localeCompare(y.fecha));
    // En orden de fecha: la primera vieja con la primera nueva. Si hay más nuevas que viejas, comparten la última y se elige.
    if (viejas.length) nuevas.forEach((f, i) => cambios.set(claveFinal(f), viejas[Math.min(i, viejas.length - 1)]));
  }
  return cambios;
}

const cuandoEs = (f: Pick<FechaElegible, 'fecha' | 'hora'>) => `${rango(f.fecha, f.fecha)}${f.hora ? ` a las ${f.hora.slice(0, 5)}` : ''}`;
/** "En tu agenda está el 14 dic a las 08:00." */
export const textoFechaVieja = (vieja: Pick<FechaElegible, 'fecha' | 'hora'>): string => `En tu agenda está el ${cuandoEs(vieja)}.`;
/** "1.er llamado: en tu agenda está el 14 dic a las 08:00 y ahora es el 12 dic a las 08:00." */
export const textoDelCambio = (f: FechaElegible, vieja: Pick<FechaElegible, 'fecha' | 'hora'>): string =>
  `${textoLlamado(f.llamado)}: en tu agenda está el ${cuandoEs(vieja)} y ahora es el ${cuandoEs(f)}${f.hora ? '' : ', con la hora a confirmar'}.`;

/** Los exámenes de la agenda que no son ninguno de esos finales y todavía no pasaron. */
export function otrosExamenes(agenda: readonly ExamenAgendado[], finales: readonly FechaElegible[], ahora: Date = new Date()): ExamenAgendado[] {
  return agenda.filter((e) => !yaPaso(e, ahora) && !finales.some((f) => tituloEnAgenda(f) === e.titulo && mismoMomento(e, f)));
}

/** "Agregar 2 finales", "Cambiar 1 fecha" o "Agregar 2 y cambiar 1". */
export function textoBotonAgregar(nuevos: number, cambios: number): string {
  if (!cambios) return `Agregar ${nuevos === 1 ? '1 final' : `${nuevos} finales`}`;
  return nuevos ? `Agregar ${nuevos} y cambiar ${cambios}` : `Cambiar ${cambios === 1 ? '1 fecha' : `${cambios} fechas`}`;
}

/** Lo que se dice después de guardar. */
export function textoAgregados(nuevos: number, cambios: number): string {
  const n = `agregamos ${nuevos === 1 ? '1 final' : `${nuevos} finales`} a tu agenda`;
  const c = `cambiamos ${cambios === 1 ? '1 fecha' : `${cambios} fechas`}`;
  return `Listo: ${!cambios ? n : nuevos ? `${n} y ${c}` : `${c} en tu agenda`}.`;
}

/** Cuándo llega el aviso: los nuevos, un día antes; a los que solo se les cambió la fecha no se les toca el recordatorio. */
export function textoCuandoAvisa(nuevos: number, cambios: number): string {
  if (!nuevos) return 'El recordatorio queda como lo tenías.';
  if (cambios) return `Te avisamos un día antes ${nuevos === 1 ? 'del nuevo' : 'de los nuevos'}; en ${cambios === 1 ? 'el otro' : 'los otros'}, el recordatorio queda como lo tenías.`;
  return nuevos === 1 ? 'Te avisamos un día antes.' : 'Te avisamos un día antes de cada uno.';
}

/** Ya pasó (hora de Paraguay). Sin hora publicada, vale hasta que termina el día. */
export function yaPaso(f: Pick<FechaElegible, 'fecha' | 'hora'>, ahora: Date = new Date()): boolean {
  const [a, m, d] = f.fecha.split('-').map(Number);
  const [h, min] = (f.hora ?? '24:00').split(':').map(Number);
  return Date.UTC(a, m - 1, d, h + 3, min) <= ahora.getTime();
}

export interface PasoDelPlan<T> {
  clave: string;
  final: T;
  /** Días desde el final anterior del plan; null en el primero. */
  dias: number | null;
}

/** Los exámenes del plan (finales elegidos y todo lo que ya está en la agenda), por fecha y con los días entre uno y el siguiente. */
export function armarPlan<T extends FechaElegible>(finales: readonly T[]): PasoDelPlan<T>[] {
  const orden = sinRepetir(finales).sort((a, b) => a.fecha.localeCompare(b.fecha) || horaDe(a).localeCompare(horaDe(b)) || a.materia.localeCompare(b.materia, 'es') || a.llamado - b.llamado);
  return orden.map((f, i) => ({ clave: claveFinal(f), final: f, dias: i ? diasEntre(orden[i - 1].fecha, f.fecha) : null }));
}

/** "El mismo día", "Al día siguiente", "5 días después". */
export const textoSeparacion = (dias: number): string => (dias === 0 ? 'El mismo día' : dias === 1 ? 'Al día siguiente' : `${dias} días después`);

/** Los días en que el plan tiene dos finales o más. */
export function diasRepetidos<T extends FechaElegible>(plan: readonly PasoDelPlan<T>[]): string[] {
  return [...new Set(plan.filter((p) => p.dias === 0).map((p) => p.final.fecha))];
}

export type EstadoDelFinal = 'elegido' | 'en_agenda' | 'libre';

export interface MesDeFinales {
  clave: string;
  titulo: string;
  /** Semanas de lunes a domingo; null en los días que son de otro mes. */
  semanas: (string | null)[][];
}

/** Los meses que tienen algún final, en orden, con sus semanas para dibujar la grilla. */
export function mesesConFinales(fechas: readonly Pick<FechaElegible, 'fecha'>[]): MesDeFinales[] {
  return [...new Set(fechas.map((f) => f.fecha.slice(0, 7)))].sort().map((clave) => {
    const [a, m] = clave.split('-').map(Number);
    // Lunes = 0 … domingo = 6.
    const primero = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
    const cuantos = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const celdas: (string | null)[] = [...Array<null>(primero).fill(null), ...Array.from({ length: cuantos }, (_, i) => `${clave}-${String(i + 1).padStart(2, '0')}`)];
    while (celdas.length % 7) celdas.push(null);
    return { clave, titulo: tituloMes(clave), semanas: Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7)) };
  });
}

const PRIMERO: EstadoDelFinal[] = ['elegido', 'en_agenda', 'libre'];

/** Los estados de los finales de un día, primero los tuyos: es lo que dibuja la celda. */
export const marcasDelDia = (estados: readonly EstadoDelFinal[]): EstadoDelFinal[] => [...estados].sort((a, b) => PRIMERO.indexOf(a) - PRIMERO.indexOf(b));

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "martes 8 de diciembre". */
export function diaCompleto(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${DIAS_SEMANA[new Date(`${fecha}T00:00:00Z`).getUTCDay()]} ${d} de ${MESES[m - 1]}`;
}

/** Lo que lee el lector de pantalla en un día del calendario: "martes 8 de diciembre, 2 finales, 1 elegido, 1 en tu agenda". `otros`: exámenes de la agenda que no son de esta lista. */
export function etiquetaDelDia(fecha: string, estados: readonly EstadoDelFinal[], otros = 0): string {
  const de = (e: EstadoDelFinal) => estados.filter((x) => x === e).length;
  const elegidos = de('elegido');
  return [
    diaCompleto(fecha),
    estados.length ? (estados.length === 1 ? '1 final' : `${estados.length} finales`) : null,
    elegidos ? `${elegidos} ${elegidos === 1 ? 'elegido' : 'elegidos'}` : null,
    de('en_agenda') ? `${de('en_agenda')} en tu agenda` : null,
    otros ? `${otros === 1 ? 'otro examen' : `otros ${otros} exámenes`} de tu agenda` : null,
  ].filter(Boolean).join(', ');
}

/** Qué decir del recordatorio después de agregar: sin permiso del celular o con los recordatorios apagados no se promete el aviso. */
export function textoDelRecordatorio(sinPermiso: boolean, apagados: boolean, cuando = 'Te avisamos antes de la fecha.'): string {
  if (sinPermiso) return 'Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar aviso hasta que las actives en los ajustes del teléfono.';
  return apagados ? 'Tenés los recordatorios apagados en Perfil, así que no te va a llegar aviso.' : cuando;
}
