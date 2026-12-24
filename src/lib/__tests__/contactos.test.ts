import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areasDe, BUZON_FACULTAD, buscarContactos, celularParaWhatsApp, contactosDe, enlacesDe, gruposConContactos, nombresDeSeccion, seccionesDe, datosContactos, enlaceValido, fijarContactos, validarBuzon, validarContacto } from '../contactos.ts';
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

test('buscar encuentra por nombre, cargo o área, sin tildes y en los dos grupos', () => {
  fijarTextos([{ clave: 'contactos', valor: { contactos: [
    { grupo: 'ceq', nombre: 'Univ. Ana Díaz', cargo: 'Presidenta', telefono: '0981 000 001' },
    { grupo: 'ceq', seccion: 'Asuntos Académicos', nombre: 'Univ. Luz Peña', cargo: 'Titular', telefono: '0981 000 002' },
    { grupo: 'ceq', seccion: 'Deportes', nombre: 'Univ. Adriana Ruiz', cargo: 'Subsecretaria', telefono: '0981 000 003' },
    { grupo: 'repres', seccion: 'Consejo Directivo', nombre: 'Univ. Luz Peña', cargo: 'Suplente', telefono: '0981 000 002' },
  ] } }]);
  const d = datosContactos();
  const nombres = (q: string) => buscarContactos(d, q).map((c) => `${c.grupo}:${c.nombre}`);
  assert.deepEqual(gruposConContactos(d), ['repres', 'ceq']);
  assert.deepEqual(nombres('academicos'), ['ceq:Univ. Luz Peña']);
  assert.deepEqual(nombres('LUZ pena'), ['repres:Univ. Luz Peña', 'ceq:Univ. Luz Peña']);
  assert.deepEqual(nombres('ana'), ['ceq:Univ. Ana Díaz']); // no "Adriana"
  assert.deepEqual(nombres('presidenta'), ['ceq:Univ. Ana Díaz']);
  assert.deepEqual(nombres('titular de asuntos académicos'), ['ceq:Univ. Luz Peña']);
  assert.deepEqual(nombres('representantes'), ['repres:Univ. Luz Peña']);
  assert.deepEqual(nombres('zzz'), []);
  assert.deepEqual(nombres('  '), []);
  fijarTextos([]);
  assert.deepEqual(gruposConContactos(datosContactos()), []);
});

test('los que no tienen sección se juntan con la sección que se llama igual, sin repetir la fila', () => {
  fijarTextos([{ clave: 'contactos', valor: { contactos: [
    { grupo: 'ceq', seccion: 'Finanzas', nombre: 'Ana', telefono: '0981 000 001' },
    { grupo: 'ceq', seccion: 'comision directiva', nombre: 'Beto', telefono: '0981 000 002' },
    { grupo: 'ceq', nombre: 'Cora', telefono: '0981 000 003' },
    { grupo: 'repres', seccion: 'Representantes', nombre: 'Dani', telefono: '0981 000 004' },
    { grupo: 'repres', nombre: 'Eli', telefono: '0981 000 005' },
  ] } }]);
  const d = datosContactos();
  const ver = (g: 'ceq' | 'repres') => areasDe(d, g).map((a) => [a.titulo, a.contactos.map((c) => c.nombre)]);
  assert.deepEqual(ver('ceq'), [['Comisión Directiva', ['Cora', 'Beto']], ['Finanzas', ['Ana']]]);
  assert.deepEqual(ver('repres'), [['Representantes', ['Eli', 'Dani']]]);
  fijarTextos([{ clave: 'contactos', valor: { contactos: [{ grupo: 'ceq', seccion: 'Comisión Directiva', nombre: 'Beto', telefono: '0981 000 002' }] } }]);
  assert.deepEqual(areasDe(datosContactos(), 'ceq').map((a) => a.titulo), ['Comisión Directiva']);
  assert.deepEqual(areasDe(datosContactos(), 'repres'), []);
  fijarTextos([]);
});

test('WhatsApp sale del celular paraguayo, escrito como sea, y no de otros números', () => {
  for (const t of ['0981 000 001', '0981-000-001', '(0981) 000 001', '981000001', '+595 981 000 001', '595981000001', '00595981000001', '+595 0981 000 001']) assert.equal(celularParaWhatsApp(t), '595981000001', t);
  for (const t of ['', '021 585 562', '(021) 729 0030', '+595 21 585562', '0981 000 00', '0981 000 0011', '+54 9 11 5555 4444', '+55 981 000 001', '*123']) assert.equal(celularParaWhatsApp(t), null, t);
});

test('un solo botón de WhatsApp: manda el enlace cargado y los demás enlaces van aparte', () => {
  const con = (telefono: string, enlace: string) => {
    const r = validarContacto({ grupo: 'ceq', nombre: 'Ana', telefono, enlace, correo: 'a@b.co' });
    assert.ok('contacto' in r);
    return enlacesDe(r.contacto);
  };
  assert.deepEqual(con('0981 000 001', ''), { whatsapp: 'https://wa.me/595981000001', otro: null });
  assert.deepEqual(con('0981 000 001', 'https://wa.me/595982000002'), { whatsapp: 'https://wa.me/595982000002', otro: null });
  assert.deepEqual(con('', 'https://api.whatsapp.com/send?phone=595982000002'), { whatsapp: 'https://api.whatsapp.com/send?phone=595982000002', otro: null });
  assert.deepEqual(con('0981 000 001', 'https://instagram.com/ana'), { whatsapp: 'https://wa.me/595981000001', otro: 'https://instagram.com/ana' });
  assert.deepEqual(con('0981 000 001', 'https://chat.whatsapp.com/abc'), { whatsapp: 'https://wa.me/595981000001', otro: 'https://chat.whatsapp.com/abc' });
  assert.deepEqual(con('021 585 562', 'https://wa.me.otro.com/595'), { whatsapp: null, otro: 'https://wa.me.otro.com/595' });
  assert.deepEqual(con('', ''), { whatsapp: null, otro: null });
});

test('un enlace de WhatsApp incompleto no tapa el celular', () => {
  const con = (telefono: string, enlace: string) => {
    const r = validarContacto({ grupo: 'ceq', nombre: 'Ana', telefono, enlace });
    assert.ok('contacto' in r);
    return enlacesDe(r.contacto).whatsapp;
  };
  for (const e of ['https://wa.me/', 'https://wa.me', 'https://wa.me/?text=hola', 'https://wa.me/hola', 'https://wa.me/595', 'https://api.whatsapp.com/send', 'https://api.whatsapp.com/send?text=x', 'https://api.whatsapp.com/send?phone=', 'https://api.whatsapp.com/send?text=phone=1']) {
    assert.equal(con('0981 000 001', e), 'https://wa.me/595981000001', e);
    assert.equal(con('021 585 562', e), null, e);
  }
  for (const e of ['https://wa.me/5491155554444', 'https://wa.me/+595982000002?text=hola', 'https://wa.me/message/ABC123', 'https://api.whatsapp.com/send?phone=595982000002&text=x', 'https://api.whatsapp.com/send/?text=x&phone=%2B595982000002']) assert.equal(con('0981 000 001', e), e, e);
});
