/**
 * Diagrama de correlativas de la carrera: calcula dónde va cada caja y cada
 * línea. Las materias se ordenan por nivel (una fila por nivel) en columnas
 * fijas. Las líneas son rectas, con ángulos rectos, y cada una tiene su propio
 * carril: nunca se superponen ni pasan por detrás de una caja, y cuando una
 * cruza a otra hace un saltito. Funciones puras para poder probarlas con `npm test`.
 */
import type { Materia, Prerrequisito } from './progreso';

export const ANCHO_CAJA = 150;
export const ALTO_CAJA = 60;
const MARGEN_IZQ = 80;
const MARGEN_DER = 30;
const SEPARACION_COLUMNAS = 130;
const ARRIBA = 40;
/** Separación entre carriles (líneas horizontales) dentro de un espacio entre filas. */
const CARRIL = 10;
const SALTO = 6;
/** Separación entre puntos de salida (abajo de una caja) y de llegada (arriba de otra). */
const SALIDA = 16;
const LLEGADA_BASE = 9;
const LLEGADA_PASO = 18;
const PUNTA = 9;

export type Punto = [number, number];

export interface CajaDiagrama {
  id: string;
  nivel: number;
  columna: number;
  x: number; // izquierda
  y: number; // arriba
  w: number;
  h: number;
}

export interface LineaDiagrama {
  desde: string;
  hacia: string;
  tipo: 'firmada' | 'aprobada';
  /** Vértices del recorrido (de la salida de `desde` hasta la punta en `hacia`). */
  puntos: Punto[];
  /** Trazado SVG con los saltitos donde cruza a otras líneas. */
  d: string;
  /** Dónde apoya la punta de flecha (centro de arriba de la caja de destino). */
  punta: Punto;
}

export interface Diagrama {
  cajas: CajaDiagrama[];
  lineas: LineaDiagrama[];
  niveles: { nivel: number; y: number }[];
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
  const aristasBase = prerrequisitos.filter((p) => {
    const k = `${p.requiereId}>${p.materiaId}`;
    if (!existe.has(p.materiaId) || !existe.has(p.requiereId) || p.materiaId === p.requiereId || vistos.has(k)) return false;
    // Solo hacia niveles más altos: así no hay ciclos ni flechas hacia arriba.
    if ((info.get(p.requiereId)?.semestre ?? 0) >= (info.get(p.materiaId)?.semestre ?? 0)) return false;
    vistos.add(k);
    return true;
  });

  // Filas: un nivel por fila, en orden.
  const niveles = [...new Set(materias.map((m) => m.semestre))].sort((a, b) => a - b);
  const porNivel = new Map<number, Materia[]>();
  for (const m of materias) porNivel.set(m.semestre, [...(porNivel.get(m.semestre) ?? []), m]);
  const columnas = Math.max(4, ...[...porNivel.values()].map((v) => v.length));
  const ancho = MARGEN_IZQ + columnas * ANCHO_CAJA + (columnas - 1) * SEPARACION_COLUMNAS + MARGEN_DER;
  const colX = (c: number) => MARGEN_IZQ + c * (ANCHO_CAJA + SEPARACION_COLUMNAS);

  // Columnas: cada materia lo más cerca posible de la columna promedio de las que pide,
  // así muchas líneas bajan derechas.
  const columna = new Map<string, number>();
  niveles.forEach((n, i) => {
    const fila = porNivel.get(n) ?? [];
    if (i === 0) {
      fila.forEach((m, j) => columna.set(m.id, j));
      return;
    }
    const pref = new Map<string, number | null>();
    for (const m of fila) {
      const cs = aristasBase.filter((p) => p.materiaId === m.id).map((p) => columna.get(p.requiereId)).filter((c): c is number => c != null);
      pref.set(m.id, cs.length ? cs.reduce((x, y) => x + y, 0) / cs.length : null);
    }
    if (fila.every((m) => pref.get(m.id) == null)) {
      fila.forEach((m, j) => columna.set(m.id, fila.length === 1 ? 0 : Math.round((j * (columnas - 1)) / (fila.length - 1))));
      return;
    }
    const ocupadas = new Set<number>();
    [...fila].filter((m) => pref.get(m.id) != null).sort((p, q) => (pref.get(p.id) as number) - (pref.get(q.id) as number)).forEach((m) => {
      let mejor = -1;
      let dist = Infinity;
      for (let c = 0; c < columnas; c++) {
        if (ocupadas.has(c)) continue;
        const d = Math.abs(c - (pref.get(m.id) as number));
        if (d < dist) { dist = d; mejor = c; }
      }
      columna.set(m.id, mejor);
      ocupadas.add(mejor);
    });
    for (const m of fila.filter((x) => pref.get(x.id) == null)) {
      for (let c = 0; c < columnas; c++) if (!ocupadas.has(c)) { columna.set(m.id, c); ocupadas.add(c); break; }
    }
  });
  const centroX = (id: string) => colX(columna.get(id) as number) + ANCHO_CAJA / 2;
  const nivelDe = (id: string) => info.get(id)?.semestre as number;
  const filaDe = (n: number) => niveles.indexOf(n);

  const aristas: Arista[] = aristasBase.map((p) => {
    const dn = filaDe(nivelDe(p.materiaId)) - filaDe(nivelDe(p.requiereId));
    return {
      a: p.requiereId, b: p.materiaId, tipo: p.tipo, larga: dn > 1,
      recta: dn === 1 && columna.get(p.requiereId) === columna.get(p.materiaId),
      gx: 0, sx: 0, ex: 0, y1: 0, riel: 0, puntos: [],
    };
  });

  // Carriles que necesita cada espacio entre filas (el espacio i va debajo de la fila i).
  const carriles = new Map<number, number>();
  const suma = (g: number) => carriles.set(g, (carriles.get(g) ?? 0) + 1);
  for (const e of aristas) {
    if (e.recta) continue;
    suma(filaDe(nivelDe(e.b)) - 1);
    if (e.larga) suma(filaDe(nivelDe(e.a)));
  }
  const altoEspacio = (g: number) => 40 + CARRIL * (carriles.get(g) ?? 0);
  const filaY: number[] = [];
  let y = ARRIBA;
  niveles.forEach((_, i) => { filaY.push(y); y += ALTO_CAJA + altoEspacio(i); });
  const alto = filaY[filaY.length - 1] + ALTO_CAJA + 60;

  // Pasillos verticales de las líneas largas: libres de cajas en las filas del medio.
  const usados: number[] = [];
  const libre = (gx: number, f1: number, f2: number) => {
    for (let f = f1 + 1; f < f2; f++) {
      for (const m of porNivel.get(niveles[f]) ?? []) if (Math.abs(gx - centroX(m.id)) < ANCHO_CAJA / 2 + 12) return false;
    }
    return usados.every((u) => Math.abs(u - gx) >= 7);
  };
  for (const e of aristas) {
    if (!e.larga) continue;
    const f1 = filaDe(nivelDe(e.a));
    const f2 = filaDe(nivelDe(e.b));
    let mejor = centroX(e.a);
    let costo = Infinity;
    for (let gx = 20; gx < ancho - 10; gx++) {
      if (!libre(gx, f1, f2)) continue;
      const c = Math.abs(gx - centroX(e.a)) + Math.abs(gx - centroX(e.b));
      if (c < costo) { costo = c; mejor = gx; }
    }
    e.gx = mejor;
    usados.push(mejor);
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
  aristas.filter((e) => e.larga).sort((p, q) => Math.abs(q.gx - q.sx) - Math.abs(p.gx - p.sx)).forEach((e) => { e.y1 = carril(filaDe(nivelDe(e.a))); });
  const porEspacio = new Map<number, Arista[]>();
  for (const e of aristas) {
    if (e.recta) continue;
    const g = filaDe(nivelDe(e.b)) - 1;
    porEspacio.set(g, [...(porEspacio.get(g) ?? []), e]);
  }
  porEspacio.forEach((l, g) => {
    l.sort((p, q) => Math.abs(q.ex - (q.larga ? q.gx : q.sx)) - Math.abs(p.ex - (p.larga ? p.gx : p.sx))).forEach((e) => { e.riel = carril(g); });
  });

  const arribaDe = (id: string) => filaY[filaDe(nivelDe(id))];
  for (const e of aristas) {
    const sy = arribaDe(e.a) + ALTO_CAJA;
    const ey = arribaDe(e.b);
    e.puntos = e.recta
      ? [[e.sx, sy], [e.sx, ey - PUNTA]]
      : e.larga
        ? [[e.sx, sy], [e.sx, e.y1], [e.gx, e.y1], [e.gx, e.riel], [e.ex, e.riel], [e.ex, ey - PUNTA]]
        : [[e.sx, sy], [e.sx, e.riel], [e.ex, e.riel], [e.ex, ey - PUNTA]];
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
  const trazado = (e: Arista, i: number) => {
    let d = `M${e.puntos[0][0]},${e.puntos[0][1]}`;
    for (let k = 0; k < e.puntos.length - 1; k++) {
      const [x1, ya] = e.puntos[k];
      const [x2, yb] = e.puntos[k + 1];
      if (ya === yb && x1 !== x2) {
        const dir = x2 > x1 ? 1 : -1;
        const cruces = verticales
          .filter((v) => v.i !== i && v.y1 + 2 < ya && v.y2 - 2 > ya && v.x > Math.min(x1, x2) + SALTO + 1 && v.x < Math.max(x1, x2) - SALTO - 1)
          .map((v) => v.x)
          .sort((p, q) => dir * (p - q));
        let ultimo = -1e9;
        for (const x of cruces) {
          if (Math.abs(x - ultimo) < 2 * SALTO + 2) continue;
          ultimo = x;
          d += ` L${x - dir * SALTO},${ya} A${SALTO},${SALTO} 0 0 ${dir === 1 ? 1 : 0} ${x + dir * SALTO},${ya}`;
        }
      }
      d += ` L${x2},${yb}`;
    }
    return d;
  };

  const cajas: CajaDiagrama[] = materias.map((m) => ({
    id: m.id, nivel: m.semestre, columna: columna.get(m.id) as number,
    x: colX(columna.get(m.id) as number), y: arribaDe(m.id), w: ANCHO_CAJA, h: ALTO_CAJA,
  }));
  const lineas: LineaDiagrama[] = aristas.map((e, i) => ({
    desde: e.a, hacia: e.b, tipo: e.tipo, puntos: e.puntos, d: trazado(e, i), punta: [e.ex || e.sx, arribaDe(e.b)],
  }));
  return { cajas, lineas, niveles: niveles.map((n, i) => ({ nivel: n, y: filaY[i] })), ancho, alto };
}

export interface Cadena {
  /** Materias que hay que tener antes (todas las de la cadena) y las que se abren después. */
  antes: Set<string>;
  despues: Set<string>;
  /** Todas las materias de la cadena, incluida la elegida. */
  todas: Set<string>;
}

/** Lo que necesita la materia (transitivamente) y lo que abre, según las líneas del diagrama. */
export function cadenaDe(id: string, lineas: { desde: string; hacia: string }[]): Cadena {
  const recorrer = (siguiente: (x: string) => string[]) => {
    const vistos = new Set<string>();
    const pila = [id];
    while (pila.length) {
      const actual = pila.pop() as string;
      for (const v of siguiente(actual)) if (!vistos.has(v) && v !== id) { vistos.add(v); pila.push(v); }
    }
    return vistos;
  };
  const antes = recorrer((x) => lineas.filter((l) => l.hacia === x).map((l) => l.desde));
  const despues = recorrer((x) => lineas.filter((l) => l.desde === x).map((l) => l.hacia));
  return { antes, despues, todas: new Set([id, ...antes, ...despues]) };
}
