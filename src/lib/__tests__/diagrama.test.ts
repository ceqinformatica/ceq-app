/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { armarDiagrama, CANTIDAD_TONOS, COLUMNAS_MAXIMAS, directasDe, leyendaAbreviada, pasosDe, reservaAbajo, ramaDeLinea, tonoDe, type Diagrama } from '../diagrama.ts';
import type { Materia, Prerrequisito } from '../progreso.ts';

const m = (id: string, semestre: number): Materia => ({ id, nombre: id, semestre });
const p = (materiaId: string, requiereId: string): Prerrequisito => ({ materiaId, requiereId, tipo: 'aprobada' });

type Seg = { id: number; x1: number; y1: number; x2: number; y2: number };

/** Revisa lo que tiene que cumplir cualquier diagrama. */
function revisar(d: Diagrama, etiqueta: string) {
  const caja = new Map(d.cajas.map((c) => [c.id, c]));
  // 1. Las cajas no se pisan, no se salen del ancho y hay a lo sumo 6 por fila.
  const porFila = new Map<number, number>();
  for (const a of d.cajas) {
    assert.ok(a.x >= 0 && a.x + a.w <= d.ancho, `${etiqueta}: ${a.id} dentro del ancho`);
    assert.ok(a.y + a.h <= d.alto, `${etiqueta}: ${a.id} dentro del alto`);
    porFila.set(a.y, (porFila.get(a.y) ?? 0) + 1);
    for (const b of d.cajas) {
      if (a.id >= b.id) continue;
      const pisa = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.ok(!pisa, `${etiqueta}: ${a.id} y ${b.id} no se pisan`);
    }
  }
  assert.ok([...porFila.values()].every((n) => n <= COLUMNAS_MAXIMAS), `${etiqueta}: máximo de cajas por fila`);
  const segs: Seg[] = [];
  d.lineas.forEach((l, id) => {
    const desde = caja.get(l.desde)!;
    const hacia = caja.get(l.hacia)!;
    for (let k = 0; k < l.puntos.length - 1; k++) {
      const [x1, y1] = l.puntos[k];
      const [x2, y2] = l.puntos[k + 1];
      // 2. Solo ángulos rectos.
      assert.ok(x1 === x2 || y1 === y2, `${etiqueta}: ${l.desde}>${l.hacia} tramo recto`);
      segs.push({ id, x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2) });
      // 3. Ningún tramo atraviesa una caja que no sea la de salida o la de llegada
      // (el interior de la caja contra el trazo, con los bordes de la caja incluidos).
      for (const c of d.cajas) {
        if (c.id === l.desde || c.id === l.hacia) continue;
        const cruza = Math.max(Math.min(x1, x2), c.x) <= Math.min(Math.max(x1, x2), c.x + c.w) && Math.max(Math.min(y1, y2), c.y) <= Math.min(Math.max(y1, y2), c.y + c.h);
        assert.ok(!cruza, `${etiqueta}: ${l.desde}>${l.hacia} no pasa por ${c.id}`);
      }
    }
    // 4. Sale de abajo de una caja y entra por arriba de la otra.
    assert.equal(l.puntos[0][1], desde.y + desde.h);
    assert.ok(l.puntos[0][0] > desde.x && l.puntos[0][0] < desde.x + desde.w);
    const fin = l.puntos[l.puntos.length - 1];
    assert.ok(fin[0] > hacia.x && fin[0] < hacia.x + hacia.w && fin[1] < hacia.y);
    // 5. Los tramos cortados suman lo mismo que el recorrido menos los saltitos.
    const largoPuntos = l.puntos.slice(1).reduce((s, p, k) => s + Math.abs(p[0] - l.puntos[k][0]) + Math.abs(p[1] - l.puntos[k][1]), 0);
    const largoTramos = l.tramos.reduce((s, t) => s + t.largo, 0);
    assert.ok(Math.abs(largoPuntos - largoTramos - l.saltos.length * 12) < 1e-6, `${etiqueta}: ${l.desde}>${l.hacia} tramos coherentes`);
  });
  // 6. Dos líneas distintas nunca van encimadas por el mismo trazo (solo se cruzan).
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      if (a.id === b.id) continue;
      const verticales = a.x1 === a.x2 && b.x1 === b.x2;
      const horizontales = a.y1 === a.y2 && b.y1 === b.y2;
      if (verticales && Math.abs(a.x1 - b.x1) < 1.5) assert.ok(Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) <= 2, `${etiqueta}: verticales encimadas en x=${a.x1}`);
      if (horizontales && Math.abs(a.y1 - b.y1) < 1.5) assert.ok(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) <= 2, `${etiqueta}: horizontales encimadas en y=${a.y1}`);
    }
  }
}

test('arma cajas por nivel y líneas con ángulos rectos', () => {
  const ms = [m('a', 1), m('b', 1), m('c', 2), m('d', 3), m('e', 3), m('f', 4)];
  const d = armarDiagrama(ms, [p('c', 'a'), p('d', 'c'), p('e', 'c'), p('e', 'b'), p('f', 'a'), p('f', 'e')]);
  revisar(d, 'chico');
  assert.equal(d.cajas.length, 6);
  assert.equal(d.lineas.length, 6);
  // Misma columna y niveles seguidos: la línea baja derecha, sin quiebres.
  const ac = d.lineas.find((l) => l.desde === 'a' && l.hacia === 'c')!;
  assert.equal(ac.puntos.length, 2);
});

test('una correlativa que salta niveles baja por un pasillo entre columnas', () => {
  const ms = [m('a', 1), m('b', 2), m('c', 3), m('x', 2), m('y', 2)];
  const d = armarDiagrama(ms, [p('c', 'a'), p('b', 'a')]);
  revisar(d, 'salto');
  const larga = d.lineas.find((l) => l.desde === 'a' && l.hacia === 'c')!;
  const caja = d.cajas.find((c) => c.id === 'a')!;
  const pasillo = larga.puntos[2][0];
  // El pasillo no está debajo de ninguna columna de cajas.
  assert.ok(d.cajas.every((c) => pasillo < c.x || pasillo > c.x + c.w), 'pasillo libre');
  assert.ok(caja.y < larga.puntos[2][1]);
});

test('ignora correlativas repetidas, a sí misma o de materias que no existen', () => {
  const ms = [m('a', 1), m('b', 2)];
  const d = armarDiagrama(ms, [p('b', 'a'), p('b', 'a'), p('a', 'a'), p('b', 'zzz')]);
  assert.equal(d.lineas.length, 1);
});

test('una correlativa hacia un nivel de arriba no dibuja flecha hacia arriba', () => {
  const d = armarDiagrama([m('a', 1), m('b', 2)], [p('a', 'b')]);
  assert.equal(d.lineas.length, 0);
});

test('sin correlativas o sin materias no falla', () => {
  const d = armarDiagrama([m('a', 1), m('b', 1)], []);
  assert.equal(d.lineas.length, 0);
  revisar(d, 'vacío');
  const nada = armarDiagrama([], []);
  assert.ok(Number.isFinite(nada.alto) && Number.isFinite(nada.ancho));
  assert.equal(nada.cajas.length, 0);
});

test('un nivel con muchas materias sigue en otra fila (máximo 6 por fila)', () => {
  const ms = [m('raiz', 1), ...Array.from({ length: 15 }, (_, i) => ({ ...m(`o${i}`, 2), grupoOptativaId: 'g' }))];
  const d = armarDiagrama(ms, ms.slice(1).map((x) => p(x.id, 'raiz')));
  revisar(d, 'optativas');
  assert.ok(new Set(d.cajas.filter((c) => c.nivel === 2).map((c) => c.y)).size >= 3);
  assert.equal(d.niveles.length, 2);
});

test('una materia que pide demasiadas correlativas no dibuja líneas', () => {
  const previas = Array.from({ length: 12 }, (_, i) => m(`p${i}`, 1));
  const d = armarDiagrama([...previas, m('fin', 2)], previas.map((x) => p('fin', x.id)));
  assert.equal(d.lineas.length, 0);
  assert.ok(d.sinLineas.has('fin'));
});

test('una correlativa entre materias del mismo nivel baja a la fila de abajo', () => {
  const d = armarDiagrama([m('a', 2), m('b', 2), m('r', 1)], [p('b', 'a'), p('a', 'r')]);
  revisar(d, 'mismo nivel');
  const a = d.cajas.find((c) => c.id === 'a')!;
  const b = d.cajas.find((c) => c.id === 'b')!;
  assert.ok(b.y > a.y);
  assert.equal(d.lineas.length, 2);
});

test('al tocar una materia se marcan solo las directas, no las que llegan a través de otra', () => {
  const rel = [p('b', 'a'), p('c', 'b'), p('d', 'c'), p('d', 'x'), p('e', 'd'), p('c', 'c')].map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
  const c = directasDe('c', rel);
  assert.deepEqual([...c.antes], ['b']);
  assert.deepEqual([...c.despues], ['d']);
});

/** Arma las materias y correlativas igual que el seed de producción (generar_seed.py). */
function planComoEnProduccion(plan: any) {
  type Fila = { id: string; nombre: string; nivel: number; pre: string[]; optativa: boolean; grupo: string | null };
  const filas: Fila[] = (plan.materias as unknown[][]).map((r, i) => ({ id: `m${i}`, nombre: String(r[1]), nivel: Number(r[0]), pre: (r[6] as string[]) ?? [], optativa: false, grupo: null }));
  const grupos: any[] = plan.optativas?.grupos ?? [];
  const porMateria = new Map<string, any>();
  for (const g of grupos) for (const n of g.materias ?? []) porMateria.set(n, g);
  const general = grupos.find((g) => !g.materias) ?? grupos[0];
  ((plan.optativas?.materias as unknown[][]) ?? []).forEach((r, i) => {
    const g = porMateria.get(String(r[1])) ?? general;
    filas.push({ id: `o${i}`, nombre: String(r[1]), nivel: Math.min(...g.niveles), pre: (r[6] as string[]) ?? [], optativa: true, grupo: g.nombre });
  });
  const obligatorias = filas.filter((f) => !f.optativa);
  const porNombre = new Map(obligatorias.map((f) => [f.nombre, f.id]));
  for (const f of filas) if (!porNombre.has(f.nombre)) porNombre.set(f.nombre, f.id);
  const pre: Prerrequisito[] = [];
  for (const f of filas) {
    const requeridas: string[] = [];
    for (const r of f.pre) {
      const tope = /^\*nivel (\d+)/.exec(r);
      if (tope) obligatorias.filter((o) => o.nivel <= Number(tope[1])).forEach((o) => requeridas.push(o.id));
      else if (porNombre.has(r)) requeridas.push(porNombre.get(r)!);
    }
    for (const id of new Set(requeridas)) if (id !== f.id) pre.push(p(f.id, id));
  }
  return { materias: filas.map((f): Materia => ({ id: f.id, nombre: f.nombre, semestre: f.nivel, grupoOptativaId: f.grupo })), pre };
}

test('con los 14 planes reales (con optativas y "hasta el nivel N"): sin líneas por detrás de cajas ni encimadas', () => {
  const dir = new URL('../../../supabase/datos-fcq/', import.meta.url);
  const archivos = readdirSync(dir).filter((f) => /^[A-Z]+-20\d\d\.json$/.test(f));
  assert.ok(archivos.length >= 14, 'planes encontrados');
  for (const f of archivos) {
    const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
    const d = armarDiagrama(materias, pre);
    revisar(d, f);
    assert.ok(d.ancho < 2000, `${f}: ancho acotado (${d.ancho})`);
  }
});

test('M19: buscar materias por nombre, sin tildes, mejor coincidencia primero', async () => {
  const { buscarMaterias } = await import('../diagrama.ts');
  const ms = [
    { id: '1', nombre: 'Química General' },
    { id: '2', nombre: 'Química Orgánica I' },
    { id: '3', nombre: 'Bioquímica' },
    { id: '4', nombre: 'Física I' },
    { id: '5', nombre: 'Fisicoquímica' },
  ];
  assert.deepEqual(buscarMaterias('quimica', ms), ['1', '2', '3', '5']);
  assert.deepEqual(buscarMaterias('  FIS ', ms), ['4', '5']);
  assert.deepEqual(buscarMaterias('organica quim', ms), ['2']);
  assert.deepEqual(buscarMaterias('', ms), []);
  assert.deepEqual(buscarMaterias('química', ms, 2), ['1', '2']);
  assert.deepEqual(buscarMaterias('zzz', ms), []);
});

test('M19: el lienzo deja libre el lugar de los controles', async () => {
  const { limitesEje } = await import('../diagrama.ts');
  // Más grande que la vista: el borde derecho puede llegar hasta antes de los botones (56) + margen.
  assert.deepEqual(limitesEje(1000, 400, 12, 0, 56), [400 - 56 - 1000 - 12, 12]);
  // Entra en el espacio libre: queda centrado en él, no en toda la vista.
  assert.deepEqual(limitesEje(200, 400, 12, 0, 56), [72, 72]);
  // Vertical con leyenda arriba y barra abajo.
  assert.deepEqual(limitesEje(100, 400, 12, 40, 64), [138, 138]);
});

test('ver detalles: solo lo que pide y lo que habilita directamente, por nivel', async () => {
  const { detallesDe } = await import('../diagrama.ts');
  const ms = [
    { id: 'a', nombre: 'Álgebra', nivel: 1, optativa: false }, { id: 'b', nombre: 'Biología', nivel: 2, optativa: false },
    { id: 'x', nombre: 'Yoduros', nivel: 3, optativa: false }, { id: 'o', nombre: 'Arte', nivel: 3, optativa: true },
    { id: 'z', nombre: 'Zoología', nivel: 3, optativa: false }, { id: 'f', nombre: 'Final', nivel: 5, optativa: false },
  ];
  const rel = [p('b', 'a'), p('o', 'b'), p('z', 'b'), p('x', 'b'), p('f', 'z'), p('f', 'b'), p('f', 'b'), p('b', 'zzz')].map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
  // La que no existe en la malla no aparece, una repetida sale una vez y la optativa va después de las obligatorias del nivel.
  assert.deepEqual(detallesDe('b', rel, ms), { antes: [{ nivel: 1, ids: ['a'] }], despues: [{ nivel: 3, ids: ['x', 'z', 'o'] }, { nivel: 5, ids: ['f'] }] });
  // Lo que viene a través de "b" no es de "a".
  assert.deepEqual(detallesDe('a', rel, ms), { antes: [], despues: [{ nivel: 2, ids: ['b'] }] });
  assert.deepEqual(detallesDe('f', rel, ms), { antes: [{ nivel: 2, ids: ['b'] }, { nivel: 3, ids: ['z'] }], despues: [] });
});

test('ver detalles en los 14 planes: exactamente las correlativas del plan, con los niveles en orden', async () => {
  const { detallesDe } = await import('../diagrama.ts');
  const dir = new URL('../../../supabase/datos-fcq/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => /^[A-Z]+-20\d\d\.json$/.test(x))) {
    const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
    const rel = pre.map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
    const fichas = materias.map((x) => ({ id: x.id, nombre: x.nombre, nivel: x.semestre, optativa: !!x.grupoOptativaId }));
    for (const x of materias) {
      const d = detallesDe(x.id, rel, fichas);
      const pide = pre.filter((q) => q.materiaId === x.id).map((q) => q.requiereId);
      const laPiden = pre.filter((q) => q.requiereId === x.id).map((q) => q.materiaId);
      assert.deepEqual(d.antes.flatMap((n) => n.ids).sort(), pide.sort(), `${f}: ${x.nombre}, lo que pide`);
      assert.deepEqual(d.despues.flatMap((n) => n.ids).sort(), laPiden.sort(), `${f}: ${x.nombre}, lo que habilita`);
      for (const lado of [d.antes, d.despues]) assert.ok(lado.every((n, i) => i === 0 || lado[i - 1].nivel < n.nivel), `${f}: niveles en orden`);
    }
  }
});

test('solo las directas del plan: Termodinámica II no marca Termodinámica I, ni Laboratorio III marca Cálculo I (ejemplos de Josie)', () => {
  const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL('../../../supabase/datos-fcq/IQ-2018.json', import.meta.url), 'utf8')));
  const nombre = new Map(materias.map((x) => [x.id, x.nombre]));
  const de = (n: string) => {
    const d = directasDe(materias.find((x) => x.nombre === n)!.id, pre.map((q) => ({ desde: q.requiereId, hacia: q.materiaId })));
    return { antes: [...d.antes].map((i) => nombre.get(i)).sort(), despues: [...d.despues].map((i) => nombre.get(i)) };
  };
  assert.deepEqual(de('Termodinámica II').antes, ['Balances de Masa y Energía', 'Fisicoquímica']);
  const lab3 = de('Laboratorio de Ingeniería Química III').antes;
  assert.ok(lab3.includes('Laboratorio de Ingeniería Química II') && !lab3.includes('Cálculo I') && !lab3.includes('Laboratorio de Ingeniería Química I'));
  assert.ok(de('Termodinámica I').despues.includes('Fisicoquímica') && !de('Termodinámica I').despues.includes('Termodinámica II'));
});

test('directa no es "del nivel siguiente": Termodinámica II habilita en los niveles 7, 8, 10 y 11, agrupadas por nivel (ejemplo de Josie)', async () => {
  const { detallesDe } = await import('../diagrama.ts');
  const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL('../../../supabase/datos-fcq/IQ-2018.json', import.meta.url), 'utf8')));
  const nombre = new Map(materias.map((x) => [x.id, x.nombre]));
  const id = materias.find((x) => x.nombre === 'Termodinámica II')!.id;
  const rel = pre.map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
  const { despues } = detallesDe(id, rel, materias.map((x) => ({ id: x.id, nombre: x.nombre, nivel: x.semestre, optativa: !!x.grupoOptativaId })));
  assert.deepEqual(despues.map((n) => [n.nivel, n.ids.map((i) => nombre.get(i))]), [
    [7, ['Laboratorio de Ingeniería Química I', 'Operaciones Unitarias I', 'Salud, Higiene y Seguridad Industrial']],
    [8, ['Diseño de Reactores']],
    [10, ['Seminario III']],
    [11, ['Diseño de Experimentos', 'Pasantía', 'Proyecto Industrial', 'Trabajo de Grado']],
  ]);
  // El diagrama marca exactamente las mismas que la lista.
  assert.deepEqual([...directasDe(id, rel).despues].sort(), despues.flatMap((n) => n.ids).sort());
});

test('tonos: los pasos son los del camino más corto, y una directa siempre es directa', () => {
  // a → b → c → d, y además a → d: "d" es directa de "a" aunque también se llegue por b y c. Con un ciclo (d → a) no se cuelga.
  const rel = [p('b', 'a'), p('c', 'b'), p('d', 'c'), p('d', 'a'), p('a', 'd'), p('e', 'd')].map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
  const a = pasosDe('a', rel);
  assert.deepEqual([...a.despues], [['b', 1], ['d', 1], ['c', 2], ['e', 2]]);
  const sinCiclo = rel.filter((r) => !(r.desde === 'd' && r.hacia === 'a'));
  assert.deepEqual([...pasosDe('d', sinCiclo).antes], [['c', 1], ['a', 1], ['b', 2]]);
  assert.equal(pasosDe('a', sinCiclo).antes.size, 0);
  // Las flechas llevan los pasos de su punta más lejana; las que no son del camino más corto no se marcan.
  const pa = pasosDe('a', sinCiclo);
  assert.deepEqual(ramaDeLinea({ desde: 'a', hacia: 'd' }, 'a', pa), { lado: 'despues', pasos: 1 });
  assert.deepEqual(ramaDeLinea({ desde: 'b', hacia: 'c' }, 'a', pa), { lado: 'despues', pasos: 2 });
  assert.equal(ramaDeLinea({ desde: 'c', hacia: 'd' }, 'a', pa), null);
  assert.deepEqual(ramaDeLinea({ desde: 'a', hacia: 'b' }, 'd', pasosDe('d', sinCiclo)), null);
  assert.deepEqual(ramaDeLinea({ desde: 'b', hacia: 'c' }, 'd', pasosDe('d', sinCiclo)), { lado: 'antes', pasos: 2 });
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(tonoDe), [0, 1, 2, 2, 2, 2]);
  assert.equal(CANTIDAD_TONOS, 3);
});

test('tonos en los 14 planes: el más fuerte son exactamente las directas, y cada materia viene de una del paso anterior', () => {
  const dir = new URL('../../../supabase/datos-fcq/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => /^[A-Z]+-20\d\d\.json$/.test(x))) {
    const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
    const rel = pre.map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
    for (const x of materias) {
      const pasos = pasosDe(x.id, rel);
      const directas = directasDe(x.id, rel);
      for (const lado of ['antes', 'despues'] as const) {
        const deUn = (n: number) => [...pasos[lado]].filter(([, k]) => k === n).map(([id]) => id);
        assert.deepEqual(deUn(1).sort(), [...directas[lado]].sort(), `${f}: ${x.nombre}, ${lado}`);
        for (const [id, n] of pasos[lado]) {
          const previas = n === 1 ? [x.id] : deUn(n - 1);
          assert.ok(rel.some((r) => (lado === 'antes' ? r.desde === id && previas.includes(r.hacia) : r.hacia === id && previas.includes(r.desde))), `${f}: ${x.nombre}, ${id} a ${n} pasos`);
        }
      }
    }
  }
});

test('tonos: los ejemplos de Josie (Termodinámica II y Laboratorio III)', () => {
  const { materias, pre } = planComoEnProduccion(JSON.parse(readFileSync(new URL('../../../supabase/datos-fcq/IQ-2018.json', import.meta.url), 'utf8')));
  const rel = pre.map((q) => ({ desde: q.requiereId, hacia: q.materiaId }));
  const id = (n: string) => materias.find((x) => x.nombre === n)!.id;
  const termo = pasosDe(id('Termodinámica II'), rel).despues;
  // Las del 7 y la del 8 que habilita directamente llevan el mismo tono; lo que habilitan esas, el siguiente.
  for (const n of ['Operaciones Unitarias I', 'Laboratorio de Ingeniería Química I', 'Diseño de Reactores', 'Trabajo de Grado']) assert.equal(termo.get(id(n)), 1, n);
  for (const n of ['Operaciones Unitarias II', 'Laboratorio de Ingeniería Química II']) assert.equal(termo.get(id(n)), 2, n);
  const lab = pasosDe(id('Laboratorio de Ingeniería Química III'), rel).antes;
  assert.equal(lab.get(id('Laboratorio de Ingeniería Química II')), 1);
  assert.ok(tonoDe(lab.get(id('Cálculo I'))!) === CANTIDAD_TONOS - 1, 'Cálculo I lleva el tono más claro');
});

test('la leyenda de una materia elegida se abrevia con poco ancho o letra grande', () => {
  assert.equal(leyendaAbreviada(328, 1), false);
  assert.equal(leyendaAbreviada(288, 1.3), true);
  assert.equal(leyendaAbreviada(328, 1.3), true);
  assert.equal(leyendaAbreviada(780, 1.3), false);
});

test('el lugar que se deja abajo crece con la barra, y nunca es menos que el de siempre', () => {
  assert.equal(reservaAbajo(328), 116);
  assert.equal(reservaAbajo(328, 90), 116);
  assert.equal(reservaAbajo(328, 130), 146);
  assert.equal(reservaAbajo(780), 64);
});
