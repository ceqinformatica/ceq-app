/// <reference types="node" />
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { adelantarPantallas } from '../adelantar.ts';
import { crearCachePorCuenta } from '../cache-por-cuenta.ts';
import { fijarCuentaAbierta } from '../cuenta-abierta.ts';

const celular = new Map<string, string>();
const almacen = {
  getItem: async (k: string) => celular.get(k) ?? null,
  setItem: async (k: string, v: string) => { celular.set(k, v); },
  removeItem: async (k: string) => { celular.delete(k); },
  getAllKeys: async () => [...celular.keys()],
  multiRemove: async (ks: string[]) => ks.forEach((k) => celular.delete(k)),
};
const abrirApp = (uid: string) => {
  const c = crearCachePorCuenta(almacen);
  fijarCuentaAbierta(uid);
  c.fijarUsuario(uid);
  return c;
};
beforeEach(() => celular.clear());

test('lo que nunca se guardó se pide una vez y queda listo para la próxima', async () => {
  let pedidos = 0;
  const lista = [['tutorias', async () => { pedidos++; return ['Lucía']; }]] as const;
  const c = abrirApp('ana');
  assert.equal(c.leerYa('tutorias'), null);
  await adelantarPantallas(c, lista);
  assert.deepEqual(c.leerYa('tutorias')?.valor, ['Lucía']);
  // Se cierra y se vuelve a abrir la app: sale del celular, sin pedir de nuevo.
  const otraVez = abrirApp('ana');
  await adelantarPantallas(otraVez, lista);
  assert.deepEqual(otraVez.leerYa('tutorias')?.valor, ['Lucía']);
  assert.equal(pedidos, 1);
});

test('si una falla o no tiene nada, las demás siguen', async () => {
  const c = abrirApp('ana');
  await adelantarPantallas(c, [
    ['avisos', async () => { throw new Error('sin internet'); }],
    ['carnet', async () => null],
    ['tramites', async () => ['constancia']],
  ]);
  assert.equal(c.leerYa('avisos'), null);
  assert.equal(c.leerYa('carnet'), null);
  assert.deepEqual(c.leerYa('tramites')?.valor, ['constancia']);
});

test('no pisa lo que la pantalla cargó mientras tanto', async () => {
  const c = abrirApp('ana');
  let soltar = () => {};
  const freno = new Promise<void>((r) => { soltar = r; });
  let pidioAvisos = false;
  const todo = adelantarPantallas(c, [
    ['tutorias', async () => { await freno; return ['de antes']; }],
    ['avisos', async () => { pidioAvisos = true; return ['de antes']; }],
  ]);
  await new Promise((r) => setTimeout(r, 5));
  // Entró a las dos pantallas mientras el primer pedido viajaba.
  await c.guardar('tutorias', ['nuevo'], c.sellar());
  await c.guardar('avisos', ['nuevo'], c.sellar());
  soltar();
  await todo;
  assert.deepEqual(c.leerYa('tutorias')?.valor, ['nuevo']);
  assert.deepEqual(c.leerYa('avisos')?.valor, ['nuevo']);
  assert.equal(pidioAvisos, false);
});

test('si cambia la cuenta a mitad, no se guarda nada de la anterior ni se sigue pidiendo', async () => {
  const c = abrirApp('ana');
  let pidioCarnet = false;
  await adelantarPantallas(c, [
    ['tutorias', async () => { fijarCuentaAbierta('beto'); c.fijarUsuario('beto'); return ['de Ana']; }],
    ['carnet', async () => { pidioCarnet = true; return 'de Ana'; }],
  ]);
  assert.equal(c.leerYa('tutorias'), null);
  assert.equal(pidioCarnet, false);
  assert.equal(celular.size, 0);
});
