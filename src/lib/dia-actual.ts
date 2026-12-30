/**
 * Lo que depende de qué día es hoy, calculado al mostrarlo y no al cargarlo:
 * con la app abierta de un día para otro, o sin internet con lo guardado de
 * ayer, "Hoy" tiene que ser hoy. Sin React Native, para node --test.
 */
import { isoDeFecha } from './calendario.ts';
import { semestreTerminado } from './fin-semestre.ts';

const inicioDelDia = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();

/** Milisegundos que faltan para que cambie el día en el celular. */
export function msHastaManiana(ahora = new Date()): number {
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1).getTime() - ahora.getTime();
}

/** Días de hoy a esa fecha: 0 es hoy, -1 fue ayer. */
export function diasHasta(iso: string, ahora = new Date()): number {
  return Math.round((inicioDelDia(new Date(iso)) - inicioDelDia(ahora)) / 86400000);
}

/** "Hoy", "Mañana", "En 5 días" o "Ya pasó". */
export function cuentaRegresiva(iso: string, ahora = new Date()): string {
  const dias = diasHasta(iso, ahora);
  if (dias < 0) return 'Ya pasó';
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  return `En ${dias} días`;
}

/** Las fechas de hoy en adelante. Las de hoy siguen todo el día, como al cargar la agenda. */
export const fechasVigentes = <T extends { fecha: string }>(eventos: readonly T[], ahora = new Date()): T[] =>
  eventos.filter((e) => diasHasta(e.fecha, ahora) >= 0);

/** Las clases de hoy del horario semanal (1 = lunes … 7 = domingo). Ninguna si ya pasó el fin del semestre que eligió. */
export function clasesDeHoy<T extends { dia_semana: number }>(horario: readonly T[], finClases: string | null | undefined, ahora = new Date()): T[] {
  if (semestreTerminado(finClases, isoDeFecha(ahora))) return [];
  const dia = ((ahora.getDay() + 6) % 7) + 1;
  return horario.filter((h) => h.dia_semana === dia);
}
