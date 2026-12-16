/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORREO_CONTACTO, PRIVACIDAD, TERMINOS, textosDe } from '../legal.ts';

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
    for (const s of d.secciones) assert.ok((s.parrafos?.length ?? 0) + (s.puntos?.length ?? 0) > 0, `${d.titulo}: ${s.titulo} vacía`);
  }
});

test('los dos terminan con el contacto de la Secretaría de Informática', () => {
  for (const d of DOCUMENTOS) {
    const ultima = d.secciones[d.secciones.length - 1];
    assert.equal(ultima.titulo, 'Contacto');
    assert.ok(ultima.parrafos?.some((p) => p.includes(CORREO_CONTACTO)));
  }
});

test('la política cuenta qué se borra y qué se conserva al eliminar la cuenta', () => {
  const borrar = PRIVACIDAD.secciones.find((s) => s.titulo === 'Borrar tus datos');
  const texto = (borrar?.parrafos ?? []).join(' ');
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
  for (const frase of ['cambiarte el rol', 'si tenés cuenta en la app', 'recuperar el PIN', 'fecha de pago', 'registro de las verificaciones', '2 días']) {
    assert.ok(texto.includes(frase), frase);
  }
  assert.ok(!/Se borra al cerrar sesión\./.test(texto), 'el identificador queda hasta 2 días en el registro de envíos');
});

test('los términos dicen que se aceptan al crear la cuenta y qué ley se aplica', () => {
  const texto = textosDe(TERMINOS).join(' ');
  assert.match(texto, /Al crear tu cuenta, aceptás/);
  assert.match(texto, /República del Paraguay/);
});
