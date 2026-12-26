import { cargarMalla, type Malla } from './academico';
import { cargarAgenda, diaSemanaHoy, sinHora } from './agenda';
import { cargarMisFinales, fechaHoraFinal } from './finales-oficiales';
import { funcionActiva } from '../lib/ajustes-app';
import { diaPedido, fechaLarga, textoClases, textoProximoExamen } from '../lib/curie-agenda';
import type { GrupoResumen, MateriaResumen } from '../lib/curie-datos';
import { buscarMateria, type Intencion } from '../lib/curie-entender';
import { responderCarrera, responderMateria, textoFechasDeMateria } from '../lib/curie-respuestas';
import { textoLlamado } from '../lib/horario-finales';
import { conLimite } from '../lib/reintento';

export type DatosCarrera = { carrera: string | null; plan: string | null; materias: MateriaResumen[]; grupos: GrupoResumen[]; malla: Malla };

/** Materias del plan de la persona con su estado y nota, el avance de cada grupo de optativas y la malla entera (`malla` no sale del celular). */
export async function cargarDatosCarrera(planId: string, carreraId: string | null): Promise<DatosCarrera> {
  const malla = await cargarMalla(planId, carreraId);
  const materias: MateriaResumen[] = malla.materias.map((m) => {
    const e = malla.estados.get(m.id);
    return { nombre: m.nombre, semestre: m.semestre, estado: e?.estado ?? 'pendiente', nota: e?.estado === 'aprobada' ? (e.notaFinal ?? null) : null, optativa: !!m.grupoOptativaId };
  });
  const grupos: GrupoResumen[] = malla.grupos.map((g) => ({
    nombre: g.nombre,
    exigidas: g.cantidadExigida,
    aprobadas: malla.materias.filter((m) => m.grupoOptativaId === g.id && malla.estados.get(m.id)?.estado === 'aprobada').length,
  }));
  return { carrera: malla.carrera, plan: malla.plan?.nombre ?? null, materias, grupos, malla };
}

type Quien = { plan_id: string | null; carrera_id: string | null; fin_clases?: string | null } | null;
type RespuestaLocal = { texto: string; aviso?: boolean; ir: { ruta: string; nombre: string } };
const AGENDA = { ruta: '/agenda', nombre: 'Agenda' };
const SIN_PLAN: RespuestaLocal = { texto: 'Todavía no elegiste tu plan de estudios. Elegilo desde tu perfil y te contesto con tus materias.', aviso: true, ir: { ruta: '/perfil', nombre: 'Perfil' } };

/**
 * Contesta una pregunta sobre la situación propia con los datos de la persona, sin la IA. Null si nombró algo que no
 * es una materia de su plan (o no hay fechas de esa materia): entonces la pregunta sigue a los textos del CEQ.
 */
export async function responderConMisDatos(que: Intencion, perfil: Quien): Promise<RespuestaLocal | null> {
  if (que.tipo === 'clases') {
    const agenda = await conLimite(cargarAgenda(perfil?.plan_id, perfil?.fin_clases), 20000);
    const hoy = diaSemanaHoy();
    const textos = (que.dias?.length ? que.dias : [{ en: 0 }]).map((d) => {
      const { dia, cuando } = diaPedido(d, hoy);
      const clases = agenda.horarioDelPlan.filter((h) => h.dia_semana === dia).map((h) => ({ ...h, titulo: h.titulo || (h.materia_id && agenda.nombres.get(h.materia_id)) || 'Clase' }));
      return textoClases(clases, cuando);
    });
    return { texto: textos.join('\n\n'), ir: AGENDA };
  }
  if (que.tipo === 'proximo_examen') {
    const agenda = await conLimite(cargarAgenda(perfil?.plan_id, perfil?.fin_clases), 20000);
    return { texto: textoProximoExamen(agenda.eventos.map((v) => ({ titulo: v.titulo, tipo: v.tipo, fecha: v.fecha, materia: v.materia_id ? agenda.nombres.get(v.materia_id) : null })), new Date(), sinHora), ir: AGENDA };
  }
  if (!perfil?.plan_id) return que.tipo === 'materia' ? null : SIN_PLAN;
  if (que.tipo !== 'materia') {
    const { malla } = await conLimite(cargarDatosCarrera(perfil.plan_id, perfil.carrera_id), 20000);
    return responderCarrera(que.tipo, malla, que.niveles);
  }
  // Sin poder leer el plan no se sabe si era una materia: que sigan los textos del CEQ, como antes.
  const malla = await conLimite(cargarDatosCarrera(perfil.plan_id, perfil.carrera_id), 15000).then((d) => d.malla, () => null);
  if (!malla) return null;
  const elegidas = buscarMateria(que.dicha, malla.materias);
  if (!elegidas.length) return null;
  if (que.accion !== 'cuando') return responderMateria(que.accion, elegidas, malla);
  if (elegidas.length > 1) return null;
  return fechasDe(elegidas[0], perfil).catch(() => null);
}

/** "¿Cuándo rindo Física II?": lo que tiene en la agenda y las fechas de finales que publicó el CEQ. */
async function fechasDe(materia: { id: string; nombre: string }, perfil: NonNullable<Quien>): Promise<RespuestaLocal | null> {
  const [agenda, finales] = await conLimite(Promise.all([
    cargarAgenda(perfil.plan_id, perfil.fin_clases),
    funcionActiva('finales_fechas') ? cargarMisFinales(perfil.carrera_id, perfil.plan_id) : null,
  ]), 20000);
  const ahora = new Date();
  const hoy = new Date(new Date().setHours(0, 0, 0, 0));
  const propios = agenda.eventos
    .filter((e) => e.tipo === 'examen' && e.materia_id === materia.id && new Date(e.fecha) >= (sinHora(e.fecha) ? hoy : ahora))
    .map((e) => `${e.titulo}: ${fechaLarga(new Date(e.fecha), sinHora(e.fecha))}`);
  const publicados = (finales?.fechas ?? [])
    .filter((f) => f.materiaId === materia.id && fechaHoraFinal(f) >= (f.hora ? ahora : hoy))
    .map((f) => `${textoLlamado(f.llamado)}: ${fechaLarga(fechaHoraFinal(f), !f.hora)}`);
  const texto = textoFechasDeMateria(materia.nombre, propios, publicados);
  return texto ? { texto, ir: publicados.length ? { ruta: '/finales-fechas', nombre: 'Fechas de finales' } : AGENDA } : null;
}
