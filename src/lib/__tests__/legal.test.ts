/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORREO_CONTACTO, PRIVACIDAD, TERMINOS, textosDe, textosDeSeccion } from '../legal.ts';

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
  const borrar = PRIVACIDAD.secciones.find((s) => s.titulo === 'Borrar tus datos');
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
  for (const frase of ['cambiarte el rol', 'Si tenés cuenta en la app', 'recuperar el PIN', 'fecha de pago', 'registro de las verificaciones', '2 días']) {
    assert.ok(texto.includes(frase), frase);
  }
  assert.ok(!/Se borra al cerrar sesión\./.test(texto), 'el identificador queda hasta 2 días en el registro de envíos');
});

test('los términos dicen que se aceptan al crear la cuenta y qué ley se aplica', () => {
  const texto = textosDe(TERMINOS).join(' ');
  assert.match(texto, /Al crear tu cuenta, aceptás/);
  assert.match(texto, /República del Paraguay/);
});

test('las secciones se arman con bloques, no todo en párrafos', () => {
  for (const d of DOCUMENTOS) {
    const tipos = new Set(d.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
    assert.ok(tipos.has('lista'), `${d.titulo}: sin listas`);
    const parrafos = d.secciones.flatMap((s) => s.bloques).filter((b) => b.tipo === 'parrafo').length;
    const total = d.secciones.flatMap((s) => s.bloques).length;
    assert.ok(parrafos * 2 < total, `${d.titulo}: demasiados párrafos sueltos`);
  }
  const tiposPrivacidad = new Set(PRIVACIDAD.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
  for (const t of ['datos', 'servicios', 'pasos', 'nota'] as const) assert.ok(tiposPrivacidad.has(t), t);
});

test('las citas nombran su fuente y las que llevan a otro documento apuntan a una pantalla de la app', () => {
  for (const d of DOCUMENTOS) for (const s of d.secciones) for (const b of s.bloques) {
    if (b.tipo !== 'cita') continue;
    assert.ok(b.fuente.length > 3, `${s.titulo}: cita sin fuente`);
    if (b.destino) assert.ok(['/privacidad', '/terminos'].includes(b.destino));
  }
});

test('Brevo figura con ejemplos de correos, no como lista cerrada', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  assert.match(texto, /Correos de la app, como confirmar la cuenta/);
});
