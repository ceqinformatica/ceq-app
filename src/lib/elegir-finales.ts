/**
 * Fechas de finales: elegir cuáles rendir y ver cómo quedan repartidos en el
 * calendario. Sin dependencias de React ni de Supabase, para probarlo con
 * node --test. Las fechas son días (AAAA-MM-DD) en hora de Paraguay.
 */
import { diasEntre, tituloMes } from './calendario.ts';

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

/** Los finales del plan (elegidos y los que ya están en la agenda), por fecha y con los días entre uno y el siguiente. */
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

/** Lo que lee el lector de pantalla en un día del calendario: "martes 8 de diciembre, 2 finales, 1 elegido, 1 en tu agenda". */
export function etiquetaDelDia(fecha: string, estados: readonly EstadoDelFinal[]): string {
  const de = (e: EstadoDelFinal) => estados.filter((x) => x === e).length;
  const elegidos = de('elegido');
  return [
    diaCompleto(fecha),
    estados.length === 1 ? '1 final' : `${estados.length} finales`,
    elegidos ? `${elegidos} ${elegidos === 1 ? 'elegido' : 'elegidos'}` : null,
    de('en_agenda') ? `${de('en_agenda')} en tu agenda` : null,
  ].filter(Boolean).join(', ');
}

/** Qué decir del recordatorio después de agregar: sin permiso del celular o con los recordatorios apagados no se promete el aviso. */
export function textoDelRecordatorio(sinPermiso: boolean, apagados: boolean, cuando = 'Te avisamos antes de la fecha.'): string {
  if (sinPermiso) return 'Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar aviso hasta que las actives en los ajustes del teléfono.';
  return apagados ? 'Tenés los recordatorios apagados en Perfil, así que no te va a llegar aviso.' : cuando;
}
