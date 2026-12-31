/**
 * Fechas de finales: elegir cuáles rendir y verlos en el calendario. Sin dependencias de React ni de Supabase, para probarlo con
 * node --test. Las fechas son días (AAAA-MM-DD) en hora de Paraguay.
 */
import { rango, tituloMes } from './calendario.ts';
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

/**
 * Lo que se lee debajo de la materia: "2.º llamado - 08:00 - Aula 3". "2.º llamado" y "Lo rindo" no se parten entre dos renglones.
 * `loRindo` es para las filas sin casilla: con la tilde ya se ve, y repetirlo hacía crecer la fila al tocarla.
 */
export const detalleDelFinal = (f: Pick<FechaElegible, 'llamado' | 'hora'> & { aula: string | null }, loRindo: boolean): string =>
  [textoLlamado(f.llamado).replace(' ', '\u00a0'), f.hora?.slice(0, 5) ?? 'Sin hora', f.aula, loRindo && 'Lo\u00a0rindo'].filter(Boolean).join(' - ');

/** Renglones para un título de la agenda. El llamado va al final: con una materia de nombre largo, a los dos renglones no se vería. */
export const renglonesDelTitulo = (titulo: string): number | undefined => (/\d\.(?:er|º) llamado\)$/.test(titulo) ? undefined : 2);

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
/** "Cambió la fecha: antes era el 14 dic a las 08:00." */
export const textoFechaVieja = (vieja: Pick<FechaElegible, 'fecha' | 'hora'>): string => `Cambió la fecha: antes era el ${cuandoEs(vieja)}.`;
/** "Cambió la fecha de tu final de Física II: ahora es el 12 dic a las 08:00." Con varios llamados, todas las fechas nuevas. */
export function textoDelCambio(materia: string, nuevas: readonly Pick<FechaElegible, 'fecha' | 'hora'>[]): string {
  const cuales = nuevas.map((f) => `el ${cuandoEs(f)}`);
  if (cuales.length === 1) return `Cambió la fecha de tu final de ${materia}: ahora es ${cuales[0]}.`;
  return `Cambiaron las fechas de tus finales de ${materia}: ahora son ${cuales.slice(0, -1).join(', ')} y ${cuales.at(-1)}.`;
}

/** Ese final, tal cual, es el que está en la agenda (y no el de la otra carrera con el mismo título): se puede sacar de ahí. */
export const esElAgendado = (e: ExamenAgendado, f: FechaElegible & { materiaId: string | null }): boolean =>
  e.titulo === tituloEnAgenda(f) && e.materiaId === f.materiaId && e.fecha === f.fecha && e.hora === horaDe(f);

/** Los exámenes de la agenda que no son ninguno de esos finales y todavía no pasaron. */
export function otrosExamenes(agenda: readonly ExamenAgendado[], finales: readonly FechaElegible[], ahora: Date = new Date()): ExamenAgendado[] {
  return agenda.filter((e) => !yaPaso(e, ahora) && !finales.some((f) => tituloEnAgenda(f) === e.titulo && mismoMomento(e, f)));
}

/** Cuándo llega el aviso: los nuevos, un día antes; a los que solo se les cambió la fecha no se les toca el recordatorio. */
export function textoCuandoAvisa(nuevos: number, cambios: number): string {
  if (!nuevos) return 'El recordatorio queda como lo tenías.';
  return cambios ? 'Te avisamos un día antes de los que agregaste.' : `Te avisamos un día antes${nuevos === 1 ? '' : ' de cada uno'}.`;
}

/** Una fila por final: la misma mesa en dos aulas va en una sola, con las dos. */
export function juntarAulas<T extends FechaElegible & { aula: string | null }>(lista: readonly T[]): T[] {
  return sinRepetir(lista).map((f) => {
    const aulas = [...new Set(lista.filter((x) => x.aula && claveFinal(x) === claveFinal(f)).map((x) => x.aula))];
    return { ...f, aula: aulas.length ? aulas.join(' y ') : null };
  });
}

/** Ya pasó (hora de Paraguay). Sin hora publicada, vale hasta que termina el día. */
export function yaPaso(f: Pick<FechaElegible, 'fecha' | 'hora'>, ahora: Date = new Date()): boolean {
  const [a, m, d] = f.fecha.split('-').map(Number);
  const [h, min] = (f.hora ?? '24:00').split(':').map(Number);
  return Date.UTC(a, m - 1, d, h + 3, min) <= ahora.getTime();
}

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

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "martes 8 de diciembre". */
export function diaCompleto(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${DIAS_SEMANA[new Date(`${fecha}T00:00:00Z`).getUTCDay()]} ${d} de ${MESES[m - 1]}`;
}

/** "Mar 2 de febrero, 13:00 - Aula 7": una fecha en la ficha de la materia. */
export function cuandoRinde(f: Pick<FechaElegible, 'fecha' | 'hora'> & { aula: string | null }): string {
  const [dia, ...resto] = diaCompleto(f.fecha).split(' ');
  const corto = dia.slice(0, 3);
  return `${corto[0].toUpperCase()}${corto.slice(1)} ${resto.join(' ')}, ${f.hora?.slice(0, 5) ?? 'sin hora'}${f.aula ? ` - ${f.aula}` : ''}`;
}

/** Lo que lee el lector de pantalla en un día del calendario: "martes 8 de diciembre, hay 2 finales, vas a rendir 1". */
export function etiquetaDelDia(fecha: string, finales: number, aRendir: number): string {
  return [
    diaCompleto(fecha),
    finales ? `hay ${finales === 1 ? '1 final' : `${finales} finales`}` : null,
    aRendir ? `vas a rendir ${aRendir}` : null,
  ].filter(Boolean).join(', ');
}

/** Qué decir del recordatorio después de agregar: sin permiso del celular o con los recordatorios apagados no se promete el aviso. En la web, `sinPermiso` trae el texto (`sinAviso`). */
export function textoDelRecordatorio(sinPermiso: boolean | string, apagados: boolean, cuando = 'Te avisamos antes de la fecha.'): string {
  if (typeof sinPermiso === 'string' && !apagados) return sinPermiso;
  if (sinPermiso === true) return 'Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar aviso hasta que las actives en los ajustes del teléfono.';
  return apagados ? 'Tenés los recordatorios apagados en Perfil, así que no te va a llegar aviso.' : cuando;
}

/* ------------------------------------------------- por materia y por nivel */

/** Un nivel de la malla, las optativas (van juntas, como en Mi carrera) o lo publicado que no está en tu plan. */
export type ClaveNivel = number | 'optativas' | 'otras';
/** `nivel` puede faltar en lo guardado sin conexión por una versión anterior. */
export interface ConNivel { nivel?: number | null; optativa?: boolean }

export const nivelDe = (m: ConNivel): ClaveNivel => (m.optativa ? 'optativas' : m.nivel || 'otras');
export const textoNivel = (c: ClaveNivel): string => (c === 'optativas' ? 'Optativas' : c === 'otras' ? 'Otras' : `Nivel ${c}`);
const puesto = (c: ClaveNivel) => (c === 'optativas' ? 1000 : c === 'otras' ? 1001 : c);

/** Los niveles para elegir: todos los de tu plan, tengan fechas o no; al final las optativas y lo que no está en tu plan. */
export function nivelesParaElegir(plan: readonly ConNivel[], fechas: readonly ConNivel[]): ClaveNivel[] {
  const claves = new Set([...plan.map(nivelDe).filter((c) => c !== 'otras'), ...fechas.map(nivelDe)]);
  return [...claves].sort((a, b) => puesto(a) - puesto(b));
}

/** El nivel en que abre: donde tenés más materias cursando o firmadas (si empatan, el más bajo). Sin ninguna, el primero. */
export function nivelDeArranque(niveles: readonly ClaveNivel[], tuyas: readonly ConNivel[]): ClaveNivel | null {
  const cuantas = (c: ClaveNivel) => tuyas.filter((m) => nivelDe(m) === c).length;
  return niveles.reduce<ClaveNivel | null>((mejor, c) => (mejor == null || cuantas(c) > cuantas(mejor) ? c : mejor), null);
}

const enOrden = (a: FechaElegible, b: FechaElegible) => a.fecha.localeCompare(b.fecha) || horaDe(a).localeCompare(horaDe(b));

/** Cada materia una sola vez, con sus llamados en orden. Primero la que se rinde antes. */
export function porMateria<T extends FechaElegible & { materiaId?: string | null }>(finales: readonly T[]): { clave: string; materia: string; finales: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const f of finales) {
    const clave = f.materiaId ?? f.materia;
    grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
  }
  return [...grupos]
    .map(([clave, lista]) => ({ clave, materia: lista[0].materia, finales: lista.sort((a, b) => a.llamado - b.llamado || enOrden(a, b)) }))
    .sort((a, b) => enOrden([...a.finales].sort(enOrden)[0], [...b.finales].sort(enOrden)[0]) || a.materia.localeCompare(b.materia, 'es'));
}

/** "Mar 2 feb, 13:00". El día y la hora no se parten entre dos renglones. */
export function cuandoCorto(f: Pick<FechaElegible, 'fecha' | 'hora'>): string {
  const dia = diaCompleto(f.fecha).slice(0, 3);
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${rango(f.fecha, f.fecha)}, ${f.hora?.slice(0, 5) ?? 'sin hora'}`.replace(/ /g, '\u00a0').replace(',\u00a0', ', ');
}
