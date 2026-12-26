import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// El almacenamiento cifrado del celular, simulado: `falla` hace que una clave no se pueda leer.
const celular = { datos: new Map<string, string>(), comun: new Map<string, string>(), falla: (_k: string): boolean => false };
(globalThis as { celularDePrueba?: typeof celular }).celularDePrueba = celular;
const SIMULADOS: Record<string, string> = {
  '@react-native-async-storage/async-storage': `const c = globalThis.celularDePrueba.comun;
    export default { getItem: async (k) => c.get(k) ?? null, setItem: async (k, v) => { c.set(k, v); }, removeItem: async (k) => { c.delete(k); } };`,
  'react-native': "export const Platform = { OS: 'android' };",
  'expo-secure-store': `const c = globalThis.celularDePrueba;
    export const getItemAsync = async (k) => { if (c.falla(k)) throw new Error('no se pudo descifrar'); return c.datos.get(k) ?? null; };
    export const setItemAsync = async (k, v) => { c.datos.set(k, v); };
    export const deleteItemAsync = async (k) => { c.datos.delete(k); };`,
};
registerHooks({
  resolve(ruta, contexto, sigue) {
    if (ruta in SIMULADOS) return { url: `simulado:${ruta}`, format: 'module', shortCircuit: true };
    return sigue(/^\.\/[\w-]+$/.test(ruta) ? `${ruta}.ts` : ruta, contexto);
  },
  load(url, contexto, sigue) {
    if (url.startsWith('simulado:')) return { format: 'module', source: SIMULADOS[url.slice('simulado:'.length)], shortCircuit: true };
    return sigue(url, contexto);
  },
});
const { borrarPin, comprobarPin, fijarCuentaPin, guardarPin, largoPin, pinActivo } = await import('../pinGuardado.ts');

test('el PIN de una cuenta sigue después de salir, entrar con otra y volver', async () => {
  fijarCuentaPin('cuenta-a');
  assert.equal(await guardarPin('2580'), null);
  fijarCuentaPin(null);
  assert.equal(await pinActivo(), false);
  fijarCuentaPin('cuenta-b');
  assert.equal(await pinActivo(), false);
  fijarCuentaPin(null);
  fijarCuentaPin('cuenta-a');
  assert.equal(await pinActivo(), true);
  assert.deepEqual(await comprobarPin('2580'), { ok: true });
});

test('un PIN guardado que no se puede leer cuenta como activo, no como "sin PIN"', async () => {
  fijarCuentaPin('cuenta-a');
  celular.falla = (k) => k === 'ceq_pin.cuenta-a';
  assert.equal(await pinActivo(), true);
  await assert.rejects(largoPin());
  // La otra cuenta, sin PIN, no queda bloqueada.
  fijarCuentaPin('cuenta-b');
  assert.equal(await pinActivo(), false);
  celular.falla = () => false;
  fijarCuentaPin('cuenta-a');
  assert.equal(await largoPin(), 4);
});

test('si la lectura falla una sola vez, el PIN se pide igual', async () => {
  fijarCuentaPin('cuenta-a');
  let fallos = 1;
  celular.falla = (k) => k === 'ceq_pin.cuenta-a' && fallos-- > 0;
  assert.equal(await largoPin(), 4);
  celular.falla = () => false;
});

test('si el sistema borró el PIN cifrado, la app no se abre sola', async () => {
  fijarCuentaPin('cuenta-a');
  celular.datos.delete('ceq_pin.cuenta-a');
  assert.equal(await pinActivo(), true);
  await assert.rejects(largoPin(), /pin-perdido/);
  // Confirmada la cuenta, elegir otro PIN lo arregla.
  assert.equal(await guardarPin('1928'), null);
  assert.equal(await largoPin(), 4);
  assert.deepEqual(await comprobarPin('1928'), { ok: true });
});

test('quitar el PIN de verdad no deja la cuenta bloqueada', async () => {
  fijarCuentaPin('cuenta-a');
  await borrarPin();
  assert.equal(await pinActivo(), false);
  assert.equal(await largoPin(), null);
});

test('un PIN puesto con una versión anterior queda marcado al leerlo', async () => {
  fijarCuentaPin('cuenta-c');
  assert.equal(await guardarPin('2580'), null);
  celular.comun.clear();
  assert.equal(await pinActivo(), true);
  celular.datos.delete('ceq_pin.cuenta-c');
  assert.equal(await pinActivo(), true);
});
