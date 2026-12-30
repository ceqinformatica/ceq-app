/**
 * Entregas con tilde: qué fechas de la agenda siguen pendientes y cuáles ya entregó. Sin React Native, para node --test.
 * `entregado_el` lo pone la base (migración 20261231030000). Mientras no esté aplicada, las fechas llegan sin esa
 * columna (undefined): no se ofrece marcar y todo se ve como antes.
 */
import { diasHasta } from './dia-actual.ts';
import type { EventoDb } from './tipos-db.ts';

/** Cuántos días después de su fecha sigue a la vista una entrega hecha. */
export const DIAS_ENTREGADAS = 30;

type Fecha = Pick<EventoDb, 'tipo' | 'fecha' | 'entregado_el' | 'usuario_id'>;

export const estaEntregada = (e: Pick<EventoDb, 'tipo' | 'entregado_el'>): boolean => e.tipo === 'entrega' && !!e.entregado_el;

/** true si se puede tocar "Ya lo entregué": es una entrega propia, está pendiente y la base ya sabe guardarlo. */
export const sePuedeEntregar = (e: Fecha): boolean => e.tipo === 'entrega' && e.usuario_id != null && e.entregado_el === null;

/**
 * true si se ofrece Deshacer: solo hasta el día de la entrega. Después, al quedar pendiente con la fecha pasada,
 * no aparecería en ninguna lista.
 */
export const sePuedeDeshacer = (e: Fecha, ahora = new Date()): boolean => estaEntregada(e) && diasHasta(e.fecha, ahora) >= 0;

/**
 * true si al editarla tiene que seguir siendo una entrega: ya la entregó y, con la fecha del formulario, está vencida.
 * Con otro tipo perdería la marca y no aparecería en ninguna lista.
 */
export const sigueComoEntrega = (e: Fecha, fechaNueva: string | null, ahora = new Date()): boolean =>
  estaEntregada(e) && diasHasta(fechaNueva ?? e.fecha, ahora) < 0;

/** Las entregas hechas que se muestran: primero la última que marcó. */
export const entregadasVisibles = <T extends Fecha>(eventos: readonly T[], ahora = new Date()): T[] =>
  eventos.filter((e) => estaEntregada(e) && diasHasta(e.fecha, ahora) >= -DIAS_ENTREGADAS)
    .sort((a, b) => b.entregado_el!.localeCompare(a.entregado_el!));

/** Pendientes (de hoy en adelante) por un lado y entregadas por el otro. */
export function separarEntregas<T extends Fecha>(eventos: readonly T[], ahora = new Date()): { pendientes: T[]; entregadas: T[] } {
  return {
    pendientes: eventos.filter((e) => !estaEntregada(e) && diasHasta(e.fecha, ahora) >= 0),
    entregadas: entregadasVisibles(eventos, ahora),
  };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Entregado hoy", "Entregado ayer" o "Entregado el 5 de abril". */
export function textoEntregado(iso: string, ahora = new Date()): string {
  const dias = diasHasta(iso, ahora);
  // Con el reloj del celular atrasado, "mañana" es hoy.
  if (dias >= 0) return 'Entregado hoy';
  if (dias === -1) return 'Entregado ayer';
  const f = new Date(iso);
  return `Entregado el ${f.getDate()} de ${MESES[f.getMonth()]}`;
}
