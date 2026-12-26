/**
 * Diagrama de correlativas de la carrera: calcula dónde va cada caja y cada
 * línea. Las materias se ordenan por nivel (cada nivel en una o más filas de
 * hasta 6 cajas) en columnas fijas. Las líneas son rectas, con ángulos rectos,
 * y cada una tiene su propio carril: nunca se superponen ni pasan por detrás
 * de una caja, y cuando una cruza a otra hace un saltito. Funciones puras para
 * poder probarlas con `npm test`.
 */
import type { Materia, Prerrequisito } from './progreso';

export const ANCHO_CAJA = 150;
export const ALTO_CAJA = 60;
/** Máximo de cajas por fila: un nivel con más (por ejemplo, con muchas optativas) sigue en otra fila. */
export const COLUMNAS_MAXIMAS = 6;
/** Una materia que pide más correlativas que esto (por ejemplo "todo hasta el nivel 8") no dibuja sus líneas. */
export const MAXIMO_LINEAS_POR_MATERIA = 8;
const MARGEN_IZQ = 80;
const MARGEN_DER = 30;
const SEPARACION_COLUMNAS = 130;
const ARRIBA = 40;
/** Separación entre carriles (líneas horizontales) dentro de un espacio entre filas. */
const CARRIL = 10;
export const RADIO_SALTO = 6;
/** Separación entre puntos de salida (abajo de una caja) y de llegada (arriba de otra). */
const SALIDA = 20;
const LLEGADA_BASE = 13;
const LLEGADA_PASO = 18;
export const ALTO_PUNTA = 10;
const PASILLO_MINIMO = 52;

export type Punto = [number, number];

export interface CajaDiagrama {
  id: string;
  nivel: number;
  columna: number;
  x: number; // izquierda
  y: number; // arriba
  w: number;
  h: number;
  optativa: boolean;
}

/** Un pedazo recto de línea: desde (x, y) hacia la derecha (horizontal) o hacia abajo (vertical). */
export interface Tramo {
  x: number;
  y: number;
  largo: number;
  horizontal: boolean;
}

export interface LineaDiagrama {
  desde: string;
  hacia: string;
  tipo: 'firmada' | 'aprobada';
  /** Vértices del recorrido (de la salida de `desde` hasta donde empieza la punta en `hacia`). */
  puntos: Punto[];
  /** Los mismos tramos, ya cortados donde la línea salta sobre otra. */
  tramos: Tramo[];
  /** Centros de los saltitos (semicírculos de radio RADIO_SALTO sobre un tramo horizontal). */
  saltos: Punto[];
  /** Dónde apoya la punta de flecha (centro de arriba de la caja de destino). */
  punta: Punto;
}

export interface Diagrama {
  cajas: CajaDiagrama[];
  lineas: LineaDiagrama[];
  /** Una marca por nivel, en la primera fila de ese nivel. */
  niveles: { nivel: number; y: number }[];
  /** Materias que piden demasiadas correlativas y no dibujan líneas. */
  sinLineas: Set<string>;
  /** Correlativas que no se dibujan porque la materia que las pide quedó en una fila más arriba (optativas). */
  noDibujadas: Map<string, number>;
  ancho: number;
  alto: number;
}

interface Arista {
  a: string;
  b: string;
  tipo: 'firmada' | 'aprobada';
  larga: boolean;
  recta: boolean;
  gx: number;
  f1: number;
  f2: number;
  sx: number;
  ex: number;
  y1: number;
  riel: number;
  puntos: Punto[];
}

export function armarDiagrama(materias: Materia[], prerrequisitos: Prerrequisito[]): Diagrama {
  const existe = new Set(materias.map((m) => m.id));
  const info = new Map(materias.map((m) => [m.id, m]));
  const vistos = new Set<string>();
  const validas = prerrequisitos.filter((p) => {
    const k = `${p.requiereId}>${p.materiaId}`;
    if (!existe.has(p.materiaId) || !existe.has(p.requiereId) || p.materiaId === p.requiereId || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });

  // Filas: dentro de cada nivel, primero lo que no depende de otra materia del mismo nivel,
  // y las optativas al final; si no entran en una fila, siguen en otra.
  const requisitosDelNivel = (id: string) => validas.filter((p) => p.materiaId === id && info.get(p.requiereId)?.semestre === info.get(id)?.semestre).map((p) => p.requiereId);
  const profundidad = new Map<string, number>();
  const calcular = (id: string, camino: Set<string>): number => {
    const hecho = profundidad.get(id);
    if (hecho != null) return hecho;
    if (camino.has(id)) return 0; // ciclo en los datos
    camino.add(id);
    const d = 1 + Math.max(0, ...requisitosDelNivel(id).map((r) => calcular(r, camino)));
    camino.delete(id);
    profundidad.set(id, d);
    return d;
  };
  const niveles = [...new Set(materias.map((m) => m.semestre))].sort((a, b) => a - b);
  const filas: { nivel: number; ids: string[] }[] = [];
  for (const n of niveles) {
    const ids = materias
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => m.semestre === n)
      .sort((p, q) => calcular(p.m.id, new Set()) - calcular(q.m.id, new Set()) || Number(!!p.m.grupoOptativaId) - Number(!!q.m.grupoOptativaId) || p.i - q.i)
      .map(({ m }) => m.id);
    // Una materia que pide otra del mismo nivel va en una fila de más abajo.
    // Las optativas van en filas propias, separadas de las obligatorias.
    const esOpt = (id: string) => !!info.get(id)?.grupoOptativaId;
    let actual: string[] = [];
    for (const id of ids) {
      const pideDeLaFila = requisitosDelNivel(id).some((r) => actual.includes(r));
      const cambiaTipo = actual.length > 0 && esOpt(id) !== esOpt(actual[actual.length - 1]);
      if (actual.length >= COLUMNAS_MAXIMAS || pideDeLaFila || cambiaTipo) {
        filas.push({ nivel: n, ids: actual });
        actual = [];
      }
      actual.push(id);
    }
    if (actual.length) filas.push({ nivel: n, ids: actual });
  }
  const filaDe = new Map<string, number>();
  filas.forEach((f, i) => f.ids.forEach((id) => filaDe.set(id, i)));

  // Solo se dibuja hacia filas de más abajo (sin ciclos ni flechas hacia arriba), y las
  // materias que piden demasiado no dibujan líneas (el detalle queda en la ventanita).
  const dibujables = validas.filter((p) => (filaDe.get(p.requiereId) as number) < (filaDe.get(p.materiaId) as number));
  const cuantas = new Map<string, number>();
  for (const p of dibujables) cuantas.set(p.materiaId, (cuantas.get(p.materiaId) ?? 0) + 1);
  const sinLineas = new Set([...cuantas].filter(([, n]) => n > MAXIMO_LINEAS_POR_MATERIA).map(([id]) => id));
  const noDibujadas = new Map<string, number>();
  for (const p of validas) {
    if ((filaDe.get(p.requiereId) as number) >= (filaDe.get(p.materiaId) as number)) noDibujadas.set(p.materiaId, (noDibujadas.get(p.materiaId) ?? 0) + 1);
  }
  const aristasBase = dibujables.filter((p) => !sinLineas.has(p.materiaId));

  const columnas = Math.min(COLUMNAS_MAXIMAS, Math.max(4, ...filas.map((f) => f.ids.length)));
  const ancho = MARGEN_IZQ + columnas * ANCHO_CAJA + (columnas - 1) * SEPARACION_COLUMNAS + MARGEN_DER;
  const colX = (c: number) => MARGEN_IZQ + c * (ANCHO_CAJA + SEPARACION_COLUMNAS);

  // Columnas: cada materia lo más cerca posible de la columna promedio de las que pide,
  // así muchas líneas bajan derechas.
  const columna = new Map<string, number>();
  filas.forEach((fila, i) => {
    const ids = fila.ids;
    if (i === 0) {
      ids.forEach((id, j) => columna.set(id, j));
      return;
    }
    const pref = new Map<string, number | null>();
    for (const id of ids) {
      const cs = aristasBase.filter((p) => p.materiaId === id).map((p) => columna.get(p.requiereId)).filter((c): c is number => c != null);
      pref.set(id, cs.length ? cs.reduce((x, y) => x + y, 0) / cs.length : null);
    }
    if (ids.every((id) => pref.get(id) == null)) {
      ids.forEach((id, j) => columna.set(id, ids.length === 1 ? 0 : Math.round((j * (columnas - 1)) / (ids.length - 1))));
      return;
    }
    const ocupadas = new Set<number>();
    [...ids].filter((id) => pref.get(id) != null).sort((p, q) => (pref.get(p) as number) - (pref.get(q) as number)).forEach((id) => {
      let mejor = -1;
      let dist = Infinity;
      for (let c = 0; c < columnas; c++) {
        if (ocupadas.has(c)) continue;
        const d = Math.abs(c - (pref.get(id) as number));
        if (d < dist) { dist = d; mejor = c; }
      }
      columna.set(id, mejor);
      ocupadas.add(mejor);
    });
    for (const id of ids.filter((x) => pref.get(x) == null)) {
      for (let c = 0; c < columnas; c++) if (!ocupadas.has(c)) { columna.set(id, c); ocupadas.add(c); break; }
    }
  });
  const centroX = (id: string) => colX(columna.get(id) as number) + ANCHO_CAJA / 2;

  const aristas: Arista[] = aristasBase.map((p) => {
    const f1 = filaDe.get(p.requiereId) as number;
    const f2 = filaDe.get(p.materiaId) as number;
    return {
      a: p.requiereId, b: p.materiaId, tipo: p.tipo, larga: f2 - f1 > 1, f1, f2,
      recta: f2 - f1 === 1 && columna.get(p.requiereId) === columna.get(p.materiaId),
      gx: 0, sx: 0, ex: 0, y1: 0, riel: 0, puntos: [],
    };
  });

  // Carriles que necesita cada espacio entre filas (el espacio i va debajo de la fila i).
  const carriles = new Map<number, number>();
  const suma = (g: number) => carriles.set(g, (carriles.get(g) ?? 0) + 1);
  for (const e of aristas) {
    if (e.recta) continue;
    suma(e.f2 - 1);
    if (e.larga) suma(e.f1);
  }
  const altoEspacio = (g: number) => 40 + CARRIL * (carriles.get(g) ?? 0);
  const filaY: number[] = [];
  let y = ARRIBA;
  filas.forEach((_, i) => { filaY.push(y); y += ALTO_CAJA + altoEspacio(i); });
  const alto = filas.length ? filaY[filaY.length - 1] + ALTO_CAJA + 60 : ARRIBA + 60;

  // Pasillos verticales de las líneas largas: siempre en los espacios entre columnas (que
  // están libres de cajas en todas las filas) y sin pisar a otro pasillo de las mismas filas.
  const candidatos: number[] = [];
  const rango = (desde: number, hasta: number) => { for (let x = Math.ceil(desde); x <= hasta; x++) candidatos.push(x); };
  rango(PASILLO_MINIMO, colX(0) - 14);
  for (let c = 0; c < columnas - 1; c++) rango(colX(c) + ANCHO_CAJA + 14, colX(c + 1) - 14);
  rango(colX(columnas - 1) + ANCHO_CAJA + 14, ancho - 8);
  const usados: { gx: number; f1: number; f2: number }[] = [];
  for (const e of aristas) {
    if (!e.larga) continue;
    const choca = (gx: number) => usados.some((u) => Math.abs(u.gx - gx) < 7 && u.f1 <= e.f2 && e.f1 <= u.f2);
    let mejor = -1;
    let costo = Infinity;
    for (const gx of candidatos) {
      if (choca(gx)) continue;
      const c = Math.abs(gx - centroX(e.a)) + Math.abs(gx - centroX(e.b));
      if (c < costo) { costo = c; mejor = gx; }
    }
    if (mejor < 0) {
      // No quedan pasillos libres en esas filas: el más cercano aunque se junte con otro (nunca pisa una caja).
      for (const gx of candidatos) {
        const c = Math.abs(gx - centroX(e.a)) + Math.abs(gx - centroX(e.b));
        if (c < costo) { costo = c; mejor = gx; }
      }
    }
    e.gx = mejor;
    usados.push({ gx: mejor, f1: e.f1, f2: e.f2 });
  }

  // Puntos de salida y de llegada: separados, los de la izquierda a la izquierda.
  const clave = (e: Arista) => (e.larga ? e.gx : centroX(e.b));
  const claveOrigen = (e: Arista) => (e.larga ? e.gx : centroX(e.a));
  const repartir = (lista: Arista[], cx: number, key: (e: Arista) => number, base: number, paso: number, poner: (e: Arista, x: number) => void) => {
    const izq = lista.filter((e) => !e.recta && key(e) < cx).sort((p, q) => key(q) - key(p));
    const der = lista.filter((e) => !e.recta && key(e) >= cx).sort((p, q) => key(p) - key(q));
    lista.filter((e) => e.recta).forEach((e) => poner(e, cx));
    // Si son muchas, los puntos se juntan un poco para que entren en el ancho de la caja.
    const disponible = ANCHO_CAJA / 2 - 8;
    const mas = Math.max(izq.length, der.length);
    const pasoReal = mas > 1 && base + (mas - 1) * paso > disponible ? (disponible - base) / (mas - 1) : paso;
    izq.forEach((e, i) => poner(e, cx - base - i * pasoReal));
    der.forEach((e, i) => poner(e, cx + base + i * pasoReal));
  };
  const salen = new Map<string, Arista[]>();
  const entran = new Map<string, Arista[]>();
  for (const e of aristas) {
    salen.set(e.a, [...(salen.get(e.a) ?? []), e]);
    entran.set(e.b, [...(entran.get(e.b) ?? []), e]);
  }
  salen.forEach((l, id) => repartir(l, centroX(id), clave, SALIDA, SALIDA, (e, x) => { e.sx = x; }));
  entran.forEach((l, id) => repartir(l, centroX(id), claveOrigen, LLEGADA_BASE, LLEGADA_PASO, (e, x) => { e.ex = x; }));

  // Carriles: las líneas que van más lejos, más arriba (así quedan una dentro de otra, sin cruzarse).
  const usadosCarril = new Map<number, number>();
  const carril = (g: number) => {
    const k = usadosCarril.get(g) ?? 0;
    usadosCarril.set(g, k + 1);
    return filaY[g] + ALTO_CAJA + 20 + CARRIL * k;
  };
  aristas.filter((e) => e.larga).sort((p, q) => Math.abs(q.gx - q.sx) - Math.abs(p.gx - p.sx)).forEach((e) => { e.y1 = carril(e.f1); });
  const porEspacio = new Map<number, Arista[]>();
  for (const e of aristas) {
    if (e.recta) continue;
    porEspacio.set(e.f2 - 1, [...(porEspacio.get(e.f2 - 1) ?? []), e]);
  }
  porEspacio.forEach((l, g) => {
    l.sort((p, q) => Math.abs(q.ex - (q.larga ? q.gx : q.sx)) - Math.abs(p.ex - (p.larga ? p.gx : p.sx))).forEach((e) => { e.riel = carril(g); });
  });

  for (const e of aristas) {
    const sy = filaY[e.f1] + ALTO_CAJA;
    const ey = filaY[e.f2];
    e.puntos = e.recta
      ? [[e.sx, sy], [e.sx, ey - ALTO_PUNTA]]
      : e.larga
        ? [[e.sx, sy], [e.sx, e.y1], [e.gx, e.y1], [e.gx, e.riel], [e.ex, e.riel], [e.ex, ey - ALTO_PUNTA]]
        : [[e.sx, sy], [e.sx, e.riel], [e.ex, e.riel], [e.ex, ey - ALTO_PUNTA]];
  }

  // Saltitos: los tramos horizontales saltan por encima de los verticales de otras líneas.
  const verticales: { i: number; x: number; y1: number; y2: number }[] = [];
  aristas.forEach((e, i) => {
    for (let k = 0; k < e.puntos.length - 1; k++) {
      const [x1, ya] = e.puntos[k];
      const [x2, yb] = e.puntos[k + 1];
      if (x1 === x2) verticales.push({ i, x: x1, y1: Math.min(ya, yb), y2: Math.max(ya, yb) });
    }
  });
  const cortar = (e: Arista, i: number) => {
    const tramos: Tramo[] = [];
    const saltos: Punto[] = [];
    for (let k = 0; k < e.puntos.length - 1; k++) {
      const [x1, ya] = e.puntos[k];
      const [x2, yb] = e.puntos[k + 1];
      if (x1 === x2) {
        tramos.push({ x: x1, y: Math.min(ya, yb), largo: Math.abs(yb - ya), horizontal: false });
        continue;
      }
      const izq = Math.min(x1, x2);
      const der = Math.max(x1, x2);
      const cruces: number[] = [];
      for (const v of verticales.filter((w) => w.i !== i && w.y1 + 2 < ya && w.y2 - 2 > ya && w.x > izq + RADIO_SALTO + 1 && w.x < der - RADIO_SALTO - 1).map((w) => w.x).sort((p, q) => p - q)) {
        if (cruces.length && v - cruces[cruces.length - 1] < 2 * RADIO_SALTO + 2) continue;
        cruces.push(v);
      }
      let desde = izq;
      for (const x of cruces) {
        tramos.push({ x: desde, y: ya, largo: x - RADIO_SALTO - desde, horizontal: true });
        saltos.push([x, ya]);
        desde = x + RADIO_SALTO;
      }
      tramos.push({ x: desde, y: ya, largo: der - desde, horizontal: true });
    }
    return { tramos, saltos };
  };

  const cajas: CajaDiagrama[] = materias.map((m) => ({
    id: m.id, nivel: m.semestre, columna: columna.get(m.id) as number,
    x: colX(columna.get(m.id) as number), y: filaY[filaDe.get(m.id) as number], w: ANCHO_CAJA, h: ALTO_CAJA, optativa: !!m.grupoOptativaId,
  }));
  const lineas: LineaDiagrama[] = aristas.map((e, i) => ({
    desde: e.a, hacia: e.b, tipo: e.tipo, puntos: e.puntos, ...cortar(e, i), punta: [e.puntos[e.puntos.length - 1][0], filaY[e.f2]],
  }));
  const marcas: { nivel: number; y: number }[] = [];
  filas.forEach((f, i) => { if (!marcas.length || marcas[marcas.length - 1].nivel !== f.nivel) marcas.push({ nivel: f.nivel, y: filaY[i] }); });
  return { cajas, lineas, niveles: marcas, sinLineas, noDibujadas, ancho, alto };
}

/**
 * Lo que está pegado a una materia (pedido de Josie, 26/12): las que el plan
 * pide directamente para cursarla y las que la piden directamente a ella. Lo
 * que llega a través de otra no va: Termodinámica II no pide Termodinámica I,
 * pide Fisicoquímica, que sí la pide. Son las que lista "Ver detalles"; en el
 * diagrama son las del tono más fuerte (`pasosDe`).
 */
export function directasDe(id: string, relaciones: { desde: string; hacia: string }[]): { antes: Set<string>; despues: Set<string> } {
  const otras = relaciones.filter((l) => l.desde !== l.hacia);
  return {
    antes: new Set(otras.filter((l) => l.hacia === id).map((l) => l.desde)),
    despues: new Set(otras.filter((l) => l.desde === id).map((l) => l.hacia)),
  };
}

/**
 * A cuántos pasos está cada materia de la elegida (pedido de Josie, 26/12).
 * Las directas están a 1 paso, aunque sean de niveles distintos; lo que
 * habilitan esas, a 2, y así. Si se llega por dos caminos cuenta el más corto,
 * así una directa siempre se ve como directa. Hacia atrás, igual.
 */
export interface Pasos { antes: Map<string, number>; despues: Map<string, number> }

export function pasosDe(id: string, relaciones: { desde: string; hacia: string }[]): Pasos {
  const recorrer = (de: 'desde' | 'hacia', a: 'desde' | 'hacia') => {
    const vecinas = new Map<string, string[]>();
    for (const r of relaciones) vecinas.set(r[de], [...(vecinas.get(r[de]) ?? []), r[a]]);
    const pasos = new Map<string, number>([[id, 0]]);
    // Un Map se recorre en orden de llegada: las que se agregan se visitan después, por pasos.
    for (const [actual, n] of pasos) for (const v of vecinas.get(actual) ?? []) if (!pasos.has(v)) pasos.set(v, n + 1);
    pasos.delete(id);
    return pasos;
  };
  return { antes: recorrer('hacia', 'desde'), despues: recorrer('desde', 'hacia') };
}

/** Celestes que se distinguen bien en un celular: directa, 2 pasos y "3 o más" (el último junta todo lo que está más lejos). */
export const CANTIDAD_TONOS = 3;
/** Tono (desde 0, el más fuerte) de lo que está a esa cantidad de pasos. */
export const tonoDe = (pasos: number) => Math.min(pasos, CANTIDAD_TONOS) - 1;

/**
 * Lado y pasos de una flecha respecto de la elegida: los de la materia de su
 * punta más lejana. Solo cuentan las del camino más corto; las demás no se marcan.
 */
export function ramaDeLinea(l: { desde: string; hacia: string }, elegida: string, pasos: Pasos): { lado: 'antes' | 'despues'; pasos: number } | null {
  const a = (m: Map<string, number>, id: string) => (id === elegida ? 0 : m.get(id));
  const [antes, cerca] = [pasos.antes.get(l.desde), a(pasos.antes, l.hacia)];
  if (antes != null && cerca === antes - 1) return { lado: 'antes', pasos: antes };
  const [despues, previa] = [pasos.despues.get(l.hacia), a(pasos.despues, l.desde)];
  if (despues != null && previa === despues - 1) return { lado: 'despues', pasos: despues };
  return null;
}

/** Las materias de un nivel, en el orden en que se leen. */
export interface NivelDetalle { nivel: number; ids: string[] }

/**
 * Lo que muestra "Ver detalles": las directas de la materia, por nivel. Dentro
 * de un nivel van primero las obligatorias y después, por nombre.
 */
export function detallesDe(
  id: string,
  relaciones: { desde: string; hacia: string }[],
  materias: { id: string; nombre: string; nivel: number; optativa: boolean }[],
): { antes: NivelDetalle[]; despues: NivelDetalle[] } {
  const info = new Map(materias.map((m) => [m.id, m]));
  const porNivel = (ids: Set<string>): NivelDetalle[] => {
    const orden = [...ids].flatMap((x) => info.get(x) ?? []).sort((a, b) => a.nivel - b.nivel || Number(a.optativa) - Number(b.optativa) || a.nombre.localeCompare(b.nombre, 'es'));
    const res: NivelDetalle[] = [];
    for (const m of orden) {
      const ultimo = res[res.length - 1];
      if (ultimo?.nivel === m.nivel) ultimo.ids.push(m.id);
      else res.push({ nivel: m.nivel, ids: [m.id] });
    }
    return res;
  };
  const { antes, despues } = directasDe(id, relaciones);
  return { antes: porNivel(antes), despues: porNivel(despues) };
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Buscador del diagrama (M19, auditoría externa del 16/12): materias cuyo
 * nombre tiene todas las palabras escritas, sin importar tildes ni mayúsculas.
 * Primero las que empiezan con lo escrito, después las que tienen una palabra
 * que empieza así y al final el resto; dentro de cada grupo, por nombre.
 */
export function buscarMaterias(consulta: string, materias: { id: string; nombre: string }[], max = 6): string[] {
  const q = sinTildes(consulta);
  if (!q) return [];
  const palabras = q.split(' ');
  const puntaje = (nombre: string) => {
    const n = sinTildes(nombre);
    if (!palabras.every((p) => n.includes(p))) return -1;
    if (n.startsWith(q)) return 0;
    return n.split(' ').some((w) => w.startsWith(palabras[0])) ? 1 : 2;
  };
  return materias
    .map((m) => ({ m, p: puntaje(m.nombre) }))
    .filter((x) => x.p >= 0)
    .sort((a, b) => a.p - b.p || a.m.nombre.localeCompare(b.m.nombre, 'es'))
    .slice(0, max)
    .map((x) => x.m.id);
}

/**
 * Lugar que ocupan los controles sobre el lienzo (M19): a la derecha la
 * columna de botones, abajo la barra de la materia elegida y arriba la
 * leyenda o el buscador. El lienzo se puede correr hasta dejar su borde
 * libre de esos controles, y "centrar" usa el centro del espacio libre.
 */
export const RESERVA_CONTROLES = { derecha: 56, abajo: 64, arriba: 40 } as const;
/** Con una materia elegida la leyenda tiene dos filas: hasta dónde baja el lienzo para que no tape la primera fila de cajas. */
export const ARRIBA_CON_ELEGIDA = 58;

/** En un marco angosto (celular parado) "Ver detalles" va debajo del nombre, para no cortarlo, y la barra ocupa más alto. */
export const barraEnDosFilas = (anchoVista: number) => anchoVista < 480;
/** Lo que tapan abajo los controles. Con un nombre largo o letra grande la barra es más alta: ahí cuenta lo que mide (más 8 de margen de cada lado). */
export const reservaAbajo = (anchoVista: number, altoBarra = 0) => Math.max(barraEnDosFilas(anchoVista) ? 116 : RESERVA_CONTROLES.abajo, altoBarra ? altoBarra + 16 : 0);

/** Lo que mide la leyenda completa de una materia elegida, con la letra normal; si no entra al lado de la lupa, va abreviada. */
const ANCHO_LEYENDA = 222;
export const leyendaAbreviada = (anchoVista: number, letra: number) => anchoVista - RESERVA_CONTROLES.derecha - 8 < ANCHO_LEYENDA * letra;

/** Desplazamiento permitido en un eje: [mínimo, máximo] del origen del lienzo. Si entra, queda centrado en el espacio libre. */
export function limitesEje(tamLienzo: number, tamVista: number, margen: number, reservaInicio: number, reservaFin: number): [number, number] {
  const libre = tamVista - reservaInicio - reservaFin;
  if (tamLienzo + 2 * margen <= libre) {
    const centrado = reservaInicio + (libre - tamLienzo) / 2;
    return [centrado, centrado];
  }
  // El borde del final puede quedar justo antes de los controles; el del inicio, en el margen.
  return [tamVista - reservaFin - tamLienzo - margen, margen];
}
