import assert from 'node:assert/strict';
import test from 'node:test';
import { textoHistorial } from './historial-de-antes.ts';
import { crearHistorialCurie, type Almacen } from '../almacen-curie.ts';
import { claveCharla, claveHistorial, ID_CHARLA_ANTERIOR, leerCharla, MAX_CHARLAS, textoCharla, type MensajeGuardado } from '../historial-curie.ts';

const T = new Date(2026, 11, 26, 18, 0).getTime();
const MIN = 60_000;

/** Un celular de mentira: el almacén, el reloj y la conversación abierta. Con el mismo `m` y otro `armar` es cerrar y abrir la app. */
function celular(m = new Map<string, string>()) {
  const reloj = { t: T };
  const falla = { leer: new Set<string>(), escribir: false, borrar: new Set<string>(), juntas: 0, claves: 0, alFallar: () => {} };
  const a: Almacen = {
    getItem: async (k) => { if (falla.leer.has(k)) throw new Error('no se pudo leer'); return m.get(k) ?? null; },
    setItem: async (k, v) => { if (falla.escribir) throw new Error('sin lugar'); m.set(k, v); },
    removeItem: async (k) => { if (falla.borrar.has(k)) throw new Error('no se pudo borrar'); m.delete(k); },
    getAllKeys: async () => { if (falla.claves-- > 0) throw new Error('claves'); return [...m.keys()]; },
    multiRemove: async (ks) => { if (falla.juntas-- > 0) { falla.alFallar(); throw new Error('juntas'); } ks.forEach((k) => m.delete(k)); },
  };
  const h = crearHistorialCurie(a, () => reloj.t);
  h.abierta.fijarCuenta('ana');
  const di = (de: 'yo' | 'bot', texto: string) => { const c = h.abierta.ver().charla; c.setMensajes((x) => [...x, { id: c.nuevoId(), de, texto, en: reloj.t } as MensajeGuardado]); };
  const afuera = (min: number, mientras?: () => void) => { h.abierta.salir(); mientras?.(); reloj.t += min * MIN; return h.abierta.volver(); };
  const textos = () => h.abierta.ver().mensajes.map((x) => x.texto);
  const titulos = async (uid = 'ana') => (await h.cargar(uid))?.map((c) => c.titulo) ?? null;
  return { m, reloj, falla, h, di, afuera, textos, titulos };
}

test('abrir la app empieza con un chat vacío y lo anterior queda en el historial', async () => {
  const c = celular();
  c.di('yo', 'mi promedio'); c.di('bot', '4,2');
  await c.h.guardarYa();
  const d = celular(c.m);
  assert.deepEqual(d.textos(), []);
  assert.deepEqual(await d.titulos(), ['Mi promedio']);
  d.h.abierta.abrir((await d.h.cargar('ana'))![0]);
  assert.deepEqual(d.textos(), ['mi promedio', '4,2']);
  d.reloj.t += MIN;
  d.di('yo', 'y si apruebo otra');
  await d.h.guardarYa();
  const [una, ...resto] = (await d.h.cargar('ana'))!;
  assert.equal(resto.length, 0, 'seguir una vieja no crea otra');
  assert.deepEqual(una.mensajes.map((x) => x.id), [1, 2, 3]);
  assert.equal(una.ultimo, T + MIN);
});

test('un chat vacío no se guarda', async () => {
  const c = celular();
  c.h.abierta.empezar(); c.h.abierta.escribir('a medias'); c.h.abierta.empezar();
  await c.h.guardarYa();
  assert.equal(c.m.size, 0);
});

test('volver después de más de un minuto empieza otro; menos de eso, sigue', async () => {
  const c = celular();
  c.di('yo', 'mi promedio'); c.di('bot', '4,2');
  assert.equal(c.afuera(1), false);
  assert.equal(c.textos().length, 2);
  assert.equal(c.afuera(1.1), true);
  assert.deepEqual(c.textos(), []);
  c.di('yo', 'mis clases');
  await c.h.guardarYa();
  assert.deepEqual((await c.titulos())!.sort(), ['Mi promedio', 'Mis clases']);
});

test('una respuesta en camino no se corta ni cambia de lugar por salir un rato', () => {
  const c = celular();
  const charla = c.h.abierta.ver().charla;
  c.di('yo', 'pregunta larga'); charla.setPensando(true);
  assert.equal(c.afuera(10), false, 'todavía no llegó');
  c.di('bot', 'llegó'); charla.setPensando(false);
  assert.deepEqual(c.textos(), ['pregunta larga', 'llegó']);
  // Llega mientras está afuera: se conserva para que la vea; la próxima vez ya empieza otro.
  c.di('yo', 'otra'); charla.setPensando(true);
  assert.equal(c.afuera(10, () => { c.di('bot', 'llegó afuera'); charla.setPensando(false); }), false);
  assert.equal(c.textos().at(-1), 'llegó afuera');
  assert.equal(c.afuera(10), true);
});

test('lo escrito sin enviar sigue en el campo, también en el chat nuevo', () => {
  const c = celular();
  c.di('yo', 'a'); c.h.abierta.escribir('iba a preguntar');
  assert.equal(c.afuera(5), true);
  assert.equal(c.h.abierta.ver().texto, 'iba a preguntar');
});

test('leyendo un documento oficial o reportando no se pierde el chat', () => {
  const c = celular();
  c.di('yo', 'a');
  c.h.abierta.abreDocumento();
  assert.equal(c.afuera(10), false);
  assert.equal(c.afuera(10), true, 'vale para esa salida, no para la siguiente');
  c.di('yo', 'b'); c.h.abierta.abreDocumento();
  assert.equal(c.afuera(16), true);
  c.di('yo', 'c'); c.h.abierta.retener(true);
  assert.equal(c.afuera(10), false);
  c.h.abierta.retener(false);
  assert.equal(c.afuera(10), true);
});

test('lo que llega tarde a una conversación cerrada no cae en otra', async () => {
  const c = celular();
  const vieja = c.h.abierta.ver().charla;
  c.di('yo', 'a'); vieja.setPensando(true); vieja.ocupado.current = true;
  await c.h.borrarTodo();
  c.h.abierta.fijarCuenta('beto');
  c.di('yo', 'de beto'); c.h.abierta.ver().charla.setPensando(true);
  vieja.setMensajes((x) => [...x, { id: 9, de: 'bot', texto: 'para ana' }]); vieja.setPensando(false);
  assert.deepEqual(c.textos(), ['de beto']);
  assert.equal(c.h.abierta.ver().pensando, true);
  assert.equal(c.h.abierta.ver().charla.ocupado.current, false);
  await c.h.guardarYa();
  assert.deepEqual(await c.titulos('ana'), []);
  assert.deepEqual(await c.titulos('beto'), ['De beto']);
});

test('cerrar sesión borra todo, también lo que estaba por guardarse y lo escrito', async () => {
  const c = celular(new Map([[claveHistorial('ana'), textoHistorial([{ id: 1, de: 'yo', texto: 'vieja' }])], [claveCharla('otra', 'x'), '{}'], ['ceq.otra.cosa', '1']]));
  c.di('yo', 'secreto'); c.h.abierta.escribir('más');
  const guardando = c.h.guardarYa();
  c.di('yo', 'otro secreto');
  await Promise.all([guardando, c.h.borrarTodo()]);
  await c.h.guardarYa();
  assert.deepEqual([...c.m.keys()], ['ceq.otra.cosa']);
  assert.deepEqual([c.h.abierta.ver().mensajes, c.h.abierta.ver().texto, c.h.abierta.ver().uid], [[], '', null]);
});

test('cambiar de cuenta sin cerrar sesión no mezcla nada', async () => {
  const c = celular();
  c.di('yo', 'de ana'); c.h.abierta.escribir('borrador de ana');
  c.h.abierta.fijarCuenta('ana');
  assert.equal(c.textos().length, 1, 'la misma cuenta no reinicia');
  c.h.abierta.fijarCuenta('beto');
  assert.deepEqual([c.textos(), c.h.abierta.ver().texto], [[], '']);
  c.di('yo', 'de beto');
  await c.h.guardarYa();
  assert.deepEqual([await c.titulos('ana'), await c.titulos('beto')], [['De ana'], ['De beto']]);
});

test('la conversación única de antes se convierte una sola vez', async () => {
  const c = celular(new Map([[claveHistorial('ana'), textoHistorial([{ id: 4, de: 'yo', texto: 'mi promedio', en: T - 1000 }])]]));
  assert.deepEqual(c.textos(), []);
  c.di('yo', 'mis clases');
  await c.h.guardarYa();
  assert.equal(c.m.has(claveHistorial('ana')), false);
  assert.deepEqual(await c.titulos(), ['Mis clases', 'Mi promedio']);
});

test('sin lugar para convertir la de antes, se ve igual con las demás y se puede borrar', async () => {
  const vieja = textoHistorial([{ id: 4, de: 'yo', texto: 'mi promedio', en: T - 1000 }]);
  const sola = celular(new Map([[claveHistorial('ana'), vieja]]));
  sola.falla.escribir = true;
  assert.deepEqual(await sola.titulos(), ['Mi promedio']);
  assert.equal(sola.m.get(claveHistorial('ana')), vieja, 'no se pierde');
  const c = celular();
  c.di('yo', 'mis clases');
  await c.h.guardarYa();
  c.m.set(claveHistorial('ana'), vieja);
  c.falla.escribir = true;
  assert.deepEqual(await c.titulos(), ['Mis clases', 'Mi promedio']);
  await c.h.borrarUna('ana', ID_CHARLA_ANTERIOR);
  assert.deepEqual(await c.titulos(), ['Mis clases'], 'borrada de verdad: no vuelve');
  // Con lugar otra vez, se convierte.
  c.m.set(claveHistorial('ana'), vieja);
  c.falla.escribir = false;
  await c.titulos();
  assert.deepEqual([c.m.has(claveHistorial('ana')), c.m.has(claveCharla('ana', ID_CHARLA_ANTERIOR))], [false, true]);
});

test('si la clave vieja no se pudo borrar, no pisa lo que se escribió después', async () => {
  const c = celular(new Map([[claveHistorial('ana'), textoHistorial([{ id: 1, de: 'yo', texto: 'mi promedio', en: T - 1000 }])]]));
  c.falla.borrar.add(claveHistorial('ana'));
  c.h.abierta.abrir((await c.h.cargar('ana'))![0]);
  c.di('yo', 'y mis clases');
  await c.h.guardarYa();
  c.falla.borrar.clear();
  assert.deepEqual((await c.h.cargar('ana'))!.map((x) => x.mensajes.length), [2]);
  assert.equal(c.m.has(claveHistorial('ana')), false);
});

test('si la primera vez no se pudo guardar, al lograrlo se ordena igual', async () => {
  const c = celular(new Map([[claveHistorial('ana'), textoHistorial([{ id: 1, de: 'yo', texto: 'mi promedio' }])]]));
  c.falla.escribir = true;
  c.di('yo', 'mis clases');
  await c.h.guardarYa();
  c.falla.escribir = false;
  c.di('yo', 'y mañana');
  await c.h.guardarYa();
  assert.equal(c.m.has(claveHistorial('ana')), false);
  assert.equal(c.m.size, 2);
});

test('cerrar sesión insiste si el primer borrado falla, y una que no se borra no deja las demás', async () => {
  for (const caso of ['claves', 'juntas'] as const) {
    const c = celular(new Map([['ceq.curie.historial.a.1', 'x'], ['ceq.curie.historial.b.2', 'x'], ['ceq.otra', '1']]));
    c.falla[caso] = 1;
    await c.h.borrarTodo();
    assert.deepEqual([...c.m.keys()], ['ceq.otra'], caso);
  }
  const c = celular(new Map([['ceq.curie.historial.a.1', 'x'], ['ceq.curie.historial.b.2', 'x']]));
  c.falla.juntas = 1;
  c.falla.borrar.add('ceq.curie.historial.a.1');
  await c.h.borrarTodo();
  assert.deepEqual([...c.m.keys()], ['ceq.curie.historial.a.1']);
});

test('si solo está la de antes y no se puede leer, lo dice; rota es como si no hubiera', async () => {
  const vieja = textoHistorial([{ id: 1, de: 'yo', texto: 'mi promedio' }]);
  for (const clave of [claveHistorial('ana'), claveCharla('ana', ID_CHARLA_ANTERIOR)]) {
    const c = celular(new Map([[claveHistorial('ana'), vieja]]));
    c.falla.leer.add(clave);
    assert.equal(await c.titulos(), null, clave);
    assert.equal(c.m.get(claveHistorial('ana')), vieja, 'no se pierde');
    c.falla.leer.clear();
    assert.deepEqual(await c.titulos(), ['Mi promedio'], 'al reintentar aparece');
  }
  const conOtra = celular();
  conOtra.di('yo', 'mis clases');
  await conOtra.h.guardarYa();
  conOtra.m.set(claveHistorial('ana'), vieja);
  conOtra.falla.leer.add(claveHistorial('ana'));
  assert.deepEqual(await conOtra.titulos(), ['Mis clases'], 'las demás se ven');
  const conRota = celular(new Map([[claveHistorial('ana'), vieja], [claveCharla('ana', 'x'), '{']]));
  conRota.falla.leer.add(claveHistorial('ana'));
  assert.equal(await conRota.titulos(), null, 'una rota no tapa que la otra no se pudo leer');
  const rota = celular(new Map([[claveHistorial('ana'), '{']]));
  rota.falla.borrar.add(claveHistorial('ana'));
  assert.deepEqual(await rota.titulos(), []);
});

test('cerrar sesión mientras se convierte la de antes no deja nada', async () => {
  const c = celular(new Map([[claveHistorial('ana'), textoHistorial([{ id: 1, de: 'yo', texto: 'mi promedio' }])]]));
  await Promise.all([c.h.cargar('ana'), c.h.borrarTodo()]);
  assert.equal(c.m.size, 0);
});

test('el segundo intento al cerrar sesión no toca lo de quien entra después', async () => {
  const c = celular(new Map([['ceq.curie.historial.ana.1', 'x']]));
  c.falla.juntas = 1;
  c.falla.alFallar = () => { c.m.set('ceq.curie.historial.beto.2', 'x'); };
  await c.h.borrarTodo();
  assert.deepEqual([...c.m.keys()], ['ceq.curie.historial.beto.2']);
});

test('borrar una deja las demás; borrar todas no toca otra cuenta', async () => {
  const c = celular();
  for (const t of ['uno', 'dos', 'tres']) { c.reloj.t += MIN; c.di('yo', t); await c.h.guardarYa(); if (t !== 'tres') c.h.abierta.empezar(); }
  c.m.set(claveCharla('beto', 'b'), textoCharla({ id: 'b', titulo: 'B', inicio: 1, ultimo: 1, mensajes: [{ id: 1, de: 'yo', texto: 'b' }] }));
  assert.deepEqual(await c.titulos(), ['Tres', 'Dos', 'Uno']);
  await c.h.borrarUna('ana', (await c.h.cargar('ana'))![1].id);
  assert.deepEqual(await c.titulos(), ['Tres', 'Uno']);
  c.di('yo', 'sigue'); // pendiente de guardar
  const abierta = c.h.abierta.idAbierta()!;
  c.h.abierta.empezar();
  await c.h.borrarUna('ana', abierta);
  await c.h.guardarYa();
  assert.deepEqual(await c.titulos(), ['Uno']);
  await c.h.borrarLasDe('ana');
  assert.deepEqual([await c.titulos(), await c.titulos('beto')], [[], ['B']]);
});

test('al guardar una nueva salen las que pasan de 30, y las rotas', async () => {
  const c = celular(new Map([[claveCharla('ana', 'rota'), '{']]));
  for (let i = 0; i < MAX_CHARLAS + 2; i++) { c.reloj.t += MIN; c.h.abierta.empezar(); c.di('yo', `tema ${i}`); await c.h.guardarYa(); }
  assert.equal(c.m.size, MAX_CHARLAS);
  assert.equal((await c.titulos())!.at(-1), 'Tema 2');
});

test('si una no se puede leer, las demás se ven y esa no se borra; si falla todo, lo dice', async () => {
  const c = celular();
  for (const t of ['uno', 'dos']) { c.reloj.t += MIN; c.h.abierta.empezar(); c.di('yo', t); await c.h.guardarYa(); }
  const claves = [...c.m.keys()];
  c.falla.leer.add(claves[0]);
  assert.deepEqual(await c.titulos(), ['Dos']);
  assert.ok(c.m.has(claves[0]));
  c.falla.leer.add(claves[1]);
  assert.equal(await c.titulos(), null);
});

test('pasar rápido de una a otra guarda las dos', async () => {
  const c = celular();
  c.di('yo', 'uno');
  c.h.abierta.empezar();
  c.di('yo', 'dos');
  await c.h.guardarYa();
  assert.deepEqual((await c.titulos())!.sort(), ['Dos', 'Uno']);
  assert.ok([...c.m].every(([k, v]) => leerCharla(k, v)));
});
