/**
 * Aviso de Inicio: el CEQ publicó fechas de final de materias que tenés
 * firmadas y todavía no están en tu agenda. Una fila por materia, con todos
 * sus llamados, la de fecha más cercana primero. Si ya agregaste un llamado de
 * la materia, elegiste cuál rendir: no se insiste con los otros hasta que ese pase.
 */

type Fecha = { materia: string; materiaId: string | null; estado: string | null; fecha: string; hora?: string | null; llamado: number; sinLlamados?: boolean };

export type AvisoFinales<T extends Fecha> = { materiaId: string; materia: string; fechas: T[]; primera: string };

/**
 * Momento del final en hora de Paraguay (UTC-3 todo el año desde 2024; sin
 * hora, 07:00, como en la agenda). Un celular en otra zona horaria no deja de
 * mostrar el aviso antes de tiempo (B20).
 */
function momento(f: Pick<Fecha, 'fecha' | 'hora'>): number {
  const [a, m, d] = f.fecha.split('-').map(Number);
  const [h, min] = (f.hora ?? '07:00').split(':').map(Number);
  return Date.UTC(a, m - 1, d, h + 3, min);
}

/**
 * Una clave por cada fecha publicada. Un aviso ocultado solo vuelve si aparece
 * una fecha que no estaba (el CEQ publicó otra o cambió una); que una fecha pase
 * o ya esté en la agenda no lo hace reaparecer.
 */
export const clavesDeAviso = (a: Pick<AvisoFinales<Fecha>, 'materiaId' | 'fechas'>): string[] =>
  a.fechas.map((f) => `${a.materiaId}|${f.llamado}@${f.fecha}T${f.hora ?? ''}`);

/** Cuántos llamados distintos hay (dos mesas del mismo llamado cuentan una vez). */
export const cuantosLlamados = (a: Pick<AvisoFinales<Fecha>, 'fechas'>) => new Set(a.fechas.map((f) => f.llamado)).size;

export function avisosDeFinales<T extends Fecha>(
  fechas: T[],
  enAgenda: (f: T) => boolean,
  max = 3,
  ahora: Date = new Date(),
  ocultos: ReadonlySet<string> = new Set(),
): AvisoFinales<T>[] {
  const vigente = (f: T) => momento(f) > ahora.getTime();
  const yaElegidas = new Set(fechas.filter((f) => f.materiaId && vigente(f) && enAgenda(f)).map((f) => f.materiaId));
  const grupos = new Map<string, T[]>();
  for (const f of fechas) {
    // Solo materias firmadas: con la firma podés rendir el final. Y solo finales que todavía no pasaron.
    // Sin llamados (3 aplazos o los 3 usados) ya no puede rendir: tiene que recursar.
    if (f.estado !== 'firmada' || f.sinLlamados || !f.materiaId || yaElegidas.has(f.materiaId) || !vigente(f)) continue;
    grupos.set(f.materiaId, [...(grupos.get(f.materiaId) ?? []), f]);
  }
  return [...grupos.entries()]
    .map(([materiaId, lista]) => {
      const orden = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.llamado - b.llamado);
      return { materiaId, materia: orden[0].materia, fechas: orden, primera: orden[0].fecha };
    })
    .filter((a) => !clavesDeAviso(a).every((k) => ocultos.has(k)))
    .sort((a, b) => a.primera.localeCompare(b.primera) || a.materia.localeCompare(b.materia, 'es'))
    .slice(0, max);
}
