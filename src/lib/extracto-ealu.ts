/**
 * Lectura del extracto de "Notas finales" del sistema académico de la FCQ
 * (EALU). Recibe el texto del PDF (una fila por línea) y devuelve cada
 * fila con su fecha, acta y nota: las aprobadas y también los aplazos
 * (nota 1), si el extracto los trae. Funciones puras.
 *
 * Formato de cada fila, por ejemplo:
 *   10) Quimica Inorganica   07/12/2024   59727   4   (CUATRO)
 *   22) Fisicoquimica        16/06/2026   62042   65   3   (TRES)
 *   2)  Seminario I          25/06/2024   58559   APR(APROBADO)
 *   11) Fisica I             02/12/2024   59990   1   (UNO)        <- aplazo
 *
 * Una materia con aplazos puede aparecer en varias filas (un aplazo y
 * después la aprobada). Todavía no se probó con un extracto real que tenga
 * aplazos: las filas numeradas que no se entienden se devuelven en
 * `noLeidas` para mostrarlas en vez de perderlas en silencio.
 */
import { promedios, type IntentoFinal } from './finales.ts';
import type { EstadoEstudiante, EstadoMateria } from './progreso.ts';

export interface FilaExtracto {
  numero: number;
  nombre: string;
  /** AAAA-MM-DD, o null si la fila no trae fecha. */
  fecha: string | null;
  acta: string | null;
  /** Rendimiento 0-100 cuando el extracto lo trae. */
  puntaje: number | null;
  /** 1 a 5 (1 = aplazo), o null si es una materia aprobada sin nota (APR) o "completo" (C). */
  nota: number | null;
  /** Encabezado de bloque, ej. "QUINTO NIVEL" o "ASIGNATURAS OPTATIVAS". */
  bloque: string | null;
  optativa: boolean;
}

/** Un final al que no se presentó, como lo trae el extracto. */
export interface Ausente { nombre: string; fecha: string | null; texto: string }

export interface Extracto {
  carrera: string | null;
  plan: number | null;
  filas: FilaExtracto[];
  /** Promedio que informa el extracto. */
  promedio: number | null;
  /** Filas numeradas que no se pudieron entender (texto tal cual, sin espacios de más). */
  noLeidas: string[];
  /**
   * Filas de un final al que el estudiante no se presentó ("AUS (AUSENTE)"),
   * tal cual. Se leyeron bien: no son nota ni aplazo, así que no se importan
   * ni cuentan como filas sin leer.
   */
  ausentes?: Ausente[];
  /**
   * Números de fila que faltan dentro de un bloque marcado (COMPLETO): ahí
   * están todas las materias del nivel, así que un hueco es una fila que el
   * PDF partió o perdió. En los bloques (INCOMPLETO) los huecos son normales
   * (el EALU numera por la posición de la materia en el plan) y no se avisan.
   */
  saltos: number[];
}

/** La fecha existe en el calendario (no 31/02 ni 00/13). */
function fechaReal(a: number, m: number, d: number): boolean {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

const FILA = /^\s*(\d+)\)\s+(.+?)\s{2,}(?:(\d{2})\/(\d{2})\/(\d{4}))?\s*(\d+)?\s*(.*)$/;

export function leerExtracto(texto: string): Extracto {
  const lineas = texto.split(/\r?\n/);
  let carrera: string | null = null;
  let plan: number | null = null;
  let promedio: number | null = null;
  let bloque: string | null = null;
  let bloqueCompleto = false;
  const filas: FilaExtracto[] = [];
  // Números leídos (o vistos en filas que no se entendieron) por bloque completo.
  const numerosCompletos: Set<number>[] = [];
  const anotarNumero = (linea: string) => {
    const n = linea.match(/^\s*(\d+)\)/);
    if (n && bloqueCompleto) numerosCompletos[numerosCompletos.length - 1].add(Number(n[1]));
  };
  const noLeidas: string[] = [];
  const noSeEntiende = (l: string) => noLeidas.push(l.trim().replace(/\s+/g, ' '));
  const ausentes: Ausente[] = [];

  for (const cruda of lineas) {
    const linea = cruda.replace(/\s+$/, '');
    if (!linea.trim()) continue;

    const mc = linea.match(/CARRERA:\s*(.+?)\s*-\s*PLAN\s*(\d{4})/i);
    if (mc) {
      carrera = mc[1].trim();
      plan = Number(mc[2]);
      continue;
    }
    const mp = linea.match(/PROMEDIO:\s*([\d.,]+)/i);
    if (mp) {
      promedio = Number(mp[1].replace(',', '.'));
      continue;
    }
    const mb = linea.match(/^\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ ]+?)\s*\((COMPLETO|INCOMPLETO)\)\s*$/i);
    if (mb && !/^\s*\d+\)/.test(linea)) {
      bloque = mb[1].trim();
      bloqueCompleto = /^COMPLETO$/i.test(mb[2]);
      if (bloqueCompleto) numerosCompletos.push(new Set());
      continue;
    }

    anotarNumero(linea);
    const mf = linea.match(FILA);
    if (!mf) {
      if (/^\s*\d+\)/.test(linea)) noSeEntiende(linea);
      continue;
    }
    const [, num, nombreCrudo, dd, mm, aaaa, acta, resto] = mf;
    const optativa = /\(OPTATIVA\)/i.test(nombreCrudo) || /OPTATIVA/i.test(bloque ?? '');
    const nombre = nombreCrudo.replace(/\(OPTATIVA\)/i, '').trim();

    let puntaje: number | null = null;
    let nota: number | null = null;
    let actaLeida: string | null = acta ?? null;
    const r = resto.trim();
    // Ausente antes que la nota: "1 (AUSENTE)" no es un aplazo. Se leyó bien, pero no es nota:
    // se guarda aparte de las ilegibles, con su materia y su fecha.
    if (/\bAUS(?:ENTE)?\b/i.test(r)) {
      ausentes.push({
        nombre,
        fecha: aaaa && fechaReal(Number(aaaa), Number(mm), Number(dd)) ? `${aaaa}-${mm}-${dd}` : null,
        texto: linea.trim().replace(/\s+/g, ' '),
      });
      continue;
    }
    const conNota = r.match(/^(?:([\d.,]+)\s+)?([1-5])\s*\(/);
    if (!conNota && actaLeida && /^[1-5]$/.test(actaLeida) && /^\(/.test(r)) {
      // Fila sin número de acta: el número suelto era la nota ("1 (UNO)").
      nota = Number(actaLeida);
      actaLeida = null;
    } else if (conNota) {
      puntaje = conNota[1] != null ? Number(conNota[1].replace(',', '.')) : null;
      nota = Number(conNota[2]);
    } else if (!/^(APR|C\b)/i.test(r)) {
      noSeEntiende(linea); // fila que no se entiende: mejor no inventar, pero se avisa
      continue;
    }

    filas.push({
      numero: Number(num),
      nombre,
      // Una fecha imposible (31/02) se descarta en vez de hacer fallar el guardado.
      fecha: aaaa && fechaReal(Number(aaaa), Number(mm), Number(dd)) ? `${aaaa}-${mm}-${dd}` : null,
      acta: actaLeida,
      puntaje,
      nota,
      bloque,
      optativa,
    });
  }
  const saltos: number[] = [];
  for (const nums of numerosCompletos) {
    if (!nums.size) continue;
    const lista = [...nums];
    for (let n = Math.min(...lista) + 1; n < Math.max(...lista); n++) if (!nums.has(n)) saltos.push(n);
  }
  return { carrera, plan, filas, promedio, noLeidas, ausentes, saltos };
}

/** Minúsculas, sin tildes, sin signos y sin espacios de más. */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ROMANOS: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8' };
function tokens(s: string): string[] {
  return normalizar(s)
    .split(' ')
    .filter((t) => t && !['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'para', 'en', 'a'].includes(t))
    .map((t) => ROMANOS[t] ?? t);
}

/** Parecido entre dos nombres de materia, de 0 a 1 (coincidencia de palabras). */
export function parecido(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return 0;
  if (ta.join(' ') === tb.join(' ')) return 1;
  const sa = new Set(ta);
  const sb = new Set(tb);
  const comunes = [...sa].filter((t) => sb.has(t)).length;
  // Los números (I, II, III) tienen que coincidir: Física I no es Física II.
  const numA = ta.filter((t) => /^\d+$/.test(t)).join();
  const numB = tb.filter((t) => /^\d+$/.test(t)).join();
  if (numA !== numB) return 0;
  return comunes / new Set([...sa, ...sb]).size;
}

export interface Coincidencia<M> {
  fila: FilaExtracto;
  materia: M | null;
  /** 0 a 1. Por debajo de UMBRAL_SEGURO conviene que el estudiante confirme. */
  confianza: number;
}

export const UMBRAL_SEGURO = 0.75;

/**
 * Empareja cada fila del extracto con una materia del plan. Asigna primero
 * los pares más parecidos, así una coincidencia exacta ("Bioquímica") no se
 * la gana una parcial anterior ("Ingeniería Bioquímica").
 */
export function emparejar<M extends { id: string; nombre: string }>(
  filas: FilaExtracto[],
  materias: M[],
): Coincidencia<M>[] {
  // Las filas con el mismo nombre son la misma materia (un aplazo y después la aprobada):
  // se empareja una vez por nombre y todas esas filas reciben la misma materia.
  const grupos = new Map<string, number[]>();
  filas.forEach((fila, f) => {
    const k = claveNombre(fila.nombre);
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  });
  const primera = new Map<number, number>();
  for (const g of grupos.values()) for (const f of g) primera.set(f, g[0]);
  const pares: { f: number; m: M; p: number }[] = [];
  for (const g of grupos.values()) {
    const f = g[0];
    for (const m of materias) {
      const p = parecido(filas[f].nombre, m.nombre);
      if (p >= 0.5) pares.push({ f, m, p });
    }
  }
  pares.sort((a, b) => b.p - a.p || a.f - b.f);
  const usadas = new Set<string>();
  const elegida = new Map<number, { m: M; p: number }>();
  for (const { f, m, p } of pares) {
    if (elegida.has(f) || usadas.has(m.id)) continue;
    elegida.set(f, { m, p });
    usadas.add(m.id);
  }
  return filas.map((fila, f) => {
    const e = elegida.get(primera.get(f) ?? f);
    return e
      ? { fila, materia: e.m, confianza: Math.round(e.p * 100) / 100 }
      : { fila, materia: null, confianza: 0 };
  });
}

/**
 * Mismo nombre de materia en el extracto (sin tildes, mayúsculas ni números romanos).
 * Dos filas con el mismo nombre se toman como la misma materia. Si un plan
 * tuviera dos materias distintas con el mismo nombre (no pasa en los planes
 * cargados hoy), las dos filas irían a la misma y el estudiante tendría que
 * cambiar una con "Cambiar".
 */
export function claveNombre(nombre: string): string {
  return tokens(nombre).join(' ');
}

/**
 * Las filas que el estudiante dejó marcadas, listas para importar. Una
 * materia puede venir de varias filas con el mismo nombre (aplazos y la
 * aprobada); si dos filas con nombres distintos quedaron con la misma
 * materia, vale la primera.
 */
export function filasConfirmadas(
  renglones: { fila: FilaExtracto; materiaId: string | null; incluir: boolean }[],
): { fila: FilaExtracto; materia: { id: string } }[] {
  const nombreDe = new Map<string, string>();
  const out: { fila: FilaExtracto; materia: { id: string } }[] = [];
  for (const r of renglones) {
    if (!r.incluir || !r.materiaId) continue;
    const k = claveNombre(r.fila.nombre);
    const ya = nombreDe.get(r.materiaId);
    if (ya != null && ya !== k) continue;
    nombreDe.set(r.materiaId, k);
    out.push({ fila: r.fila, materia: { id: r.materiaId } });
  }
  return out;
}

export interface IntentoAImportar {
  materia_id: string;
  fecha: string | null;
  nota: number;
}

/** Un final ya guardado en la app, con lo necesario para compararlo con el EALU. */
export interface FinalGuardado {
  id: string;
  materia_id: string;
  fecha: string | null;
  nota: number | null;
  /** 'extracto' si ya vino de una importación (esos nunca chocan con el EALU). */
  origen?: 'manual' | 'extracto';
  nota_extracto?: number | null;
  tipo?: string;
  version?: number;
  /** Final de una cursada anterior (antes de volver a cursar la materia). */
  cursada_anterior?: boolean | null;
}

/** Cómo figura una materia en la app (para detectar notas aprobadas cargadas a mano). */
export interface EstadoGuardado {
  materia_id: string;
  estado: string;
  nota_final: number | null;
  /** true si la nota salió de un final cargado (no es una nota suelta). */
  nota_desde_final?: boolean;
}

/** Lo cargado a mano que no coincide con lo que dice el EALU de una materia. */
export interface Conflicto {
  materiaId: string;
  fila: FilaExtracto;
  /** Finales aprobados cargados a mano que difieren del EALU (se borran si gana el EALU). */
  propios: { id: string; version: number; nota: number; fecha: string | null }[];
  /** Nota con la que la materia figura aprobada a mano, si no viene de ningún final. */
  notaSuelta: number | null;
  /** Aplazos cargados: no chocan con el EALU y siempre se conservan. */
  aplazos: number;
}

export type Eleccion = 'ealu' | 'mio';

/**
 * Busca, entre las materias que se van a importar, las que ya tienen una
 * nota aprobada cargada a mano distinta de la del EALU. Solo cuentan las
 * filas aprobadas con nota: una fila sin nota (APR / completo) no discrepa
 * con nada, y un aplazo del EALU (nota 1) tampoco, porque no dice con qué
 * nota se aprobó. Los aplazos cargados a mano no son conflicto: se
 * conservan (reglas de aplazos) y la comparación de promedios avisa si
 * sobran. Una materia con varias filas da a lo sumo un conflicto.
 */
export function detectarConflictos(
  confirmadas: { fila: FilaExtracto; materia: { id: string } | null }[],
  finales: FinalGuardado[],
  estados: EstadoGuardado[],
): Conflicto[] {
  const aprobadasDe = new Map<string, FilaExtracto[]>();
  for (const { fila, materia } of confirmadas) {
    if (!materia || fila.nota == null || fila.nota < 2) continue;
    aprobadasDe.set(materia.id, [...(aprobadasDe.get(materia.id) ?? []), fila]);
  }
  const out: Conflicto[] = [];
  for (const [materiaId, filasOk] of aprobadasDe) {
    const fila = filasOk[0];
    // Lo cargado a mano es lo mismo que el EALU si la nota coincide con alguna de sus aprobadas (la fecha puede variar o faltar).
    const coincide = (n: number | null) => filasOk.some((f) => f.nota === n);
    const mios = finales.filter((f) => f.materia_id === materiaId && f.origen !== 'extracto' && (f.tipo == null || f.tipo === 'final') && f.nota != null);
    const aprobados = mios.filter((f) => (f.nota as number) >= 2);
    const distintos = aprobados.filter((f) => !coincide(f.nota));
    const aplazos = mios.length - aprobados.length;
    // Aprobada a mano con nota suelta (sin ningún final que la respalde).
    const est = estados.find((e) => e.materia_id === materiaId);
    const sueltaDistinta = est?.estado === 'aprobada' && est.nota_final != null && aprobados.length === 0 && !coincide(est.nota_final)
      && !est.nota_desde_final
      && !finales.some((f) => f.materia_id === materiaId && f.origen === 'extracto' && coincide(f.nota_extracto ?? f.nota));
    if (!distintos.length && !sueltaDistinta) continue;
    out.push({
      materiaId,
      fila,
      propios: distintos.map((f) => ({ id: f.id, version: f.version ?? 1, nota: f.nota as number, fecha: f.fecha })),
      notaSuelta: sueltaDistinta ? est!.nota_final : null,
      aplazos,
    });
  }
  return out;
}

export interface PlanImportacion {
  /** Finales a cargar: el trigger de la base aprueba la materia con su nota. */
  intentos: IntentoAImportar[];
  /** Materias aprobadas sin nota (APR o "completo"): se marcan aprobadas. */
  aprobadasSinNota: string[];
  /** Filas que ya estaban cargadas y se saltan (reimportar no duplica). */
  repetidas: number;
  /** Finales cargados a mano que se reemplazan por lo del EALU (con su versión, para no pisar cambios de otro dispositivo). */
  borrar: { id: string; version: number }[];
  /** Materias donde el estudiante eligió conservar lo suyo: no se toca nada. */
  conservadas: number;
}

/**
 * Qué cargar a partir de las coincidencias que el estudiante confirmó.
 * `existentes` son sus intentos de final ya guardados y `aprobadas` las
 * materias que ya figuran aprobadas. `conflictos` y `elecciones` dicen qué
 * hacer donde lo cargado a mano discrepa del EALU: por defecto manda el
 * EALU; con 'mio' esa materia queda como está.
 */
export function planDeImportacion(
  confirmadas: { fila: FilaExtracto; materia: { id: string } | null }[],
  existentes: { materia_id: string; fecha: string | null; nota: number }[],
  aprobadas: Set<string>,
  conflictos: Conflicto[] = [],
  elecciones: Record<string, Eleccion> = {},
): PlanImportacion {
  // Lo ya cargado con la misma nota no se repite (la fecha puede faltar o variar). Cada
  // intento guardado cubre una sola fila del extracto: dos aplazos iguales de la misma
  // materia son dos intentos y se cargan los dos (antes el segundo se tomaba por repetido).
  const libres = existentes.map((e) => ({ ...e, usado: false }));
  const plan: PlanImportacion = { intentos: [], aprobadasSinNota: [], repetidas: 0, borrar: [], conservadas: 0 };
  const choque = new Map(conflictos.map((c) => [c.materiaId, c]));
  // Una materia con varias filas (aplazos y la aprobada) se resuelve una sola vez.
  const resueltas = new Set<string>();
  for (const { fila, materia } of confirmadas) {
    if (!materia) continue;
    const c = choque.get(materia.id);
    if (c) {
      if ((elecciones[materia.id] ?? 'ealu') === 'mio') {
        if (!resueltas.has(materia.id)) plan.conservadas++;
        resueltas.add(materia.id);
        continue;
      }
      if (!resueltas.has(materia.id)) plan.borrar.push(...c.propios.map((p) => ({ id: p.id, version: p.version })));
      resueltas.add(materia.id);
    }
    if (fila.nota != null) {
      const candidatos = libres.filter((e) => !e.usado && e.materia_id === materia.id && e.nota === fila.nota);
      // Primero el de la misma fecha; si no, cualquiera con esa nota.
      const igual = candidatos.find((e) => fila.fecha != null && e.fecha === fila.fecha) ?? candidatos[0];
      if (igual) {
        igual.usado = true;
        plan.repetidas++;
      } else {
        plan.intentos.push({ materia_id: materia.id, fecha: fila.fecha, nota: fila.nota });
      }
    } else if (aprobadas.has(materia.id) || plan.aprobadasSinNota.includes(materia.id)) {
      plan.repetidas++;
    } else {
      plan.aprobadasSinNota.push(materia.id);
    }
  }
  return plan;
}

/** Un aplazo guardado en la app que el EALU no tiene. */
export interface AplazoDeMas {
  id: string;
  version: number;
  materiaId: string;
  fecha: string | null;
  /** De una cursada anterior: no se sabe si el EALU los lista. */
  cursadaAnterior: boolean;
}

export interface ComparacionPromedio {
  /** Promedio que dice el EALU (null si el PDF no lo trae). */
  ealu: number | null;
  /**
   * Cómo calcula el EALU su promedio, deducido de sus propias filas: 'con'
   * si cuenta los aplazos como 1, 'sin' si no los cuenta, null si no se
   * puede saber (el extracto no trae aplazos o no cuadra con ninguna).
   */
  formula: 'con' | 'sin' | null;
  /** El extracto trae al menos un aplazo. */
  ealuTraeAplazos: boolean;
  /** Promedio de la app con la fórmula de Estadísticas: con aplazos (cada aplazo cuenta como 1). */
  appConAplazos: number | null;
  /** Promedio de la app sin aplazos. */
  appSinAplazos: number | null;
  /** El de la app que se compara con el del EALU. */
  app: number | null;
  /** Cuál de los dos de la app se compara. */
  comparaCon: 'con' | 'sin';
  coincide: boolean;
  /** Aplazos guardados en la app que el EALU no tiene. */
  aplazosDeMas: AplazoDeMas[];
  /** Filas de aplazos del EALU que no van a quedar en la app (índice de la fila en el extracto). */
  aplazosQueFaltan: number[];
  /** Filas aprobadas del EALU que no se importan (índice de la fila). */
  aprobadasQueFaltan: number[];
  /** Materias aprobadas con nota en la app que no figuran en el EALU. */
  aprobadasSoloEnApp: string[];
  /** Materias donde el estudiante eligió conservar su nota en vez de la del EALU. */
  conservadas: number;
  /** Filas del PDF que no se pudieron leer, más las que faltan en la numeración de un nivel completo. */
  noLeidas: number;
  /** Finales a los que no se presentó (AUS): se leyeron bien y no cuentan en ningún promedio. */
  ausentes: number;
  /**
   * Materias donde el EALU dice ausente y en la app hay un aplazo cargado.
   * Esos aplazos no se ofrecen para quitar: si no rindió, va "No rendí".
   */
  aplazosConAusente: string[];
  /**
   * Se puede ofrecer quitar los aplazos de más solo si no hay ningún motivo
   * para dudar de que sobran (ver `motivoNoQuitar`).
   */
  puedeQuitarAplazos: boolean;
  /**
   * Por qué no se ofrece quitar los aplazos de más (null si se puede, o si no hay):
   * - 'ealuSinAplazos': el extracto no trae aplazos; no se sabe si el EALU los lista.
   * - 'aplazosSinUbicar': una fila de aplazo del EALU no quedó en ninguna materia
   *   del plan, así que el aplazo guardado que le corresponde parecería de más.
   * - 'filasSinLeer': hay filas que no se pudieron leer o que faltan en la
   *   numeración; una de ellas puede ser el aplazo que "sobra".
   * - 'formulaDesconocida': el promedio del EALU no cuadra con sus propias filas.
   * - 'yaCoincide': el promedio ya coincide contando esos aplazos; quitar uno lo rompería.
   * - 'ausenteSinUbicar': un ausente del EALU no quedó en ninguna materia del plan, así
   *   que si ese final se cargó como aplazo parecería de más.
   */
  motivoNoQuitar: 'ealuSinAplazos' | 'aplazosSinUbicar' | 'filasSinLeer' | 'formulaDesconocida' | 'yaCoincide' | 'ausenteSinUbicar' | null;
}

const promedioDe = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
/** El EALU muestra dos decimales (puede redondear o cortar): una centésima de diferencia es lo mismo. */
export const mismoPromedio = (a: number | null, b: number | null) => a != null && b != null && Math.abs(a - b) <= 0.0100001;

/**
 * Compara el promedio del EALU con el que la app tendría (o tiene) con lo
 * cargado, con la misma fórmula de Estadísticas, y busca por qué difieren.
 *
 * - `renglones`: cada fila del extracto con la materia asignada y si se importa.
 * - `finales` y `estados`: lo guardado en la app.
 * - `plan`: lo que se va a importar; null si ya se importó (se compara lo guardado tal cual).
 */
export function compararPromedios(params: {
  extracto: Pick<Extracto, 'filas' | 'promedio' | 'noLeidas' | 'ausentes'> & { saltos?: number[] };
  renglones: { fila: FilaExtracto; materiaId: string | null; incluir: boolean }[];
  materias: { id: string; nombre: string }[];
  finales: FinalGuardado[];
  estados: EstadoGuardado[];
  plan: PlanImportacion | null;
}): ComparacionPromedio {
  const { extracto, renglones, materias, finales, estados, plan } = params;
  const delPlan = new Set(materias.map((m) => m.id));

  // Lo que va a quedar guardado después de importar.
  const sacados = new Set(plan?.borrar.map((b) => b.id) ?? []);
  type Final = { id: string | null; version: number; materia_id: string; fecha: string | null; nota: number; anterior: boolean };
  const despues: Final[] = finales
    .filter((f) => !sacados.has(f.id) && (f.tipo ?? 'final') === 'final' && f.nota != null && delPlan.has(f.materia_id))
    .map((f) => ({ id: f.id, version: f.version ?? 1, materia_id: f.materia_id, fecha: f.fecha, nota: Number(f.nota), anterior: f.cursada_anterior === true }));
  for (const i of plan?.intentos ?? []) {
    if (delPlan.has(i.materia_id)) despues.push({ id: null, version: 1, materia_id: i.materia_id, fecha: i.fecha, nota: i.nota, anterior: false });
  }
  const estadoDe = new Map<string, EstadoEstudiante>();
  for (const e of estados) {
    if (delPlan.has(e.materia_id)) estadoDe.set(e.materia_id, { estado: e.estado as EstadoMateria, notaFinal: e.nota_final });
  }
  if (plan) {
    // Como el trigger de la base: un final aprobado aprueba la materia con la mejor nota.
    for (const i of plan.intentos) {
      if (i.nota < 2 || !delPlan.has(i.materia_id)) continue;
      const e = estadoDe.get(i.materia_id);
      const mejor = Math.max(i.nota, e?.estado === 'aprobada' ? e.notaFinal ?? 0 : 0);
      estadoDe.set(i.materia_id, { estado: 'aprobada', notaFinal: mejor });
    }
    for (const id of plan.aprobadasSinNota) {
      if (delPlan.has(id)) estadoDe.set(id, { estado: 'aprobada', notaFinal: null });
    }
  }
  const intentos: IntentoFinal[] = despues.map((f) => ({ materiaId: f.materia_id, nota: f.nota, fecha: f.fecha }));
  const prom = promedios(materias, estadoDe, intentos);

  // Cómo calcula el EALU: se prueba con sus propias filas.
  const notasEalu = extracto.filas.map((f) => f.nota).filter((n): n is number => n != null);
  const ealuTraeAplazos = notasEalu.some((n) => n < 2);
  const conE = promedioDe(notasEalu);
  const sinE = promedioDe(notasEalu.filter((n) => n >= 2));
  let formula: 'con' | 'sin' | null = null;
  if (ealuTraeAplazos) formula = mismoPromedio(extracto.promedio, conE) ? 'con' : mismoPromedio(extracto.promedio, sinE) ? 'sin' : null;

  let comparaCon: 'con' | 'sin';
  if (formula) comparaCon = formula;
  // Sin saber la fórmula, se compara con el de la app que coincida; si ninguno, con el principal (con aplazos).
  else comparaCon = !mismoPromedio(extracto.promedio, prom.conAplazos) && mismoPromedio(extracto.promedio, prom.sinAplazos) ? 'sin' : 'con';
  const app = comparaCon === 'con' ? prom.conAplazos : prom.sinAplazos;

  // Aplazos: cada fila de aplazo del EALU se empareja con un aplazo guardado de esa materia.
  // Primero, en todas las filas, los de la misma fecha; después los recién importados, los
  // guardados sin fecha y por último cualquiera. Los guardados que sobran no están en el EALU.
  const aplazosDeMas: AplazoDeMas[] = [];
  const aplazosQueFaltan: number[] = [];
  const filasAplazo = new Map<string, number[]>();
  renglones.forEach((r, i) => {
    if (r.fila.nota == null || r.fila.nota >= 2) return;
    if (!r.materiaId || !delPlan.has(r.materiaId)) aplazosQueFaltan.push(i);
    else filasAplazo.set(r.materiaId, [...(filasAplazo.get(r.materiaId) ?? []), i]);
  });
  // Ausentes del EALU: a qué materia van. Un aplazo guardado en esa materia puede ser ese mismo
  // final cargado como aplazo: no se ofrece quitarlo (si no rindió, va "No rendí").
  const ausentes = extracto.ausentes ?? [];
  // Si otra fila del extracto con el mismo nombre ya tiene materia (la que eligió el estudiante con
  // "Cambiar", o la emparejada), el ausente va a esa misma; si no, se empareja por nombre.
  const materiaElegida = new Map<string, string>();
  for (const r of renglones) if (r.materiaId && delPlan.has(r.materiaId)) materiaElegida.set(claveNombre(r.fila.nombre), r.materiaId);
  const sueltos = ausentes.filter((a) => !materiaElegida.has(claveNombre(a.nombre)));
  const ausentesUbicados = emparejar(sueltos.map((a) => ({ numero: 0, nombre: a.nombre, fecha: a.fecha, acta: null, puntaje: null, nota: null, bloque: null, optativa: false })), materias);
  const conAusente = new Set([
    ...ausentes.map((a) => materiaElegida.get(claveNombre(a.nombre))).filter((id): id is string => id != null),
    ...ausentesUbicados.filter((c) => c.materia && c.confianza >= UMBRAL_SEGURO).map((c) => c.materia!.id),
  ]);
  const ausenteSinUbicar = ausentesUbicados.some((c) => !c.materia || c.confianza < UMBRAL_SEGURO);
  const aplazosConAusente = new Set<string>();
  const conAplazos = new Set([...filasAplazo.keys(), ...despues.filter((f) => f.nota < 2).map((f) => f.materia_id)]);
  for (const m of conAplazos) {
    const libres = despues.filter((f) => f.materia_id === m && f.nota < 2);
    const pendientes: number[] = [];
    for (const i of filasAplazo.get(m) ?? []) {
      const fecha = renglones[i].fila.fecha;
      const k = libres.findIndex((f) => fecha != null && f.fecha === fecha);
      if (k >= 0) libres.splice(k, 1);
      else pendientes.push(i);
    }
    for (const i of pendientes) {
      let k = libres.findIndex((f) => f.id == null);
      // Un guardado sin fecha puede ser esa misma fila; uno con otra fecha, menos.
      if (k < 0) k = libres.findIndex((f) => f.fecha == null);
      if (k < 0 && libres.length) k = 0;
      if (k >= 0) libres.splice(k, 1);
      else aplazosQueFaltan.push(i);
    }
    for (const f of libres) {
      if (!f.id) continue;
      if (conAusente.has(m)) aplazosConAusente.add(m);
      else aplazosDeMas.push({ id: f.id, version: f.version, materiaId: m, fecha: f.fecha, cursadaAnterior: f.anterior });
    }
  }

  // Aprobadas del EALU que no se importan, y aprobadas de la app que el EALU no tiene.
  const aprobadasQueFaltan = renglones
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => (r.fila.nota == null || r.fila.nota >= 2) && (!r.incluir || !r.materiaId))
    .map(({ i }) => i);
  // Una materia que en el EALU solo tiene aplazos no figura aprobada ahí.
  const enEalu = new Set(renglones.filter((r) => r.incluir && r.materiaId && (r.fila.nota == null || r.fila.nota >= 2)).map((r) => r.materiaId as string));
  const aprobadasSoloEnApp = materias
    .filter((m) => {
      if (enEalu.has(m.id)) return false;
      const e = estadoDe.get(m.id);
      const aprobadoPorFinal = despues.some((f) => f.materia_id === m.id && f.nota >= 2) && (!e || e.estado === 'aprobada');
      const conNota = e?.estado === 'aprobada' && e.notaFinal != null && e.notaFinal >= 2;
      return aprobadoPorFinal || conNota;
    })
    .map((m) => m.id);

  const noLeidas = extracto.noLeidas.length + (extracto.saltos?.length ?? 0);
  const coincide = mismoPromedio(extracto.promedio, app);
  const motivoNoQuitar: ComparacionPromedio['motivoNoQuitar'] = !aplazosDeMas.length ? null
    : !ealuTraeAplazos ? 'ealuSinAplazos'
      : aplazosQueFaltan.length ? 'aplazosSinUbicar'
        : noLeidas ? 'filasSinLeer'
          : ausenteSinUbicar ? 'ausenteSinUbicar'
            : formula == null ? 'formulaDesconocida'
              : coincide && comparaCon === 'con' ? 'yaCoincide'
                : null;

  return {
    ealu: extracto.promedio,
    formula,
    ealuTraeAplazos,
    appConAplazos: prom.conAplazos,
    appSinAplazos: prom.sinAplazos,
    app,
    comparaCon,
    coincide,
    aplazosDeMas,
    aplazosQueFaltan: aplazosQueFaltan.sort((a, b) => a - b),
    aprobadasQueFaltan,
    aprobadasSoloEnApp,
    conservadas: plan?.conservadas ?? 0,
    noLeidas,
    ausentes: ausentes.length,
    aplazosConAusente: [...aplazosConAusente],
    puedeQuitarAplazos: aplazosDeMas.length > 0 && motivoNoQuitar == null,
    motivoNoQuitar,
  };
}
