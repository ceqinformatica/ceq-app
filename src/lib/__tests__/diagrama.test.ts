/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { armarDiagrama, cadenaDe, type Diagrama } from '../diagrama.ts';
import type { Materia, Prerrequisito } from '../progreso.ts';

const m = (id: string, semestre: number): Materia => ({ id, nombre: id, semestre });
const p = (materiaId: string, requiereId: string): Prerrequisito => ({ materiaId, requiereId, tipo: 'aprobada' });

/** Revisa lo que tiene que cumplir cualquier diagrama. */
function revisar(d: Diagrama, etiqueta: string) {
  const caja = new Map(d.cajas.map((c) => [c.id, c]));
  // 1. Las cajas no se pisan ni se salen del ancho.
  for (const a of d.cajas) {
    assert.ok(a.x >= 0 && a.x + a.w <= d.ancho, `${etiqueta}: ${a.id} dentro del ancho`);
    for (const b of d.cajas) {
      if (a.id >= b.id) continue;
      const pisa = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.ok(!pisa, `${etiqueta}: ${a.id} y ${b.id} no se pisan`);
    }
  }
  for (const l of d.lineas) {
    const desde = caja.get(l.desde)!;
    const hacia = caja.get(l.hacia)!;
    // 2. Solo ángulos rectos.
    for (let k = 0; k < l.puntos.length - 1; k++) {
      const [x1, y1] = l.puntos[k];
      const [x2, y2] = l.puntos[k + 1];
      assert.ok(x1 === x2 || y1 === y2, `${etiqueta}: ${l.desde}>${l.hacia} tramo recto`);
      // 3. Ningún tramo atraviesa una caja que no sea la de salida o la de llegada.
      for (const c of d.cajas) {
        if (c.id === l.desde || c.id === l.hacia) continue;
        const cruza = Math.max(Math.min(x1, x2), c.x) < Math.min(Math.max(x1, x2), c.x + c.w) && Math.max(Math.min(y1, y2), c.y) < Math.min(Math.max(y1, y2), c.y + c.h);
        assert.ok(!cruza, `${etiqueta}: ${l.desde}>${l.hacia} no pasa por ${c.id}`);
      }
    }
    // 4. Sale de abajo de una caja y entra por arriba de la otra.
    assert.equal(l.puntos[0][1], desde.y + desde.h);
    assert.ok(l.puntos[0][0] > desde.x && l.puntos[0][0] < desde.x + desde.w);
    const fin = l.puntos[l.puntos.length - 1];
    assert.ok(fin[0] > hacia.x && fin[0] < hacia.x + hacia.w && fin[1] < hacia.y);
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

test('una correlativa que salta niveles baja por un pasillo libre', () => {
  const ms = [m('a', 1), m('b', 2), m('c', 3), m('x', 2), m('y', 2)];
  const d = armarDiagrama(ms, [p('c', 'a'), p('b', 'a')]);
  revisar(d, 'salto');
});

test('ignora correlativas repetidas, a sí misma, hacia arriba o de materias que no existen', () => {
  const ms = [m('a', 1), m('b', 2)];
  const d = armarDiagrama(ms, [p('b', 'a'), p('b', 'a'), p('a', 'a'), p('a', 'b'), p('b', 'zzz')]);
  assert.equal(d.lineas.length, 1);
});

test('sin correlativas no falla', () => {
  const d = armarDiagrama([m('a', 1), m('b', 1)], []);
  assert.equal(d.lineas.length, 0);
  revisar(d, 'vacío');
});

test('la cadena de una materia separa lo que necesita de lo que abre', () => {
  const ms = [m('a', 1), m('b', 2), m('c', 3), m('d', 4), m('x', 2)];
  const d = armarDiagrama(ms, [p('b', 'a'), p('c', 'b'), p('d', 'c'), p('d', 'x')]);
  const c = cadenaDe('c', d.lineas);
  assert.deepEqual([...c.antes].sort(), ['a', 'b']);
  assert.deepEqual([...c.despues], ['d']);
  assert.ok(c.todas.has('c') && !c.todas.has('x'));
});

test('con los 14 planes reales: ninguna línea pisa una caja y todo está en ángulo recto', () => {
  const dir = new URL('../../../supabase/datos-fcq/', import.meta.url);
  const archivos = readdirSync(dir).filter((f) => /^[A-Z]+-20\d\d\.json$/.test(f));
  assert.ok(archivos.length >= 14, 'planes encontrados');
  for (const f of archivos) {
    const plan = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const filas = (plan.materias as unknown[][]).map((r, i) => ({ id: `m${i}`, nivel: Number(r[0]), nombre: String(r[1]), pre: Array.isArray(r[r.length - 1]) ? (r[r.length - 1] as string[]) : [] }));
    const porNombre = new Map(filas.map((x) => [x.nombre, x.id]));
    const ms = filas.map((x) => m(x.id, x.nivel));
    const pre: Prerrequisito[] = [];
    for (const x of filas) for (const n of x.pre) if (porNombre.has(n)) pre.push(p(x.id, porNombre.get(n)!));
    revisar(armarDiagrama(ms, pre), f);
  }
});
