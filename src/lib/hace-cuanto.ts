import { diasEntre, hoyPy } from './calendario.ts';

/**
 * "Hoy", "Ayer", "Hace 3 días" o la fecha (D/M/AAAA), por días de calendario
 * en hora de Paraguay: un aviso de ayer a las 23:00 visto hoy a las 08:00 es
 * de "Ayer", no de "Hoy" (antes se contaban bloques de 24 horas).
 */
export function haceCuanto(iso: string, ahora: Date = new Date()): string {
  const fecha = new Date(iso);
  if (isNaN(fecha.getTime())) return '';
  const dia = hoyPy(fecha);
  const dias = diasEntre(dia, hoyPy(ahora));
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 7) return `Hace ${dias} días`;
  const [a, m, d] = dia.split('-').map(Number);
  return `${d}/${m}/${a}`;
}
