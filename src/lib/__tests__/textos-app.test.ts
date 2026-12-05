import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fijarTextos, glosario, pasosRecorrido, validarPaso, validarTermino } from '../textos-app.ts';
import { GLOSARIO } from '../glosario.ts';
import { PASOS_RECORRIDO } from '../recorrido.ts';
import { AJUSTES_POR_DEFECTO, fijarAjustes, validarAjustes, formularioDeAjustes } from '../ajustes-reglamento.ts';
import { notaDesdeRendimiento, finalNecesario } from '../reglamento-fcq.ts';

afterEach(() => { fijarTextos(null); fijarAjustes(null); });

test('sin nada guardado se usan los textos de la app', () => {
  assert.equal(glosario(), GLOSARIO);
  assert.deepEqual(pasosRecorrido(), PASOS_RECORRIDO);
});

test('los textos guardados reemplazan a los de la app y lo roto se ignora', () => {
  fijarTextos([
    { clave: 'glosario', valor: [{ termino: 'Firma', texto: 'Nueva' }, { termino: '', texto: 'x' }, 5] },
    { clave: 'recorrido', valor: { inicio: { titulo: 'Hola', texto: 'Texto nuevo' }, firma: { titulo: '', texto: 'x' }, otro: { titulo: 'a', texto: 'b' } } },
  ]);
  assert.deepEqual(glosario(), [{ termino: 'Firma', texto: 'Nueva' }]);
  const pasos = pasosRecorrido();
  assert.equal(pasos.length, PASOS_RECORRIDO.length);
  assert.equal(pasos.find((p) => p.id === 'inicio')?.titulo, 'Hola');
  assert.equal(pasos.find((p) => p.id === 'inicio')?.pestana, 0);
  assert.equal(pasos.find((p) => p.id === 'firma')?.titulo, PASOS_RECORRIDO.find((p) => p.id === 'firma')?.titulo);
  fijarTextos([{ clave: 'glosario', valor: [] }]);
  assert.equal(glosario(), GLOSARIO);
});

test('validaciones de textos', () => {
  assert.ok('error' in validarTermino({ termino: ' ', texto: 'x' }));
  assert.ok('termino' in validarTermino({ termino: ' Firma ', texto: 'Algo' }));
  assert.ok('error' in validarPaso({ titulo: 'x', texto: 'y'.repeat(501) }));
  assert.ok('paso' in validarPaso({ titulo: 'x', texto: 'y' }));
});

test('la escala de notas es editable y tiene que crecer', () => {
  assert.equal(notaDesdeRendimiento(70), 2);
  fijarAjustes({ notaDos: 50, notaTres: 65, notaCuatro: 80, notaCinco: 90 });
  assert.equal(notaDesdeRendimiento(70), 3);
  assert.equal(notaDesdeRendimiento(55), 2);
  assert.equal(finalNecesario(60, 3), 65 - 0.5 > 60 * 0.4 ? Math.ceil(((65 - 0.5 - 24) / 0.6) * 100 - 1e-9) / 100 : 60);
  fijarAjustes({ notaDos: 80, notaTres: 70, notaCuatro: 81, notaCinco: 91 });
  assert.equal(notaDesdeRendimiento(75), 3);
  const f = formularioDeAjustes(AJUSTES_POR_DEFECTO);
  assert.ok('error' in validarAjustes({ ...f, notaTres: '55' }));
  assert.ok('ajustes' in validarAjustes({ ...f, notaTres: '72' }));
  assert.ok('error' in validarAjustes({ ...f, notaTres: '70,5' }));
});

test('el texto del carnet guardado reemplaza al original y lo roto se ignora', async () => {
  const { avisoCarnet, validarAvisoCarnet } = await import('../textos-app.ts');
  const { AVISO_CARNET_PAGO } = await import('../carnet.ts');
  assert.equal(avisoCarnet(), AVISO_CARNET_PAGO);
  fijarTextos([{ clave: 'carnet', valor: { aviso: '  Cuesta 50.000 Gs.  ' } }]);
  assert.equal(avisoCarnet(), 'Cuesta 50.000 Gs.');
  fijarTextos([{ clave: 'carnet', valor: { aviso: 5 } }]);
  assert.equal(avisoCarnet(), AVISO_CARNET_PAGO);
  assert.ok('error' in validarAvisoCarnet('   '));
  assert.ok('error' in validarAvisoCarnet('x'.repeat(401)));
  assert.deepEqual(validarAvisoCarnet(' hola '), { aviso: 'hola' });
});
