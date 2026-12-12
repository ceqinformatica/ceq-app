/**
 * Aviso de Inicio: el CEQ publicó fechas de final de materias que tenés
 * firmadas y todavía no están en tu agenda. Una fila por materia, con todos
 * sus llamados, la de fecha más cercana primero.
 */

type Fecha = { materia: string; materiaId: string | null; estado: string | null; fecha: string; hora?: string | null; llamado: number };

export type AvisoFinales<T extends Fecha> = { materiaId: string; materia: string; fechas: T[]; primera: string };

export function avisosDeFinales<T extends Fecha>(fechas: T[], enAgenda: (f: T) => boolean, max = 3): AvisoFinales<T>[] {
  const grupos = new Map<string, T[]>();
  for (const f of fechas) {
    // Solo materias firmadas: con la firma podés rendir el final.
    if (f.estado !== 'firmada' || !f.materiaId || enAgenda(f)) continue;
    grupos.set(f.materiaId, [...(grupos.get(f.materiaId) ?? []), f]);
  }
  return [...grupos.entries()]
    .map(([materiaId, lista]) => {
      const orden = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.llamado - b.llamado);
      return { materiaId, materia: orden[0].materia, fechas: orden, primera: orden[0].fecha };
    })
    .sort((a, b) => a.primera.localeCompare(b.primera) || a.materia.localeCompare(b.materia, 'es'))
    .slice(0, max);
}
