import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nombreDelCambio, resumenDelCambio, sePuedeDeshacer, valoresDeReglamento, type CambioAdmin } from '../historial.ts';

const base: CambioAdmin = { id: 1, tabla: 'textos_app', clave: 'ajustes', antes: null, despues: { a: 1 }, usuario_id: null, creado_en: '2026-12-22T00:00:00Z' };

test('describe cambios de textos', () => {
  assert.equal(nombreDelCambio(base), 'Personalizar la app');
  assert.equal(nombreDelCambio({ clave: 'rara' }), 'rara');
  assert.match(resumenDelCambio(base), /por primera vez/);
  assert.match(resumenDelCambio({ ...base, antes: { a: 1 }, despues: null }), /original/);
  assert.match(resumenDelCambio({ ...base, clave: 'carnet', antes: { a: 1 }, despues: { a: 2 } }), /cambió/);
});

test('el reglamento muestra solo los números que cambiaron', () => {
  const c: CambioAdmin = { ...base, tabla: 'reglamento_ajustes', clave: 'reglamento', antes: { peso_firma: 40, peso_final: 60, final_minimo: 60 }, despues: { peso_firma: 50, peso_final: 50, final_minimo: 60 } };
  assert.equal(resumenDelCambio(c), 'Peso de la firma: 40 → 50\nPeso del final: 60 → 50');
  assert.equal(sePuedeDeshacer(c), true);
  assert.equal(sePuedeDeshacer({ ...c, antes: null }), false);
  assert.equal(sePuedeDeshacer(base), true);
});

test('al deshacer el reglamento solo vuelven columnas conocidas y números válidos', () => {
  assert.deepEqual(valoresDeReglamento({ peso_firma: '40.00', id: true, hack: 1, actualizado_en: 'x' }), { peso_firma: 40 });
  assert.equal(valoresDeReglamento({ peso_firma: 'abc' }), null);
  assert.equal(valoresDeReglamento(null), null);
  assert.equal(valoresDeReglamento({}), null);
});

test('solo se deshace lo último de cada clave y solo los campos que cambiaron', async () => {
  const { esUltimoDeSuClave, camposQueCambiaron, valoresDeReglamento: v, resumenAjustes } = await import('../historial.ts');
  const a: CambioAdmin = { ...base, id: 1 };
  const b: CambioAdmin = { ...base, id: 2 };
  const otra: CambioAdmin = { ...base, id: 3, clave: 'glosario' };
  const lista = [otra, b, a];
  assert.equal(esUltimoDeSuClave(b, lista), true);
  assert.equal(esUltimoDeSuClave(a, lista), false);
  assert.equal(esUltimoDeSuClave(otra, lista), true);
  const antes = { final_minimo: 60, peso_firma: 40 };
  const despues = { final_minimo: 50, peso_firma: 40 };
  assert.deepEqual(camposQueCambiaron(antes, despues), ['final_minimo']);
  assert.deepEqual(v(antes, camposQueCambiaron(antes, despues)), { final_minimo: 60 });
  assert.match(resumenAjustes({ apagadas: [] }, { apagadas: ['asistente'], textos: { 'ceq.titulo': 'x' } }), /Funciones ocultas: 1 cambio\(s\)\nTítulos: 1 cambio\(s\)/);
});

test('reordenar los servicios figura en el historial', async () => {
  const { resumenAjustes } = await import('../historial.ts');
  assert.match(resumenAjustes({ apagadas: [] }, { apagadas: [], orden: ['calendario', 'asistente'] }), /Orden de los servicios/);
  assert.equal(resumenAjustes({ orden: ['a', 'b'] }, { orden: ['b', 'a'] }), 'Orden de los servicios: cambió');
  assert.equal(resumenAjustes({}, {}), 'Sin cambios visibles');
});
