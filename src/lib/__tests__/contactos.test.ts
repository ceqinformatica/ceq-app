import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUZON_FACULTAD, contactosDe, datosContactos, enlaceValido, fijarContactos, validarBuzon, validarContacto } from '../contactos.ts';
import { fijarTextos } from '../textos-app.ts';

test('sin nada guardado solo está el buzón oficial y ningún contacto', () => {
  fijarTextos([]);
  assert.deepEqual(datosContactos(), { buzon: BUZON_FACULTAD, contactos: [] });
});

test('lo guardado por el CEQ se lee y lo roto se ignora', () => {
  fijarTextos([{ clave: 'contactos', valor: { buzon: 'https://ejemplo.edu.py/buzon', contactos: [
    { grupo: 'ceq', nombre: 'Ana', cargo: 'Presidenta', correo: 'ana@ceq.py', telefono: '', enlace: '' },
    { grupo: 'repres', nombre: '', correo: 'x@y.z' },
    { grupo: 'repres', nombre: 'Luis', telefono: '+595 981 000 000' },
    { grupo: 'repres', nombre: 'Malo', enlace: 'javascript:alert(1)' },
  ] } }]);
  const d = datosContactos();
  assert.equal(d.buzon, 'https://ejemplo.edu.py/buzon');
  assert.equal(d.contactos.length, 2);
  assert.equal(contactosDe(d, 'ceq')[0].nombre, 'Ana');
  assert.equal(contactosDe(d, 'repres')[0].nombre, 'Luis');
});

test('un buzón inválido vuelve al oficial', () => {
  fijarContactos({ buzon: 'javascript:alert(1)', contactos: [] });
  assert.equal(datosContactos().buzon, BUZON_FACULTAD);
  fijarTextos([]);
});

test('validaciones', () => {
  assert.ok('error' in validarContacto({ nombre: 'A' }));
  assert.ok('error' in validarContacto({ nombre: 'A', correo: 'no-es-correo' }));
  assert.ok('error' in validarContacto({ nombre: 'A', telefono: 'abc' }));
  assert.ok('error' in validarContacto({ nombre: 'A', enlace: 'ftp://x.y' }));
  assert.ok('contacto' in validarContacto({ nombre: ' A ', correo: 'a@b.co' }));
  assert.deepEqual(validarBuzon('  '), { buzon: BUZON_FACULTAD });
  assert.ok('error' in validarBuzon('hola'));
  assert.equal(enlaceValido('https://www.qui.una.py/buzon-de-sugerencias/'), true);
  assert.equal(enlaceValido('http://localhost'), false);
});
