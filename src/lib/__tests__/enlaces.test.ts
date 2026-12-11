/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partirEnlaces } from '../enlaces.ts';
import { haceCuanto } from '../hace-cuanto.ts';

test('sin enlaces queda un solo tramo de texto', () => {
  assert.deepEqual(partirEnlaces('Hola a todos'), [{ tipo: 'texto', valor: 'Hola a todos' }]);
});

test('separa el enlace y deja afuera el punto final', () => {
  assert.deepEqual(partirEnlaces('Inscribite en https://forms.gle/abc123. ¡Gracias!'), [
    { tipo: 'texto', valor: 'Inscribite en ' },
    { tipo: 'enlace', valor: 'https://forms.gle/abc123' },
    { tipo: 'texto', valor: '. ¡Gracias!' },
  ]);
});

test('varios enlaces, entre paréntesis y con paréntesis propios', () => {
  const t = partirEnlaces('Ver (https://qui.una.py/v2) y https://es.wikipedia.org/wiki/Química_(ciencia)');
  assert.deepEqual(t.filter((x) => x.tipo === 'enlace').map((x) => x.valor), ['https://qui.una.py/v2', 'https://es.wikipedia.org/wiki/Química_(ciencia)']);
  assert.equal(t.map((x) => x.valor).join(''), 'Ver (https://qui.una.py/v2) y https://es.wikipedia.org/wiki/Química_(ciencia)');
});

test('http sin s no se vuelve enlace', () => {
  assert.deepEqual(partirEnlaces('http://inseguro.com'), [{ tipo: 'texto', valor: 'http://inseguro.com' }]);
});

test('hace cuánto, por día de Paraguay', () => {
  const ahora = new Date('2026-12-11T11:00:00Z'); // 08:00 en Asunción
  assert.equal(haceCuanto('2026-12-11T10:30:00Z', ahora), 'Hoy');
  assert.equal(haceCuanto('2026-12-11T02:00:00Z', ahora), 'Ayer'); // 10/12 a las 23:00 en Asunción
  assert.equal(haceCuanto('2026-12-08T12:00:00Z', ahora), 'Hace 3 días');
  assert.equal(haceCuanto('2026-11-20T12:00:00Z', ahora), '20/11/2026');
});

test('enlaces con usuario o barra invertida no engañan', () => {
  assert.deepEqual(partirEnlaces('https://qui.una.py@evil.com/x').filter((x) => x.tipo === 'enlace'), []);
  assert.deepEqual(partirEnlaces('https://evil.com\\@qui.una.py').filter((x) => x.tipo === 'enlace').map((x) => x.valor), ['https://evil.com']);
  assert.equal(partirEnlaces('Mirá https://a.com…')[1].valor, 'https://a.com');
});

test('fecha inválida no rompe', () => {
  assert.equal(haceCuanto('no es fecha'), '');
});
