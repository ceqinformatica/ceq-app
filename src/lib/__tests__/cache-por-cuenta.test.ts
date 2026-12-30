/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { crearCachePorCuenta } from '../cache-por-cuenta.ts';
import { fijarCuentaAbierta, turnoDeCuenta } from '../cuenta-abierta.ts';

const guardado = new Map<string, string>();
/** Frena la próxima lectura o escritura del celular hasta que se la suelta. */
let freno: Promise<void> = Promise.resolve();
const almacen = {
  getItem: async (k: string) => { const v = guardado.get(k) ?? null; await freno; return v; },
  setItem: async (k: string, v: string) => { await freno; guardado.set(k, v); },
  removeItem: async (k: string) => { guardado.delete(k); },
  getAllKeys: async () => [...guardado.keys()],
  multiRemove: async (ks: string[]) => ks.forEach((k) => guardado.delete(k)),
};
const frenar = () => {
  let soltar = () => {};
  freno = new Promise((r) => { soltar = r; });
  return soltar;
};
let cache = crearCachePorCuenta(almacen);
/** Lo que hace SesionProvider. */
const entrar = (uid: string | null) => {
  cache.fijarUsuario(uid);
  fijarCuentaAbierta(uid);
};
const salir = async () => {
  const b = cache.borrar();
  entrar(null);
  await b;
};
const pausa = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
  freno = Promise.resolve();
  entrar(null);
  guardado.clear();
  cache = crearCachePorCuenta(almacen);
});

test('lo que se pidió con una cuenta y llega con otra abierta no queda guardado en ninguna', async () => {
  entrar('A');
  const pedido = cache.sellar();
  await salir();
  entrar('B');
  await cache.guardar('finales:m1', ['nota de A'], pedido);
  assert.equal(cache.leerYa('finales:m1'), null);
  assert.equal(await cache.leer('finales:m1'), null);
  assert.equal(guardado.size, 0);
  assert.equal(cache.esDeEstaCuenta(pedido), false);
});

test('tampoco si se cambia de cuenta sin cerrar sesión, ni si vuelve a entrar la misma', async () => {
  entrar('A');
  const pedido = cache.sellar();
  entrar('B');
  await cache.guardar('k', 'de A', pedido);
  assert.equal(guardado.size, 0);
  entrar('A');
  await cache.guardar('k', 'de A, de la vez anterior', pedido);
  assert.equal(guardado.size, 0);
  // Lo que se pide ahora sí queda, y solo para esta cuenta.
  await cache.guardar('k', 'de A', cache.sellar());
  assert.equal(cache.leerYa<string>('k')?.valor, 'de A');
  entrar('B');
  assert.equal(cache.leerYa('k'), null);
  assert.equal(await cache.leer('k'), null);
});

test('una lectura o una escritura del celular que estaba en camino al cambiar de cuenta se descarta', async () => {
  entrar('A');
  await cache.guardar('k', 'de A', cache.sellar());
  const otra = crearCachePorCuenta(almacen); // la app recién abierta: nada en memoria
  otra.fijarUsuario('A');
  const soltar = frenar();
  const lectura = otra.leer('k');
  fijarCuentaAbierta('B');
  otra.fijarUsuario('B');
  soltar();
  assert.equal(await lectura, null);

  entrar('A');
  const seguir = frenar();
  const escritura = cache.guardar('k2', 'de A', cache.sellar());
  const salida = salir();
  seguir();
  await Promise.all([escritura, salida]);
  assert.equal([...guardado.keys()].filter((k) => k.includes('k2')).length, 0);
});

test('entrar sin nadie antes no descarta lo que ya se estaba pidiendo', () => {
  const turno = turnoDeCuenta();
  fijarCuentaAbierta('A');
  fijarCuentaAbierta('A');
  assert.equal(turnoDeCuenta(), turno);
  fijarCuentaAbierta(null);
  assert.equal(turnoDeCuenta(), turno + 1);
});

test('un dato queda con la hora en que se pidió, no con la hora en que llegó', async () => {
  entrar('A');
  const pedido = cache.sellar();
  await pausa();
  const cambio = Date.now(); // la persona guarda algo en otra pantalla
  await cache.guardar('malla', 'vieja', pedido);
  const g = cache.leerYa<string>('malla');
  assert.equal(g?.guardado, pedido.t);
  assert.ok(g!.guardado < cambio, 'la próxima pantalla sabe que es de antes del cambio');
});

test('con la red lenta, el pedido más viejo no pisa al más nuevo aunque llegue último', async () => {
  entrar('A');
  const primero = cache.sellar();
  await pausa();
  const segundo = cache.sellar();
  await cache.guardar('malla', 'nueva', segundo);
  await cache.guardar('malla', 'vieja', primero);
  assert.equal(cache.leerYa<string>('malla')?.valor, 'nueva');
  assert.match([...guardado.values()][0], /nueva/);
});

test('una hora del futuro (reloj mal puesto) no traba lo que se guarda después', async () => {
  entrar('A');
  await cache.guardar('malla', 'con el reloj mal', { ...cache.sellar(), t: Date.now() + 1e9 });
  await cache.guardar('malla', 'nueva', cache.sellar());
  assert.equal(cache.leerYa<string>('malla')?.valor, 'nueva');
});

test('cada pantalla recibe su copia, y al cerrar sesión no queda nada', async () => {
  entrar('A');
  await cache.guardar('k', { lista: [1] }, cache.sellar());
  cache.leerYa<{ lista: number[] }>('k')!.valor.lista.push(2);
  assert.deepEqual(cache.leerYa('k')?.valor, { lista: [1] });
  await salir();
  entrar('A');
  assert.equal(cache.leerYa('k'), null);
  assert.equal(guardado.size, 0);
});

test('las pantallas, la sesión, el widget y los pedidos a la base usan la misma regla', () => {
  const lee = (r: string) => readFileSync(r, 'utf8');
  const datos = lee('src/datos/usarDatos.ts');
  // Se sella antes de pedir; con la hora del pedido; y se mira después de cada espera.
  assert.match(datos, /const pedido = sellar\(\);[^]*?const inicio = Date\.now\(\);[^]*?cargar\(\)[^]*?if \(tarde\(\)\) return;[^]*?sello\.current = \{ \.\.\.pedido, t: inicio \};/);
  assert.equal(datos.match(/if \(tarde\(\)\) return;/g)?.length, 3);
  assert.match(lee('src/components/finales.tsx'), /const sello = sellar\(\);\s*return cargarFinales\(materiaId\)[^]*?if \(!esDeEstaCuenta\(sello\)\) return;/);
  assert.match(lee('src/context/SesionProvider.tsx'), /const fijarCuenta = useCallback[^]*?fijarCuentaAbierta\(uid\);\s*uidSesion\.current = uid;/);
  assert.match(lee('src/datos/widget.ts'), /generacionWidget = \(\) => generacion \+ turnoDeCuenta\(\)/);
  assert.doesNotMatch(lee('src/datos/widget.ts'), /gen !== generacion\b(?!Widget)/);
  // Lo leído con otra cuenta no se entrega; un guardado sí contesta (si no, se repetiría en la cuenta nueva).
  assert.match(lee('src/lib/supabase.ts'), /if \(turno !== turnoDeCuenta\(\) && !escribe && esLecturaDeDatos\(direccion\)\) throw/);
});
