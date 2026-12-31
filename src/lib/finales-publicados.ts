/**
 * Aviso de Inicio: el CEQ publicó fechas de final de materias que tenés
 * firmadas y todavía no están en tu agenda. Una fila por materia, con todos
 * sus llamados, la de fecha más cercana primero. Si ya agregaste un llamado de
 * la materia, elegiste cuál rendir: no se insiste con los otros hasta que ese pase.
 * Lo que sí se muestra siempre, y primero, es un final de tu agenda al que el
 * CEQ le cambió la fecha: republicar un horario no vuelve a notificar.
 */

import { yaPaso } from './elegir-finales.ts';

type Fecha = {
  materia: string; materiaId: string | null; estado: string | null; fecha: string; hora?: string | null; llamado: number; sinLlamados?: boolean;
  /** Lo que dice tu agenda de este llamado, si el CEQ ya no lo publica así. */
  cambio?: { fecha: string; hora: string | null } | null;
};

export type AvisoFinales<T extends Fecha> = {
  materiaId: string; materia: string; fechas: T[]; primera: string;
  /** El CEQ cambió la fecha de un final que tenés en la agenda: `fechas` trae solo los que cambiaron. */
  cambio: boolean;
};

/**
 * Una clave por cada fecha publicada. Un aviso ocultado solo vuelve si aparece
 * una fecha que no estaba (el CEQ publicó otra o cambió una); que una fecha pase
 * o ya esté en la agenda no lo hace reaparecer. Un cambio de fecha lleva
 * también la fecha vieja: no lo tapa haber ocultado antes ese llamado.
 */
export const clavesDeAviso = (a: Pick<AvisoFinales<Fecha>, 'materiaId' | 'fechas'>): string[] =>
  a.fechas.map((f) => `${a.materiaId}|${f.llamado}@${f.fecha}T${f.hora ?? ''}${f.cambio ? `<${f.cambio.fecha}T${f.cambio.hora ?? ''}` : ''}`);

/** Cuántos llamados distintos hay (dos mesas del mismo llamado cuentan una vez). */
export const cuantosLlamados = (a: Pick<AvisoFinales<Fecha>, 'fechas'>) => new Set(a.fechas.map((f) => f.llamado)).size;

export function avisosDeFinales<T extends Fecha>(
  fechas: T[],
  enAgenda: (f: T) => boolean,
  max = 3,
  ahora: Date = new Date(),
  ocultos: ReadonlySet<string> = new Set(),
): AvisoFinales<T>[] {
  const vigente = (f: T) => !yaPaso({ fecha: f.fecha, hora: f.hora ?? null }, ahora);
  const yaElegidas = new Set(fechas.filter((f) => f.materiaId && vigente(f) && (f.cambio || enAgenda(f))).map((f) => f.materiaId));
  const grupos = new Map<string, T[]>();
  for (const f of fechas) {
    // Sin llamados (3 aplazos o los 3 usados) ya no puede rendir: tiene que recursar. Y solo finales que todavía no pasaron.
    if (!f.materiaId || f.sinLlamados || !vigente(f)) continue;
    // Un cambio se avisa también si todavía la cursa: ya la tiene en la agenda. Lo nuevo, solo con la firma, que es con la que se rinde.
    const va = f.cambio ? f.estado === 'firmada' || f.estado === 'cursando' : f.estado === 'firmada' && !yaElegidas.has(f.materiaId);
    if (va) grupos.set(f.materiaId, [...(grupos.get(f.materiaId) ?? []), f]);
  }
  const avisos = [...grupos.entries()]
    .map(([materiaId, lista]) => {
      const orden = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.llamado - b.llamado);
      return { materiaId, materia: orden[0].materia, fechas: orden, primera: orden[0].fecha, cambio: orden.some((f) => f.cambio) };
    })
    .filter((a) => !clavesDeAviso(a).every((k) => ocultos.has(k)))
    .sort((a, b) => Number(b.cambio) - Number(a.cambio) || a.primera.localeCompare(b.primera) || a.materia.localeCompare(b.materia, 'es'));
  // El tope es para no llenar Inicio de fechas nuevas; los cambios van todos.
  return avisos.slice(0, Math.max(max, avisos.filter((a) => a.cambio).length));
}
