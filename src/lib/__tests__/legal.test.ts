/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORREO_CONTACTO, PRIVACIDAD, TERMINOS, encabezadoArticulo, letraInciso, numerosDeApartados, textosDe, textosDeSeccion } from '../legal.ts';

const DOCUMENTOS = [PRIVACIDAD, TERMINOS];

test('los textos no usan punto centrado ni viñeta de punto como separador', () => {
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!/[·•]/.test(t), `${d.titulo}: ${t}`);
});

test('se leen dentro de la app: ningún texto manda a una página web', () => {
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!/https?:\/\/|www\.|\.html/i.test(t), `${d.titulo}: ${t}`);
});

test('cada documento tiene fecha, introducción y secciones con contenido', () => {
  for (const d of DOCUMENTOS) {
    assert.match(d.actualizado, /^\d{1,2} de [a-z]+ de \d{4}$/);
    assert.ok(d.intro.length > 40);
    assert.ok(d.secciones.length >= 4);
    const titulos = d.secciones.map((s) => s.titulo);
    assert.equal(new Set(titulos).size, titulos.length, `${d.titulo}: secciones repetidas`);
    for (const s of d.secciones) assert.ok(s.bloques.length > 0 && textosDeSeccion(s).length > 1, `${d.titulo}: ${s.titulo} vacía`);
  }
});

test('los dos terminan con el contacto de la Secretaría de Informática', () => {
  for (const d of DOCUMENTOS) {
    const ultima = d.secciones[d.secciones.length - 1];
    assert.equal(ultima.titulo, 'Contacto');
    assert.ok(textosDeSeccion(ultima).some((p) => p.includes(CORREO_CONTACTO)));
  }
});

test('la política cuenta qué se borra y qué se conserva al eliminar la cuenta', () => {
  const borrar = PRIVACIDAD.secciones.find((s) => s.titulo === 'Eliminación de la cuenta y de los datos');
  assert.ok(borrar);
  const texto = textosDeSeccion(borrar).join(' ');
  assert.match(texto, /Eliminar mi cuenta/);
  assert.match(texto, /fotos de carnet/);
  assert.match(texto, /padrón de socios/);
});

test('la política nombra los servicios externos y a quién valida carnets', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  for (const palabra of ['Supabase', 'Expo', 'Google', 'Apple', 'Microsoft', 'Brevo', 'fuera de Paraguay', 'comercios', 'cédula', 'queda registrada']) {
    assert.ok(texto.includes(palabra), palabra);
  }
  assert.ok(!/al instante/i.test(texto), 'el borrado de fotos depende del celular: no prometer "al instante"');
  assert.ok(!/ningún dato que te identifique/i.test(texto), 'la administración ve quién manda cada sugerencia mientras hay cuenta');
  assert.match(texto, /quién envió cada una/);
  for (const frase of ['cambiarle el rol', 'si tiene cuenta en la App', 'recuperación del PIN', 'fecha de pago', 'registro de las verificaciones', 'dos (2) días', 'No ven sus notas', 'treinta (30) días', 'no se envían a ningún servidor']) {
    assert.ok(texto.includes(frase), frase);
  }
  assert.ok(!/se borra al cerrar sesión\./i.test(texto), 'el identificador queda hasta 2 días en el registro de envíos');
});

test('los términos dicen que se aceptan al crear la cuenta y qué ley se aplica', () => {
  const texto = textosDe(TERMINOS).join(' ');
  assert.match(texto, /Al crear su cuenta, el Usuario acepta estos Términos/);
  assert.match(texto, /República del Paraguay/);
});

test('las secciones se arman con apartados, incisos y listas, como en la página de reservas', () => {
  for (const d of DOCUMENTOS) {
    const tipos = new Set(d.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
    for (const t of ['apartado', 'incisos', 'lista', 'nota'] as const) assert.ok(tipos.has(t), `${d.titulo}: sin ${t}`);
  }
  const tiposPrivacidad = new Set(PRIVACIDAD.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
  assert.ok(tiposPrivacidad.has('pasos'));
});

test('redacción formal e impersonal: sin voseo ni primera persona', () => {
  const voseo = /\b(vos|tenés|podés|cargás|mandás|pedís|importás|activás|votás|usá|cuidá|tocá|entrá|bajá|escribí|escribinos|avisanos|consultá|confirmá|aceptás|tus?|nosotros|guardamos|vendemos|usamos|borramos|avisamos|cambiamos|accedemos|mostramos)\b/i;
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!voseo.test(t), `${d.titulo}: ${t}`);
});

test('los artículos se numeran como en reservas: "Artículo N.", apartados N.M. e incisos a)', () => {
  assert.equal(encabezadoArticulo(3, PRIVACIDAD.secciones[2]), 'Artículo 3. Destinatarios y acceso');
  const eliminar = PRIVACIDAD.secciones.findIndex((s) => s.titulo === 'Eliminación de la cuenta y de los datos');
  const numeros = numerosDeApartados(eliminar + 1, PRIVACIDAD.secciones[eliminar]);
  assert.deepEqual(numeros.filter(Boolean).slice(0, 2), [`${eliminar + 1}.1.`, `${eliminar + 1}.2.`]);
  // Los pasos y la nota no llevan número ni corren la numeración.
  assert.equal(numeros[1], null);
  assert.deepEqual([0, 1, 2].map(letraInciso), ['a)', 'b)', 'c)']);
});

test('la remisión entre documentos lleva a una pantalla de la app', () => {
  for (const d of DOCUMENTOS) for (const s of d.secciones) for (const b of s.bloques) {
    if (b.tipo !== 'remision') continue;
    assert.ok(b.nombre.length > 3);
    assert.ok(['/privacidad', '/terminos'].includes(b.destino));
  }
  assert.ok(TERMINOS.secciones.some((s) => s.bloques.some((b) => b.tipo === 'remision' && b.destino === '/privacidad')));
});

test('Brevo figura con ejemplos de correos, no como lista cerrada', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  assert.match(texto, /correos de la App, como la confirmación de la cuenta/);
});
