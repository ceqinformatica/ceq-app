import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUZON_FACULTAD, contactosDe, nombresDeSeccion, seccionesDe, datosContactos, enlaceValido, fijarContactos, validarBuzon, validarContacto } from '../contactos.ts';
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
  assert.equal(enlaceValido('https://localhost'), false);
});

test('elementos nulos o raros no rompen y las otras claves se aplican', () => {
  fijarTextos([{ clave: 'contactos', valor: { contactos: [null, 1, 'x', { nombre: 'Ok', correo: 'a@b.co' }] } }, { clave: 'carnet', valor: { aviso: 'Texto' } }]);
  assert.equal(datosContactos().contactos.length, 1);
  fijarTextos([]);
});

test('solo se aceptan enlaces https', () => {
  assert.equal(enlaceValido('http://www.qui.una.py/x'), false);
});

test('las secciones agrupan por grupo, sin distinguir mayúsculas, y los viejos van sin título', () => {
  fijarTextos([{ clave: 'contactos', valor: { contactos: [
    { grupo: 'repres', nombre: 'Viejo', correo: 'v@e.co' },
    { grupo: 'repres', seccion: 'Consejo Superior Universitario', nombre: 'Ana', correo: 'a@e.co' },
    { grupo: 'repres', seccion: 'Asamblea Universitaria', nombre: 'Beto', correo: 'b@e.co' },
    { grupo: 'repres', seccion: 'consejo superior universitario ', nombre: 'Cora', correo: 'c@e.co' },
    { grupo: 'ceq', seccion: 'Finanzas', nombre: 'Dani', telefono: '+595 981 000 000' },
    { grupo: 'ceq', seccion: 7, nombre: 'Eli', correo: 'e@e.co' },
  ] } }]);
  const d = datosContactos();
  const r = seccionesDe(d, 'repres');
  assert.deepEqual(r.map((x) => [x.titulo, x.contactos.map((c) => c.nombre)]), [['', ['Viejo']], ['Consejo Superior Universitario', ['Ana', 'Cora']], ['Asamblea Universitaria', ['Beto']]]);
  assert.deepEqual(nombresDeSeccion(d, 'ceq'), ['Finanzas']);
  assert.equal(seccionesDe(d, 'ceq').length, 2);
  assert.ok('error' in validarContacto({ nombre: 'X' }));
  const largo = validarContacto({ nombre: 'X', correo: 'a@b.co', seccion: 'x'.repeat(61) });
  assert.equal('contacto' in largo && largo.contacto.seccion, '');
  fijarTextos([]);
});
