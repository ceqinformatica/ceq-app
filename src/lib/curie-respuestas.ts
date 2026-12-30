/**
 * Lo que Curie contesta sobre la carrera propia con los datos que ya tiene el celular (la malla con tus estados,
 * finales y notas). No pasa por la IA ni sale del celular. Puro: recibe los datos y devuelve el texto y adónde ir.
 * Usa las mismas cuentas que las pantallas (Finales que me quedan, Promedio y estadísticas, Mi carrera).
 */
import type { AccionMateria, Intencion, TipoIntencion } from './curie-entender.ts';
import { calcularEstadisticas, notasAprobadas, textoFaltanOptativas } from './estadisticas.ts';
import { LLAMADOS_POR_MATERIA, periodoDe, vigenciaPorConfirmar, type IntentoFinal } from './finales.ts';
import { efectoDeAprobar, elegiblesParaCursar, esSeminario, requisitosFaltantes, sinHistorial, type EstadoEstudiante, type EstadoMateria, type GrupoOptativas, type Materia, type Prerrequisito, type UnidadAvance } from './progreso.ts';
import { resumenFinales, type FinalBruto, type FinalesDeMateria } from './resumen-finales.ts';

/** Lo que hace falta de la malla (cargarMalla ya lo trae todo). */
export interface CarreraPropia {
  materias: Materia[];
  grupos: GrupoOptativas[];
  prerrequisitos: Prerrequisito[];
  estados: Map<string, EstadoEstudiante>;
  intentos: IntentoFinal[];
  finalesBrutos?: FinalBruto[];
  finalesPendientes?: string[];
  unidad: UnidadAvance;
}
export type Respuesta = { texto: string; ir: { ruta: string; nombre: string } };

/** Las preguntas que se contestan con la malla (las de agenda usan la agenda). */
export type TipoDeCarrera = Exclude<TipoIntencion, 'clases' | 'proximo_examen'>;

const MI_CARRERA = { ruta: '/carrera', nombre: 'Mi carrera' };
const FINALES = { ruta: '/finales-restantes', nombre: 'Finales que me quedan' };
const ESTADISTICAS = { ruta: '/estadisticas', nombre: 'Promedio y estadísticas' };

/** Cuántas materias se nombran en una lista antes de decir "y N más". */
const MAX_LISTA = 12;
const lista = (filas: string[], max = MAX_LISTA) => {
  // No tiene sentido "y 1 más": esa se nombra.
  const corte = filas.length > max + 1 ? max : filas.length;
  return filas.slice(0, corte).map((f) => `- ${f}`).join('\n') + (corte < filas.length ? `\n- y ${filas.length - corte} más` : '');
};
const cuantas = (n: number, una = 'materia', varias = 'materias') => `${n} ${n === 1 ? una : varias}`;
const coma = (n: number) => String(n).replace('.', ',');
const ordinal = (n: number) => `${n}.${n === 1 || n === 3 ? 'er' : 'º'}`;
/** "(5.º semestre)", con un espacio que no se corta al final del renglón. */
const enSemestre = (m: Materia) => `(${ordinal(m.semestre)}\u00a0semestre)`;
const juntar = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
const enNiveles = (niveles?: number[]) => (niveles ? ` del ${juntar(niveles.map(ordinal))} semestre` : '');
const porNivel = (a: Materia, b: Materia) => a.semestre - b.semestre || a.nombre.localeCompare(b.nombre);

const estadoDe = (c: CarreraPropia, id: string): EstadoMateria => c.estados.get(id)?.estado ?? 'pendiente';

/** Usó los tres finales pero no son tres aplazos (faltó a alguno, lo usó para regularizar): como en Finales, solo se dice eso. */
const agotados = (f: FinalesDeMateria) => !f.debeRecursar && f.restantes === 0 && !f.esperaNota;

/** Firmó hace más de dos periodos según sus finales: la app no sabe si la firma venció (el mismo aviso que en la materia). */
const firmaDudosa = (c: CarreraPropia, id: string, hoy = periodoDe()) => estadoDe(c, id) === 'firmada' && vigenciaPorConfirmar((c.finalesBrutos ?? []).filter((f) => f.materia_id === id), hoy) != null;

/** Una materia firmada en una lista, con lo que hay que saber de ella. */
function firmadaEnLista(m: Materia, c: CarreraPropia): string {
  if (esSeminario(m.nombre)) return `${m.nombre} (los seminarios no tienen final)`;
  const f = resumenFinales([m], c.estados, c.finalesBrutos ?? []).materias[0];
  const aviso = f?.debeRecursar ? 'hay que volver a cursarla' : f && agotados(f) ? `usaste los ${LLAMADOS_POR_MATERIA} finales` : f?.esperaNota ? 'esperás la nota' : firmaDudosa(c, m.id) ? CONFIRMAR_FIRMA : null;
  return aviso ? `${m.nombre} (${aviso})` : m.nombre;
}
const CONFIRMAR_FIRMA = 'confirmá si la firma sigue vigente';

/** Qué les falta a las firmadas de una lista. Los seminarios no tienen final: si hay uno, no se promete. */
const sinAprobar = (ms: Materia[]) => (ms.some((m) => esSeminario(m.nombre)) ? ' y sin aprobar' : ' con el final pendiente');

/** Qué le pasa a una materia con sus finales, en pocas palabras. */
const detalleFinal = (f: FinalesDeMateria) =>
  f.esperaNota ? 'rendiste y esperás la nota'
    : f.restantes == null ? 'falta ubicar un final para saber cuántos te quedan'
      : f.restantes === LLAMADOS_POR_MATERIA ? `te quedan los ${LLAMADOS_POR_MATERIA} finales`
        : `te ${f.restantes === 1 ? 'queda' : 'quedan'} ${f.restantes} de ${LLAMADOS_POR_MATERIA} finales`;

const SECRETARIA = 'Cómo sigue, consultalo en Secretaría Académica';

export const SIN_MATERIAS: Respuesta = {
  texto: 'Todavía no cargaste tus materias, así que no sé qué aprobaste ni qué te falta. Importá tu extracto del EALU, o marcalas una por una en Mi carrera, y preguntame de nuevo.',
  ir: { ruta: '/extracto', nombre: 'la importación del EALU' },
};

/** `sinPeriodo`: pidió "este semestre" de algo que no se guarda con fecha: se dice, y se contesta el total. */
export function responderCarrera(tipo: TipoDeCarrera, c: CarreraPropia, niveles?: number[], sinPeriodo = false): Respuesta {
  if (sinHistorial(c.estados.values())) return SIN_MATERIAS;
  const r = segunTipo(tipo, c, niveles);
  return sinPeriodo ? { ...r, texto: `No lo puedo separar por fecha, así que te digo el total.\n\n${r.texto}` } : r;
}

function segunTipo(tipo: TipoDeCarrera, c: CarreraPropia, niveles?: number[]): Respuesta {
  const est = calcularEstadisticas(c.materias, c.grupos, c.estados, c.intentos, c.unidad, c.finalesPendientes ?? []);
  const deNivel = (m: Pick<Materia, 'semestre'>) => !niveles || niveles.includes(m.semestre);
  const con = (e: EstadoMateria, ms = c.materias) => ms.filter((m) => estadoDe(c, m.id) === e && deNivel(m)).sort(porNivel);
  const obligatorias = c.materias.filter((m) => !m.grupoOptativaId);
  const nombres = (ms: Materia[]) => ms.map((m) => m.nombre);
  const donde = enNiveles(niveles);
  // Ninguna respuesta calla el semestre pedido: si el plan no tiene materias ahí, se dice.
  if (niveles && !c.materias.some(deNivel)) return { texto: `Tu plan no tiene materias${donde}.`, ir: MI_CARRERA };
  /** Los grupos de optativas a los que todavía les falta alguna. */
  const abiertos = new Set(est.progreso.optativas.filter((o) => o.aprobadas < o.exigidas).map((o) => o.grupo.id));

  switch (tipo) {
    case 'finales_pendientes': {
      const r = resumenFinales(c.materias.filter(deNivel), c.estados, c.finalesBrutos ?? []).materias;
      const recursar = r.filter((f) => f.debeRecursar), usados = r.filter(agotados);
      const rendir = r.filter((f) => !recursar.includes(f) && !usados.includes(f));
      const cursando = con('cursando').filter((m) => !esSeminario(m.nombre) && !r.some((f) => f.materiaId === m.id));
      const seminarios = con('firmada').filter((m) => esSeminario(m.nombre));
      const partes: string[] = [];
      if (rendir.length) partes.push(`Te falta aprobar el final de ${cuantas(rendir.length)}${donde}:\n${lista(rendir.map((f) => `${f.nombre}: ${detalleFinal(f)}${firmaDudosa(c, f.materiaId) ? `, pero ${CONFIRMAR_FIRMA}` : ''}`))}`);
      else if (usados.length || recursar.length) partes.push(`No tenés finales para rendir ahora${donde}.`);
      else partes.push(`No tenés finales pendientes${donde}${seminarios.length ? '' : ': no te figura ninguna materia firmada sin aprobar'}.`);
      if (recursar.length) partes.push(`${recursar.length === 1 ? 'Esta ya no la podés' : 'Estas ya no las podés'} rendir sin volver a ${recursar.length === 1 ? 'cursarla' : 'cursarlas'}, porque tenés ${LLAMADOS_POR_MATERIA} aplazos:\n${lista(recursar.map((f) => f.nombre))}`);
      if (usados.length) partes.push(`En ${usados.length === 1 ? 'esta' : 'estas'} ya usaste los ${LLAMADOS_POR_MATERIA} finales. ${SECRETARIA}:\n${lista(usados.map((f) => f.nombre))}`);
      if (seminarios.length) partes.push(`Además firmaste ${seminarios.length === 1 ? 'este seminario y te falta que figure aprobado' : 'estos seminarios y te falta que figuren aprobados'} (no llevan final):\n${lista(nombres(seminarios))}`);
      if (cursando.length) partes.push(`Además estás cursando ${cuantas(cursando.length)}${donde}: el final lo rendís cuando ${cursando.length === 1 ? 'la firmes' : 'las firmes'}.`);
      return { texto: partes.join('\n\n'), ir: r.length ? FINALES : MI_CARRERA };
    }
    case 'materias_pendientes': {
      const cursando = con('cursando'), firmadas = con('firmada'), pendientes = con('pendiente', obligatorias);
      const partes: string[] = [];
      if (niveles) {
        const n = cursando.length + firmadas.length + pendientes.length;
        if (!n) return { texto: `No te falta ninguna materia obligatoria${donde}${obligatorias.some(deNivel) ? ': ya las aprobaste' : ''}.`, ir: MI_CARRERA };
        partes.push(`${n === 1 ? 'Te falta' : 'Te faltan'} aprobar ${cuantas(n)}${donde}.`);
      } else {
        if (est.faltan === 0) return { texto: `No te falta ninguna materia: ya aprobaste las ${est.exigidas} que pide tu plan.`, ir: MI_CARRERA };
        partes.push(`Para recibirte ${est.faltan === 1 ? 'te falta' : 'te faltan'} aprobar ${cuantas(est.faltan)} de ${est.exigidas}.`);
      }
      if (cursando.length) partes.push(`Estás cursando ${cursando.length}:\n${lista(nombres(cursando))}`);
      if (firmadas.length) partes.push(`${firmadas.some((m) => esSeminario(m.nombre)) ? `Firmaste y te falta aprobar ${firmadas.length}` : `Firmaste y te falta el final de ${firmadas.length}`}:\n${lista(firmadas.map((m) => firmadaEnLista(m, c)))}`);
      if (pendientes.length) partes.push(`Todavía no cursaste ${pendientes.length}:\n${lista(pendientes.map((m) => (niveles ? m.nombre : `${m.nombre} ${enSemestre(m)}`)))}`);
      const opt = niveles ? null : textoOptativas(est.progreso);
      if (opt) partes.push(opt);
      return { texto: partes.join('\n\n'), ir: MI_CARRERA };
    }
    case 'por_firmar': {
      const f = con('cursando').filter((m) => !esSeminario(m.nombre));
      const sinCursar = con('pendiente', obligatorias).filter((m) => !esSeminario(m.nombre)).length;
      const resto = sinCursar ? `\n\nAparte, hay ${cuantas(sinCursar, 'materia obligatoria', 'materias obligatorias')}${donde} que todavía no cursaste.` : '';
      return f.length
        ? { texto: `Te falta firmar ${cuantas(f.length)} que estás cursando${donde}:\n${lista(nombres(f))}${resto}`, ir: { ruta: '/firma', nombre: 'Firma' } }
        : { texto: `No te figura ninguna materia cursando${donde}, así que ahora no tenés firmas en juego.${resto}`, ir: MI_CARRERA };
    }
    case 'puedo_cursar': {
      const ids = new Set(elegiblesParaCursar(c.materias.map((m) => m.id), c.prerrequisitos, c.estados));
      const libres = c.materias.filter((m) => ids.has(m.id) && deNivel(m)).sort(porNivel);
      // Las optativas de un grupo ya completo no hacen falta: no se ofrecen.
      const ob = libres.filter((m) => !m.grupoOptativaId), opt = libres.filter((m) => m.grupoOptativaId && abiertos.has(m.grupoOptativaId));
      if (!ob.length && !opt.length) return { texto: `Con lo que tenés aprobado y firmado hoy no se te abre ninguna materia nueva${donde}. Al firmar o aprobar las que llevás se van habilitando.`, ir: MI_CARRERA };
      const partes: string[] = [];
      if (ob.length) partes.push(`Por las correlativas, hoy podés cursar ${cuantas(ob.length)}${donde}:\n${lista(ob.map((m) => (niveles ? m.nombre : `${m.nombre} ${enSemestre(m)}`)))}`);
      if (opt.length) partes.push(`${ob.length ? 'También tenés' : 'Tenés'} ${cuantas(opt.length, 'optativa habilitada', 'optativas habilitadas')}${ob.length ? '' : donde}.`);
      partes.push('Cuáles se abren cada semestre lo define la Facultad.');
      return { texto: partes.join('\n\n'), ir: MI_CARRERA };
    }
    case 'materias_cursando': {
      if (niveles) {
        // "¿Qué materias tengo en segundo año?": puede ser las que lleva o las del plan. Van todas, cada una con su estado.
        const ms = c.materias.filter((m) => deNivel(m) && (!m.grupoOptativaId || estadoDe(c, m.id) !== 'pendiente')).sort(porNivel);
        const como = { aprobada: 'aprobada', firmada: 'firmada', cursando: 'cursando', pendiente: 'sin cursar' } as const;
        return { texto: `Tus materias${donde}:\n${lista(ms.map((m) => `${m.nombre}: ${como[estadoDe(c, m.id)]}`), 20)}`, ir: MI_CARRERA };
      }
      const cu = con('cursando'), f = con('firmada');
      if (!cu.length && !f.length) return { texto: 'No tenés materias marcadas como cursando ni firmadas. Marcalas desde Mi carrera o importá tu extracto del EALU.', ir: MI_CARRERA };
      const partes: string[] = [];
      if (cu.length) partes.push(`Estás cursando ${cuantas(cu.length)}:\n${lista(nombres(cu))}`);
      if (f.length) partes.push(`Firmadas${sinAprobar(f)}:\n${lista(f.map((m) => firmadaEnLista(m, c)))}`);
      return { texto: partes.join('\n\n'), ir: MI_CARRERA };
    }
    case 'aprobadas': {
      const a = con('aprobada');
      if (!a.length) return { texto: `Todavía no te figura ninguna materia aprobada${donde}.`, ir: MI_CARRERA };
      // Primero las últimas: son las que más se buscan.
      return { texto: `Aprobaste ${cuantas(a.length)}${donde || ` de las ${est.exigidas} que pide tu plan`}:\n${lista(nombres([...a].reverse()))}`, ir: MI_CARRERA };
    }
    case 'firmadas': {
      const f = con('firmada');
      return f.length
        ? { texto: `Tenés ${cuantas(f.length, 'materia firmada', 'materias firmadas')}${donde}${sinAprobar(f)}:\n${lista(f.map((m) => firmadaEnLista(m, c)))}`, ir: FINALES }
        : { texto: `No tenés materias firmadas con el final pendiente${donde}.`, ir: MI_CARRERA };
    }
    case 'notas': {
      const notas = notasAprobadas(c.materias, c.estados, c.intentos);
      const con2 = c.materias.filter((m) => notas.has(m.id) && deNivel(m)).sort(porNivel).reverse();
      if (!con2.length) return { texto: `Todavía no tenés notas de finales cargadas${donde}.`, ir: MI_CARRERA };
      return { texto: `Tus notas${donde}, de ${cuantas(con2.length, 'materia aprobada', 'materias aprobadas')}:\n${lista(con2.map((m) => `${m.nombre}: ${notas.get(m.id)}`))}`, ir: ESTADISTICAS };
    }
    case 'promedio': {
      // Con un semestre pedido, la misma cuenta que "Por nivel" en Estadísticas: solo las obligatorias, y todas pesan igual.
      const delNivel = new Set(obligatorias.filter(deNivel).map((m) => m.id));
      const e = niveles ? calcularEstadisticas(obligatorias.filter(deNivel), [], c.estados, c.intentos.filter((i) => delNivel.has(i.materiaId))) : est;
      if (e.promedio == null) return { texto: `Todavía no puedo sacar tu promedio${donde}: no tenés notas de finales cargadas.`, ir: ESTADISTICAS };
      const sin = e.promedioSinAplazos, cual = niveles ? `Tu promedio en las materias obligatorias${donde}` : 'Tu promedio';
      return { texto: e.aplazos && sin != null ? `${cual} es ${coma(e.promedio)} contando los aplazos, y ${coma(sin)} sin contarlos.` : `${cual} es ${coma(e.promedio)}.`, ir: ESTADISTICAS };
    }
    case 'avance': {
      if (niveles) {
        const n = (e: EstadoMateria) => con(e, obligatorias).length, todas = obligatorias.filter(deNivel).length;
        const otras = [n('firmada') ? `${n('firmada')} ${n('firmada') === 1 ? 'firmada' : 'firmadas'}` : null, n('cursando') ? `${n('cursando')} cursando` : null].filter((x): x is string => x != null);
        return { texto: `Aprobaste ${n('aprobada')} de las ${cuantas(todas, 'materia obligatoria', 'materias obligatorias')}${donde}.${otras.length ? ` Además tenés ${juntar(otras)}.` : ''}`, ir: MI_CARRERA };
      }
      const partes = [`Llevás ${coma(est.progreso.porcentaje)} % de la carrera: aprobaste ${est.exigidas - est.faltan} de ${cuantas(est.exigidas)}.`];
      const seminarios = con('firmada').filter((m) => esSeminario(m.nombre)).length, sinFinal = est.firmadas - seminarios;
      const hoy = [est.cursando ? `estás cursando ${est.cursando}` : null, sinFinal ? `tenés ${sinFinal === 1 ? '1 firmada' : `${sinFinal} firmadas`} sin el final` : null, seminarios ? `tenés ${seminarios === 1 ? '1 seminario firmado' : `${seminarios} seminarios firmados`} sin aprobar` : null].filter((x): x is string => x != null);
      if (hoy.length) partes.push(`Ahora ${juntar(hoy)}.`);
      if (est.promedio != null) partes.push(`Tu promedio es ${coma(est.promedio)}${est.aplazos ? ' contando los aplazos' : ''}.`);
      return { texto: partes.join(' '), ir: ESTADISTICAS };
    }
    case 'semestre': {
      const cu = [...new Set(con('cursando', obligatorias).map((m) => m.semestre))].sort((a, b) => a - b);
      const primero = est.nivelesPendientes[0];
      const partes = [
        cu.length ? `Estás cursando materias del ${juntar(cu.map(ordinal))} semestre de la malla.` : 'Ahora no te figura ninguna materia cursando.',
        primero ? `Lo primero que te queda por aprobar es del ${ordinal(primero)} semestre.` : 'Ya aprobaste todas las obligatorias.',
      ];
      return { texto: partes.join(' '), ir: MI_CARRERA };
    }
    case 'optativas': {
      if (!est.progreso.optativas.length) return { texto: 'Tu plan no pide optativas.', ir: MI_CARRERA };
      const ids = new Set(elegiblesParaCursar(c.materias.filter((m) => m.grupoOptativaId).map((m) => m.id), c.prerrequisitos, c.estados));
      const libres = c.materias.filter((m) => ids.has(m.id) && abiertos.has(m.grupoOptativaId!) && deNivel(m));
      const grupoDe = new Map(est.progreso.optativas.map((o) => [o.grupo.id, o.grupo.nombre]));
      const partes = [(niveles ? 'En toda la carrera, no solo en ese semestre:\n' : '') + est.progreso.optativas.map((o) => (o.aprobadas > o.exigidas ? `${o.grupo.nombre}: completo. Aprobaste ${o.aprobadas} y el plan pide ${o.exigidas}.` : `${o.grupo.nombre}: aprobaste ${o.aprobadas} de las ${o.exigidas} que pide el plan.`)).join('\n')];
      const llevas = c.materias.filter((m) => m.grupoOptativaId && deNivel(m) && ['cursando', 'firmada'].includes(estadoDe(c, m.id)));
      if (llevas.length) partes.push(`En camino${donde}:\n${lista(llevas.map((m) => { const x = estadoDe(c, m.id) === 'firmada' ? firmadaEnLista(m, c) : ''; return x && x !== m.nombre ? x : `${m.nombre} (${estadoDe(c, m.id)})`; }))}`);
      if (libres.length) partes.push(`Por las correlativas, hoy podés cursar${donde}:\n${lista(libres.map((m) => (est.progreso.optativas.length > 1 ? `${m.nombre} (${grupoDe.get(m.grupoOptativaId!)})` : m.nombre)))}`);
      return { texto: partes.join('\n\n'), ir: MI_CARRERA };
    }
    case 'aplazos': {
      const porMateria = new Map<string, number>();
      for (const i of c.intentos) if (i.nota < 2) porMateria.set(i.materiaId, (porMateria.get(i.materiaId) ?? 0) + 1);
      const con3 = c.materias.filter((m) => porMateria.has(m.id) && deNivel(m)).sort(porNivel);
      const total = con3.reduce((s, m) => s + porMateria.get(m.id)!, 0);
      if (!total) return { texto: `No te figura ningún aplazo cargado${donde}.`, ir: ESTADISTICAS };
      return { texto: `Te ${total === 1 ? 'figura 1 aplazo' : `figuran ${total} aplazos`}${donde || ' en total'}:\n${lista(con3.map((m) => `${m.nombre}: ${porMateria.get(m.id)}${estadoDe(c, m.id) === 'aprobada' ? ' (ya la aprobaste)' : ''}`))}`, ir: ESTADISTICAS };
    }
    case 'recursar': {
      const r = resumenFinales(c.materias.filter(deNivel), c.estados, c.finalesBrutos ?? []).materias.filter((f) => f.debeRecursar);
      return r.length
        ? { texto: `Tenés que volver a cursar ${cuantas(r.length)}${donde}, porque ${r.length === 1 ? 'tiene' : 'tienen'} ${LLAMADOS_POR_MATERIA} aplazos:\n${lista(r.map((f) => f.nombre))}`, ir: FINALES }
        : { texto: `Con los finales que cargaste, no tenés ninguna materia${donde} para volver a cursar.`, ir: FINALES };
    }
  }
}

/** Lo que falta de optativas, con la misma cuenta que Promedio y estadísticas: una de más en un grupo no tapa la que falta en otro. */
function textoOptativas(p: Parameters<typeof textoFaltanOptativas>[0]): string | null {
  const falta = textoFaltanOptativas(p);
  if (!falta) return null;
  return p.optativas.length === 1 ? `Y te ${falta.startsWith('1 ') ? 'falta' : 'faltan'} aprobar ${falta}.` : `Y de las optativas te falta aprobar ${falta}.`;
}

/** Más de estas y se pregunta de cuál habla, en vez de contestar por todas. */
const MAX_PARECIDAS = 4;

/** Si son demasiadas las que pueden ser, la pregunta para elegir; si no, null. */
export function preguntarCual(elegidas: Pick<Materia, 'nombre'>[]): Respuesta | null {
  return elegidas.length > MAX_PARECIDAS ? { texto: `¿De cuál me hablás? En tu plan encontré:\n${lista(elegidas.map((m) => m.nombre))}`, ir: MI_CARRERA } : null;
}

/** `elegidas`: las materias del plan que pueden ser la que nombró (buscarMateria), al menos una. */
export function responderMateria(accion: Exclude<AccionMateria, 'cuando'>, elegidas: Materia[], c: CarreraPropia): Respuesta {
  const ir = elegidas.length === 1 ? { ruta: `/materia/${elegidas[0].id}`, nombre: elegidas[0].nombre } : MI_CARRERA;
  return preguntarCual(elegidas) ?? { texto: elegidas.map((m) => deUna(accion, m, c)).join('\n\n'), ir };
}

function deUna(accion: Exclude<AccionMateria, 'cuando'>, m: Materia, c: CarreraPropia): string {
  const x = m.nombre, estado = estadoDe(c, m.id), nombreDe = new Map(c.materias.map((q) => [q.id, q.nombre]));
  const nota = notasAprobadas([m], c.estados, c.intentos).get(m.id);
  const final = resumenFinales([m], c.estados, c.finalesBrutos ?? []).materias[0];
  const aprobada = `Ya aprobaste ${x}${nota != null ? ` con ${nota}` : ''}.`;
  const sinFinal = `${x} no tiene final: los seminarios se aprueban sin firma ni examen.`;
  /** No la puede rendir más, y por qué. */
  const cerrada = final?.debeRecursar ? `Tenés ${LLAMADOS_POR_MATERIA} aplazos en ${x}: tenés que volver a cursarla.`
    : final && agotados(final) ? `Usaste los ${LLAMADOS_POR_MATERIA} finales de ${x}. ${SECRETARIA}.` : null;
  const dudosa = firmaDudosa(c, m.id);
  const vencio = 'Pero según tus registros usaste finales en dos semestres o más sin aprobar, y la firma puede haber vencido: confirmalo en Secretaría Académica.';
  const faltan = requisitosFaltantes(m.id, c.prerrequisitos, c.estados);
  const requisitos = () => lista(faltan.map((p) => `${p.tipo === 'aprobada' ? 'aprobar' : 'firmar'} ${nombreDe.get(p.requiereId) ?? 'otra materia'}${estadoDe(c, p.requiereId) === 'pendiente' ? '' : ` (la tenés ${estadoDe(c, p.requiereId)})`}`), 8);

  switch (accion) {
    case 'rendir':
    case 'requisitos_rendir':
      if (estado === 'aprobada') return aprobada;
      if (esSeminario(x)) return sinFinal;
      if (cerrada) return cerrada;
      if (final?.esperaNota) return `Ya rendiste ${x} y estás esperando la nota.`;
      if (estado === 'firmada' && dudosa) return `${x} la tenés firmada y ${final ? detalleFinal(final) : 'te quedan los finales'}. ${vencio}`;
      if (estado === 'firmada') return `${accion === 'rendir' ? 'Sí' : 'No te falta nada'}: ya podés rendir ${x}, porque la tenés firmada y ${final ? detalleFinal(final) : 'te quedan los finales'}. Fijate que la firma siga vigente.`;
      if (estado === 'cursando') return `Todavía no: estás cursando ${x}. Para rendir el final primero tenés que firmarla.`;
      return `Todavía no: ${x} te figura sin cursar. Para rendir el final primero hay que cursarla y firmarla.${faltan.length ? `\n\nY para cursarla te falta:\n${requisitos()}` : ' Por las correlativas ya la podés cursar.'}`;
    case 'cursar':
    case 'requisitos_cursar':
      if (estado === 'aprobada') return aprobada;
      if (cerrada) return cerrada;
      if (estado === 'firmada') return esSeminario(x) ? `${x} ya la hiciste. ${sinFinal}` : `${x} ya la tenés firmada: lo que te falta es el final.${dudosa ? ` ${vencio}` : ''}`;
      if (estado === 'cursando') return `${x} ya la estás cursando.`;
      return faltan.length ? `${accion === 'cursar' ? 'Todavía no. Para' : 'Para'} cursar ${x} te falta:\n${requisitos()}` : `${accion === 'cursar' ? 'Sí' : 'No te falta nada'}: por las correlativas ya podés cursar ${x} ${enSemestre(m)}.`;
    case 'habilita': {
      const e = efectoDeAprobar(m.id, c.prerrequisitos, c.estados);
      const n = (ids: string[]) => ids.map((id) => nombreDe.get(id) ?? '').filter(Boolean);
      const partes: string[] = [];
      if (e.ya.length) partes.push(`Ya las podés cursar o ya las cursaste:\n${lista(n(e.ya))}`);
      if (e.alFirmar.length) partes.push(`Se abren al firmarla:\n${lista(n(e.alFirmar))}`);
      if (e.alAprobar.length) partes.push(`Se abren al aprobarla:\n${lista(n(e.alAprobar))}`);
      if (e.faltanOtras.length) partes.push(`También la piden, pero esperan otras materias:\n${lista(n(e.faltanOtras.map((f) => f.id)))}`);
      return partes.length ? `Las materias que piden ${x}:\n\n${partes.join('\n\n')}` : `Ninguna materia de tu plan pide ${x}.`;
    }
    case 'nota':
      if (estado === 'aprobada') return nota != null ? `Aprobaste ${x} con ${nota}.` : esSeminario(x) ? `Aprobaste ${x}. ${sinFinal}` : `Aprobaste ${x}, pero no tiene la nota cargada.`;
      return `Todavía no aprobaste ${x}${final?.aplazos ? `, y te ${final.aplazos === 1 ? 'figura 1 aplazo' : `figuran ${final.aplazos} aplazos`}` : ''}.`;
    case 'finales':
      if (estado === 'aprobada') return aprobada;
      if (cerrada) return cerrada;
      if (esSeminario(x)) return sinFinal;
      if (!final) return `${x} todavía no la firmaste. Cuando la firmes vas a tener ${LLAMADOS_POR_MATERIA} finales.`;
      return `${x}: ${detalleFinal(final)}.${dudosa ? ` ${vencio}` : ''}`;
    case 'estado':
      if (estado === 'aprobada') return aprobada;
      if (cerrada) return cerrada;
      if (estado === 'firmada') return esSeminario(x) ? `${x} te figura firmada. ${sinFinal}` : `${x} la tenés firmada, no aprobada: ${final ? detalleFinal(final) : 'te falta el final'}.${dudosa ? ` ${vencio}` : ''}`;
      if (estado === 'cursando') return esSeminario(x) ? `${x} lo estás cursando. ${sinFinal}` : `${x} la estás cursando: todavía no la firmaste.`;
      return `${x} te figura sin cursar.`;
  }
}

/** Fechas de una materia: las de la agenda propia y las que publicó el CEQ. Null si no hay ninguna (se busca en los textos). */
export function textoFechasDeMateria(nombre: string, enAgenda: string[], publicadas: string[]): string | null {
  const partes: string[] = [];
  if (enAgenda.length) partes.push(`En tu agenda, de ${nombre}:\n${lista(enAgenda, 4)}`);
  if (publicadas.length) partes.push(`Finales publicados de ${nombre}:\n${lista(publicadas, 6)}`);
  return partes.length ? partes.join('\n\n') : null;
}

/** Lo que se agrega a un "no encontré" cuando la pregunta parecía de su carrera. */
export const OFRECER_CARRERA = 'Si preguntabas por tu carrera, eso te lo digo con tus materias. Probá así:\n- ¿Qué finales me faltan rendir?\n- ¿Qué materias me faltan?\n- ¿Puedo cursar Física II?';

export type IntencionDeCarrera = Extract<Intencion, { tipo: TipoDeCarrera }>;
