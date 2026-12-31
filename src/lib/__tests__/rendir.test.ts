/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agregarExamenes, crearRendir, sacarExamen, type FilaDeExamen, type Guardado } from '../rendir.ts';

type Fila = Omit<FilaDeExamen, 'tipo'> & { usuario_id: string | null; tipo: string };
const AN = 'Final de Física II (1.er llamado)';
const fila = (o: Partial<Fila> = {}): Fila => ({ titulo: AN, fecha: '2026-12-08T11:00:00+00:00', materia_id: 'm-4', tipo: 'examen', aviso_minutos: 1440, usuario_id: 'ana', ...o });

/** Una base de mentira que aplica de verdad los filtros que recibe. `fallar`: guarda y pierde la respuesta, o no llega. */
function base(filas: Fila[]) {
  const b = { filas, fallar: null as null | 'antes' | 'despues' };
  const consulta = (hacer: (cumple: (f: Fila) => boolean) => Fila[] | null) => {
    const filtros: ((f: Fila) => boolean)[] = [];
    const valor = (f: Fila, k: string) => (f as unknown as Record<string, unknown>)[k];
    const igual = (k: string, a: unknown, v: unknown) => (k === 'fecha' ? Date.parse(String(a)) === Date.parse(String(v)) : a === v);
    const q = {
      eq: (k: string, v: unknown) => { filtros.push((f) => igual(k, valor(f, k), v)); return q; },
      in: (k: string, v: unknown[]) => { filtros.push((f) => v.includes(valor(f, k))); return q; },
      not: (k: string, como: string, v: unknown) => { assert.equal(como, 'is'); filtros.push((f) => valor(f, k) !== v); return q; },
      select: () => q,
      then: (listo: (r: unknown) => unknown) => {
        const error = { message: 'sin red' };
        if (b.fallar === 'antes') return Promise.resolve({ data: null, error }).then(listo);
        const data = hacer((f) => filtros.every((x) => x(f)));
        return Promise.resolve(b.fallar === 'despues' ? { data: null, error } : { data, error: null }).then(listo);
      },
    };
    return q;
  };
  const cliente = { from: (tabla: string) => {
    assert.equal(tabla, 'eventos');
    return {
      select: () => consulta((c) => b.filas.filter(c)),
      insert: (nuevas: FilaDeExamen[]) => consulta(() => { b.filas.push(...nuevas.map((f) => ({ ...f, usuario_id: 'ana' }))); return null; }),
      delete: () => consulta((c) => { const van = b.filas.filter(c); b.filas = b.filas.filter((f) => !van.includes(f)); return van; }),
    };
  } };
  return Object.assign(b, { cliente: cliente as unknown as Parameters<typeof agregarExamenes>[0] });
}
const examen = { titulo: AN, fecha: '2026-12-08T11:00:00.000Z', materia_id: 'm-4' };

test('sacar borra solo ese final y devuelve su recordatorio', async () => {
  const ajenos = [
    fila({ materia_id: 'otra' }), fila({ materia_id: null }), fila({ fecha: '2026-12-09T11:00:00Z' }), fila({ fecha: '2026-12-08T13:00:00Z' }),
    fila({ titulo: 'Final de Física II (2.º llamado)' }), fila({ usuario_id: null }), fila({ tipo: 'recordatorio' }),
  ];
  const b = base([...ajenos, fila({ aviso_minutos: 4320 })]);
  assert.equal(await sacarExamen(b.cliente, examen), 4320);
  assert.deepEqual(b.filas, ajenos);
  assert.equal(await sacarExamen(b.cliente, examen), null);
  b.fallar = 'antes';
  await assert.rejects(sacarExamen(b.cliente, examen));
});

test('agregar no repite lo que ya está, y sí agrega el que solo tiene la otra carrera', async () => {
  const nueva: FilaDeExamen = { ...examen, tipo: 'examen', aviso_minutos: 1440 };
  const b = base([fila({ materia_id: 'otra' })]);
  await agregarExamenes(b.cliente, [nueva]);
  await agregarExamenes(b.cliente, [nueva, { ...nueva, fecha: '2026-12-10T11:00:00.000Z' }]);
  assert.equal(b.filas.length, 3);
});

interface F { id: string; vieja?: string }
interface D { fechas: F[]; agenda: string[] }

/** La pantalla con la cola y la base de mentira. Un final es su id; `vieja` es la fecha de la agenda que corrige. */
function pantalla(filas: Fila[], fechas: F[] = [{ id: 'a' }, { id: 'b' }]) {
  const b = base(filas);
  const viejas = new Map(filas.map((x) => [x.titulo, x]));
  const enBase = () => b.filas.map((f) => f.titulo);
  const p = {
    b, enBase, d: { fechas, agenda: enBase() } as D, guardados: [] as Guardado[], fallas: 0,
    cola: null as unknown as ReturnType<typeof crearRendir<D, F>>,
    dibujar: () => p.cola.actualizar(ver()),
    toca: (id: string) => p.cola.alternar({ id }),
    rinde: (id: string) => p.cola.rinde({ id }),
  };
  const ex = (f: F) => ({ titulo: f.id, fecha: '2026-12-08T11:00:00.000Z', materia_id: 'm' });
  const ver = () => ({
    datos: p.d,
    setDatos: (c: (d: D | null) => D | null) => { p.d = c(p.d)!; },
    recargar: async () => { if (b.fallar == null) { p.d = { ...p.d, agenda: enBase() }; p.dibujar(); } },
    alGuardar: (g: Guardado) => { p.guardados.push(g); }, alFallar: () => { p.fallas++; }, alCambiar: () => {},
  });
  p.cola = crearRendir<D, F>({
    clave: (f) => f.id,
    estaEnAgenda: (f, d) => d.agenda.includes(f.id),
    alDia: (f, d) => d.fechas.find((x) => x.id === f.id) ?? f,
    agregar: async (f, aviso) => {
      // Como en la base: se corrige por id, tenga la fecha que tenga ahora.
      const vieja = viejas.get(f.vieja ?? '');
      if (vieja && b.filas.includes(vieja)) { vieja.titulo = f.id; return { nuevos: 0, cambiados: 1 }; }
      await agregarExamenes(b.cliente, [{ ...ex(f), tipo: 'examen', aviso_minutos: aviso ?? 1440 }]);
      return { nuevos: 1, cambiados: 0 };
    },
    sacar: (f) => sacarExamen(b.cliente, ex(f)),
    anotar: (d, f) => ({ fechas: d.fechas.map((x) => (f.vieja && x.vieja === f.vieja ? { id: x.id } : x)), agenda: [...d.agenda.filter((x) => x !== f.vieja), f.id] }),
    quitar: (d, f) => ({ ...d, agenda: d.agenda.filter((x) => x !== f.id) }),
  }, ver());
  return p;
}
const enAgenda = (id: string, aviso_minutos = 1440) => fila({ titulo: id, materia_id: 'm', aviso_minutos });

test('un toque sin querer no pierde el recordatorio que elegiste', async () => {
  const p = pantalla([enAgenda('a', 4320)]);
  await p.toca('a');
  assert.ok(!p.rinde('a') && !p.b.filas.length);
  await p.toca('a');
  assert.equal(p.b.filas[0].aviso_minutos, 4320);
  // Y el mensaje no promete un día antes.
  assert.deepEqual(p.guardados, [{ nuevos: 0, cambiados: 1 }]);
  await p.toca('b');
  assert.equal(p.b.filas[1].aviso_minutos, 1440);
  assert.deepEqual(p.guardados.at(-1), { nuevos: 1, cambiados: 0 });
});

test('la marca cambia al instante y los toques seguidos quedan en el último', async () => {
  const p = pantalla([]);
  void p.toca('a'); assert.ok(p.rinde('a'));
  void p.toca('a'); assert.ok(!p.rinde('a'));
  await p.toca('a');
  assert.ok(p.rinde('a'));
  assert.deepEqual(p.enBase(), ['a']);
});

test('dos mesas que comparten la fecha vieja, tocadas seguidas, quedan las dos', async () => {
  const p = pantalla([enAgenda('vieja')], [{ id: 'a', vieja: 'vieja' }, { id: 'b', vieja: 'vieja' }]);
  void p.toca('a');
  await p.toca('b');
  assert.deepEqual(p.enBase().sort(), ['a', 'b']);
});

test('si no se pudo guardar, la marca vuelve a como estaba y se puede probar de nuevo', async () => {
  const p = pantalla([enAgenda('b')]);
  p.b.fallar = 'antes';
  await p.toca('a'); await p.toca('b');
  assert.ok(!p.rinde('a') && p.rinde('b'));
  assert.equal(p.fallas, 2);
  p.b.fallar = null;
  await p.toca('a');
  assert.deepEqual(p.enBase().sort(), ['a', 'b']);
});

test('con mala red no queda repetido', async () => {
  // Se guardó, pero se perdió la respuesta y tampoco se pudo recargar.
  const p = pantalla([]);
  p.b.filas.push(enAgenda('a'));
  assert.ok(!p.rinde('a'));
  await p.toca('a');
  assert.deepEqual(p.enBase(), ['a']);
  // Falla el borrado cuando ya se había vuelto a marcar.
  const q = pantalla([enAgenda('a')]);
  q.b.fallar = 'antes';
  const primero = q.toca('a');
  const segundo = q.toca('a');
  await primero; q.b.fallar = null; await segundo;
  assert.deepEqual(q.enBase(), ['a']);
  assert.ok(q.rinde('a'));
});
