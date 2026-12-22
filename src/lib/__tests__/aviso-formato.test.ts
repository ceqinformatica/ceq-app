import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alternarNegrita, partirLargo, aTextoPlano, COLORES_AVISO, desdeTextoPlano, leerContenido, MAX_BLOQUES, moverBloque, PALETA_AVISO, partirNegritas, portadaDe, validarContenido,
  type ContenidoAviso,
} from '../aviso-formato.ts';

const luz = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('los colores se leen en modo claro y oscuro (contraste ≥ 4,5)', () => {
  // Fondos de pantalla y de tarjeta de cada tema (ver tema.ts)
  const fondosPantalla = { claro: ['#FFFFFF', '#F2F2F7'], oscuro: ['#000000', '#1C1C1E', '#0B1220'] };
  for (const c of COLORES_AVISO) {
    for (const tema of ['claro', 'oscuro'] as const) {
      const { texto, fondo } = PALETA_AVISO[c][tema];
      assert.ok(contraste(texto, fondo) >= 4.5, `${c} ${tema} sobre su recuadro: ${contraste(texto, fondo).toFixed(2)}`);
      for (const f of fondosPantalla[tema]) assert.ok(contraste(texto, f) >= 4.5, `${c} ${tema} sobre ${f}: ${contraste(texto, f).toFixed(2)}`);
    }
  }
});

test('leerContenido descarta lo roto y lo peligroso', () => {
  assert.equal(leerContenido(null), null);
  assert.equal(leerContenido({ bloques: 'x' }), null);
  const c = leerContenido({
    v: 1,
    bloques: [
      { t: 'texto', texto: 'Hola', color: 'fucsia' },
      { t: 'imagen', url: 'http://x.com/a.png' },
      { t: 'imagen', url: 'javascript:alert(1)' },
      { t: 'boton', texto: 'Ir', url: 'https://ceq.example/inscripcion' },
      { t: 'boton', texto: 'Mal', url: 'file:///etc/passwd' },
      { t: 'desconocido' },
      7,
    ],
  })!;
  assert.deepEqual(c.bloques.map((b) => b.t), ['texto', 'boton']);
  assert.equal((c.bloques[0] as { color?: string }).color, undefined);
});

test('texto plano para la notificación y la lista: sin marcas, con listas y botón', () => {
  const c: ContenidoAviso = { v: 1, bloques: [
    { t: 'titulo', texto: 'Asamblea' },
    { t: 'texto', texto: 'Es **este jueves** a las 18 h.' },
    { t: 'imagen', url: 'https://x.test/a.jpg' },
    { t: 'lista', texto: 'Traer CI\nTraer carnet', numerada: true },
    { t: 'boton', texto: 'Inscribirme', url: 'https://x.test/i' },
  ] };
  assert.equal(aTextoPlano(c), 'Asamblea\n\nEs este jueves a las 18 h.\n\n1. Traer CI\n2. Traer carnet\n\nInscribirme: https://x.test/i');
  assert.equal(portadaDe(c), 'https://x.test/a.jpg');
});

test('negritas: pares, sin cerrar y alternar', () => {
  assert.deepEqual(partirNegritas('a **b** c'), [{ texto: 'a ', negrita: false }, { texto: 'b', negrita: true }, { texto: ' c', negrita: false }]);
  assert.deepEqual(partirNegritas('a **b'), [{ texto: 'a **b', negrita: false }]);
  assert.deepEqual(partirNegritas('Hola a todos **'), [{ texto: 'Hola a todos **', negrita: false }]);
  assert.equal(alternarNegrita('corto', 10, 20).texto, 'corto');
  assert.equal(alternarNegrita('hola **mundo** chau', 0, 19).texto, '**hola mundo chau**');
  assert.equal(alternarNegrita('**a** y **b**', 0, 13).texto, '**a y b**');
  assert.equal(alternarNegrita('hola mundo', 5, 10).texto, 'hola **mundo**');
  assert.equal(alternarNegrita('hola **mundo**', 7, 12).texto, 'hola mundo');
  assert.equal(alternarNegrita('hola **mundo**', 5, 14).texto, 'hola mundo');
  assert.equal(alternarNegrita('hola', 2, 2).texto, 'hola');
});

test('validarContenido: pide lo que falta con palabras simples', () => {
  assert.match(validarContenido({ v: 1, bloques: [] })!, /Escribí algo/);
  assert.match(validarContenido({ v: 1, bloques: [{ t: 'titulo', texto: ' ' }] })!, /vacío/);
  assert.match(validarContenido({ v: 1, bloques: [{ t: 'texto', texto: 'x' }, { t: 'boton', texto: 'Ir', url: 'http://x' }] })!, /https/);
  assert.equal(validarContenido({ v: 1, bloques: [{ t: 'imagen', url: 'https://x.test/a.jpg' }] }), null);
  assert.match(validarContenido({ v: 1, bloques: [{ t: 'separador' }] })!, /texto/);
  assert.equal(validarContenido({ v: 1, bloques: [{ t: 'texto', texto: 'Hola' }] }), null);
  const muchos = Array.from({ length: MAX_BLOQUES + 1 }, () => ({ t: 'separador' as const }));
  assert.match(validarContenido({ v: 1, bloques: muchos })!, /hasta/);
});

test('un aviso viejo de solo texto se abre como partes', () => {
  const c = desdeTextoPlano('Uno\n\nDos', 'https://x.test/a.jpg');
  assert.deepEqual(c.bloques.map((b) => b.t), ['imagen', 'texto', 'texto']);
  assert.equal(aTextoPlano(c), 'Uno\n\nDos');
});

test('moverBloque no se sale de la lista', () => {
  assert.deepEqual(moverBloque([1, 2, 3], 0, -1), [1, 2, 3]);
  assert.deepEqual(moverBloque([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moverBloque([1, 2, 3], 2, 1), [1, 2, 3]);
});

test('un aviso viejo largo no se recorta: se parte en varias partes', () => {
  const largo = 'palabra '.repeat(600).trim(); // 4799 letras
  const c = desdeTextoPlano(largo);
  assert.ok(c.bloques.length >= 2);
  assert.equal(c.bloques.map((b) => (b as { texto: string }).texto).join(' '), largo);
  assert.ok(partirLargo('x'.repeat(7000)).every((x) => x.length <= 3000));
});

test('un afiche con título se puede publicar; demasiado texto no', () => {
  assert.equal(validarContenido({ v: 1, bloques: [{ t: 'titulo', texto: 'Afiche' }, { t: 'imagen', url: 'https://x.test/a.jpg' }] }), null);
  const largo: ContenidoAviso = { v: 1, bloques: Array.from({ length: 3 }, () => ({ t: 'texto' as const, texto: 'a'.repeat(2900) })) };
  assert.match(validarContenido(largo)!, /demasiado largo/);
});

test('enlaces con usuario o clave o muy largos no valen', () => {
  assert.equal(leerContenido({ bloques: [{ t: 'boton', texto: 'Ir', url: 'https://banco.com@malo.com/x' }] }), null);
  const larga = `https://x.test/${'a'.repeat(1500)}`;
  assert.equal(leerContenido({ bloques: [{ t: 'imagen', url: larga }] })!.bloques.length, 1);
});

test('un aviso viejo con muchos párrafos o casi 5000 letras se puede volver a guardar', () => {
  const muchos = desdeTextoPlano(Array.from({ length: 60 }, (_, i) => `Párrafo ${i}`).join('\n\n'));
  assert.equal(validarContenido(muchos), null);
  assert.ok(aTextoPlano(muchos).includes('Párrafo 59'));
  const casi = desdeTextoPlano('palabra '.repeat(625).trim());
  assert.equal(validarContenido(casi), null);
});

test('tamanoAchicado conserva la proporción y no agranda', async () => {
  const { tamanoAchicado } = await import('../aviso-formato.ts');
  assert.equal(tamanoAchicado(1000, 800), null);
  assert.deepEqual(tamanoAchicado(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(tamanoAchicado(3000, 4000), { width: 1200, height: 1600 });
  assert.equal(tamanoAchicado(0, 10), null);
});
