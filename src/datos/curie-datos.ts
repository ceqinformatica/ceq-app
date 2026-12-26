import { cargarMalla, type Malla } from './academico';
import { cargarAgenda, diaSemanaHoy, sinHora, type Agenda } from './agenda';
import { leerCache } from './cache';
import { cargarCalendario } from './calendario';
import { cargarMisFinales, fechaHoraFinal } from './finales-oficiales';
import { funcionActiva } from '../lib/ajustes-app';
import { avisoSinConexion } from '../lib/cache';
import { diaLibre, hoyPy, isoDeFecha, soloDiasLibres, textoDiaLibre } from '../lib/calendario';
import { diaPedido, fechaLarga, textoClases, textoExamenesDelDia, textoProximoExamen } from '../lib/curie-agenda';
import type { GrupoResumen, MateriaResumen } from '../lib/curie-datos';
import { buscarMateria, type Intencion } from '../lib/curie-entender';
import { preguntarCual, responderCarrera, responderMateria, textoFechasDeMateria } from '../lib/curie-respuestas';
import { esErrorDeRed } from '../lib/errores';
import { semestreTerminado } from '../lib/fin-semestre';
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

/** Carga algo y, sin internet, usa lo último que guardó la pantalla que lo muestra. `aviso`: de cuándo es esa copia. */
async function conCopia<T>(cargar: Promise<T>, clave: string, sirve: (copia: T) => boolean = () => true): Promise<{ valor: T; aviso: string | null }> {
  try {
    return { valor: await conLimite(cargar, 20000), aviso: null };
  } catch (e) {
    const copia = esErrorDeRed(e) ? await leerCache<T>(clave) : null;
    // Sin copia, el error llega a la pantalla ("Sin conexión…") y la pregunta queda escrita para reintentar.
    if (!copia || !sirve(copia.valor)) throw e;
    return { valor: copia.valor, aviso: avisoSinConexion(copia.guardado) };
  }
}

async function miAgenda(perfil: Quien): Promise<{ agenda: Agenda; aviso: string | null }> {
  const { valor, aviso } = await conCopia(cargarAgenda(perfil?.plan_id, perfil?.fin_clases), `agenda:${perfil?.plan_id}`);
  // La copia puede ser de antes del fin del semestre: el horario ya no vale.
  return { agenda: aviso && semestreTerminado(perfil?.fin_clases, hoyPy()) ? { ...valor, horarioDelPlan: [] } : valor, aviso };
}
const conAviso = (r: RespuestaLocal, aviso: string | null): RespuestaLocal => (aviso ? { ...r, texto: `${r.texto}\n\n${aviso}` } : r);

/**
 * Contesta una pregunta sobre la situación propia con los datos de la persona, sin la IA. Null si nombró algo que no
 * es una materia de su plan (o no hay fechas de esa materia): entonces la pregunta sigue a los textos del CEQ.
 */
export async function responderConMisDatos(que: Intencion, perfil: Quien): Promise<RespuestaLocal | null> {
  if (que.tipo === 'clases' || que.tipo === 'proximo_examen') {
    // El calendario es un extra (como en Inicio): si no se puede leer, se contesta sin él.
    const [{ agenda, aviso }, feriados] = await Promise.all([
      miAgenda(perfil),
      que.tipo === 'clases' ? conCopia(cargarCalendario(), 'calendario').then((c) => c.valor, () => []) : [],
    ]);
    const examenes = agenda.eventos.map((v) => ({ titulo: v.titulo, tipo: v.tipo, fecha: v.fecha, materia: v.materia_id ? agenda.nombres.get(v.materia_id) : null }));
    const hoy = diaSemanaHoy();
    if (que.tipo === 'proximo_examen') {
      // "¿Tengo examen mañana?": primero ese día, después el próximo.
      const pedidos = (que.dias ?? []).map((d) => {
        const { en, cuando } = diaPedido(d, hoy);
        const fecha = new Date();
        fecha.setDate(fecha.getDate() + en);
        return textoExamenesDelDia(examenes, fecha, sinHora, cuando) ?? `${cuando} no tenés exámenes en tu agenda.`;
      });
      const proximo = textoProximoExamen(examenes, new Date(), sinHora);
      return conAviso({ texto: [...pedidos, ...(pedidos.length && !examenes.some((e) => e.tipo === 'examen') ? [] : [proximo])].join('\n\n'), ir: AGENDA }, aviso);
    }
    const textos = (que.dias?.length ? que.dias : [{ en: 0 }]).map((d) => {
      const { dia, en, cuando } = diaPedido(d, hoy);
      const fecha = new Date();
      fecha.setDate(fecha.getDate() + en);
      const iso = isoDeFecha(fecha), libre = diaLibre(feriados, iso);
      // Sin ningún feriado cargado de ese año no se sabe si ese día hay clases: se avisa.
      const sinCalendario = !soloDiasLibres(feriados).some((f) => f.desde.slice(0, 4) === iso.slice(0, 4));
      const clases = agenda.horarioDelPlan.filter((h) => h.dia_semana === dia && !semestreTerminado(perfil?.fin_clases, iso)).map((h) => ({ ...h, titulo: h.titulo || (h.materia_id && agenda.nombres.get(h.materia_id)) || 'Clase' }));
      const partes = [textoClases(clases, cuando, libre && textoDiaLibre(libre), sinCalendario), textoExamenesDelDia(examenes, fecha, sinHora)];
      return partes.filter(Boolean).join('\n\n');
    });
    return conAviso({ texto: textos.join('\n\n'), ir: AGENDA }, aviso);
  }
  if (!perfil?.plan_id) return que.tipo === 'materia' ? null : SIN_PLAN;
  const { valor: malla, aviso } = await conCopia(cargarMalla(perfil.plan_id, perfil.carrera_id), `malla:${perfil.plan_id}`,
    // Una copia de antes de guardar los finales diría "te quedan los 3": no sirve (lo mismo que hace Finales).
    (copia) => copia.finalesBrutos !== undefined);
  if (que.tipo !== 'materia') return conAviso(responderCarrera(que.tipo, malla, que.niveles, que.sinPeriodo), aviso);
  const elegidas = buscarMateria(que.dicha, malla.materias);
  if (!elegidas.length) return null;
  if (que.accion !== 'cuando') return conAviso(responderMateria(que.accion, elegidas, malla), aviso);
  return preguntarCual(elegidas) ?? fechasDe(elegidas, perfil).catch(() => null);
}

/** "¿Cuándo rindo Física II?": lo que tiene en la agenda y las fechas de finales que publicó el CEQ. */
async function fechasDe(materias: { id: string; nombre: string }[], perfil: NonNullable<Quien>): Promise<RespuestaLocal | null> {
  const [{ agenda, aviso }, finales] = await Promise.all([
    miAgenda(perfil),
    // Sin internet no hay fechas publicadas, pero las de la agenda guardada sirven igual (con el aviso).
    funcionActiva('finales_fechas') ? conLimite(cargarMisFinales(perfil.carrera_id, perfil.plan_id), 20000).catch(() => null) : null,
  ]);
  const ahora = new Date();
  const hoy = new Date(new Date().setHours(0, 0, 0, 0));
  let hayPublicadas = false;
  const textos = materias.map((materia) => {
    const propios = agenda.eventos
      .filter((e) => e.tipo === 'examen' && e.materia_id === materia.id && new Date(e.fecha) >= (sinHora(e.fecha) ? hoy : ahora))
      .map((e) => `${e.titulo}: ${fechaLarga(new Date(e.fecha), sinHora(e.fecha))}`);
    const publicados = (finales?.fechas ?? [])
      .filter((f) => f.materiaId === materia.id && fechaHoraFinal(f) >= (f.hora ? ahora : hoy))
      .map((f) => `${textoLlamado(f.llamado)}: ${fechaLarga(fechaHoraFinal(f), !f.hora)}`);
    if (publicados.length) hayPublicadas = true;
    return textoFechasDeMateria(materia.nombre, propios, publicados);
  });
  if (!textos.some(Boolean)) return null;
  const texto = textos.map((t, i) => t ?? `De ${materias[i].nombre} no encontré ninguna fecha.`).join('\n\n');
  return conAviso({ texto, ir: hayPublicadas ? { ruta: '/finales-fechas', nombre: 'Fechas de finales' } : AGENDA }, aviso);
}
