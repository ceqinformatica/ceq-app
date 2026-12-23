/**
 * Respuestas de Pasteur sobre la agenda propia: qué clases hay hoy y cuál es el próximo examen.
 * Puro: recibe los datos ya cargados y devuelve el texto.
 */
export type ClaseHoy = { titulo: string; hora_inicio: string; hora_fin: string; aula: string | null; dia_semana: number };
export type EventoAgenda = { titulo: string; tipo: string; fecha: string; materia?: string | null };

const hora = (t: string) => t.slice(0, 5);

export function textoClasesHoy(clases: ClaseHoy[]): string {
  if (clases.length === 0) return 'Hoy no tenés clases cargadas en tu agenda. Si te falta alguna, agregala desde la Agenda.';
  const ordenadas = [...clases].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  const filas = ordenadas.map((c) => `• ${hora(c.hora_inicio)} a ${hora(c.hora_fin)}: ${c.titulo}${c.aula ? ` (${c.aula})` : ''}`);
  return `Hoy tenés ${clases.length === 1 ? '1 clase' : `${clases.length} clases`}:\n${filas.join('\n')}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** `sinHora`: la fecha se cargó sin hora (la app la guarda a las 12:00:01). */
export function textoProximoExamen(eventos: EventoAgenda[], ahora: Date, sinHora: (iso: string) => boolean): string {
  const inicioDeHoy = new Date(ahora);
  inicioDeHoy.setHours(0, 0, 0, 0);
  const examenes = eventos
    .filter((e) => e.tipo === 'examen' && !Number.isNaN(new Date(e.fecha).getTime()) && new Date(e.fecha) >= (sinHora(e.fecha) ? inicioDeHoy : ahora))
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
  if (examenes.length === 0) return 'No tenés exámenes cargados en tu agenda de hoy en adelante. Cargalos desde la Agenda o mirá las fechas de finales del CEQ.';
  const e = examenes[0];
  const f = new Date(e.fecha);
  const dias = Math.round((new Date(f).setHours(0, 0, 0, 0) - inicioDeHoy.getTime()) / 86_400_000);
  const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
  const hh = sinHora(e.fecha) ? '' : ` a las ${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
  const nombre = e.materia && !e.titulo.toLowerCase().includes(e.materia.toLowerCase()) ? `${e.titulo} de ${e.materia}` : e.titulo;
  return `Tu próximo examen es ${nombre}: ${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}${hh} (${cuando}).`;
}
