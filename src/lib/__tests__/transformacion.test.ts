import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { alArrastrar, conMarca, enLaCaja, estirarLente, lugarDelTitulo, sirveDeOrigen, TURNO_ULTIMO, turnoDeParte } from '../transformacion.ts';

test('la capa, del tamaño de la pantalla, queda justo encima de la fila tocada', () => {
  const fila = { x: 16, y: 500, ancho: 368, alto: 70 };
  const c = enLaCaja(fila, 400, 800);
  // Escala desde el centro y se corre: los bordes tienen que dar los de la fila.
  assert.equal(200 + c.x - (400 * c.escalaX) / 2, fila.x);
  assert.equal(400 + c.y - (800 * c.escalaY) / 2, fila.y);
  assert.equal(400 * c.escalaX, fila.ancho);
  assert.equal(800 * c.escalaY, fila.alto);
  assert.deepEqual(enLaCaja({ x: 0, y: 0, ancho: 400, alto: 800 }, 400, 800), { x: 0, y: 0, escalaX: 1, escalaY: 1 });
});

test('solo se vuelve a una fila que sigue a la vista', () => {
  const caja = (y: number, alto = 70) => ({ x: 16, y, ancho: 368, alto });
  assert.ok(sirveDeOrigen(caja(500), 800));
  assert.ok(sirveDeOrigen(caja(-30), 800));
  assert.ok(!sirveDeOrigen(caja(-70), 800));
  assert.ok(!sirveDeOrigen(caja(800), 800));
  assert.ok(!sirveDeOrigen(caja(0, 0), 800));
});

test('las partes de más abajo llegan después, con un tope', () => {
  assert.equal(turnoDeParte(0), 1);
  assert.equal(turnoDeParte(-5), 1);
  assert.ok(turnoDeParte(200) > turnoDeParte(100));
  assert.equal(turnoDeParte(5000), TURNO_ULTIMO);
});

test('arrastrar entre pestañas: una se recoge, la otra llega, y siempre hay una entera', () => {
  assert.deepEqual(alArrastrar(1, 1, 1), { fuera: 0, vista: 1 });
  assert.deepEqual(alArrastrar(2, 1, 1), { fuera: 1, vista: 0 });
  // Llegó del todo a la vecina, para los dos lados.
  assert.deepEqual(alArrastrar(2, 1, 2), { fuera: 0, vista: 1 });
  assert.deepEqual(alArrastrar(0, 1, 0), { fuera: 0, vista: 1 });
  assert.deepEqual(alArrastrar(1, 1, 0), { fuera: 1, vista: 0 });
  assert.deepEqual(alArrastrar(3, 1, 1.6), { fuera: 1, vista: 0 });
  for (let p = 0; p <= 2; p += 0.05) {
    const vistas = [0, 1, 2].map((i) => alArrastrar(i, 1, p).vista);
    assert.ok(Math.max(...vistas) === 1, `en ${p} se vería el fondo: ${vistas}`);
  }
});

test('la lente se estira a mitad de camino, y una sola vez en un salto largo', () => {
  assert.deepEqual(estirarLente(3, 0, 1), { inputRange: [0, 0.5, 1, 1.5, 2], outputRange: [0, 1, 0, 1, 0] });
  assert.deepEqual(estirarLente(5, 4, 0), { inputRange: [0, 2, 4], outputRange: [0, 1, 0] });
  assert.ok(estirarLente(1, 0, 0).inputRange.length >= 2);
});

test('la transformación copia al acceso: su misma curva, y ninguna pantalla lleva otra animación encima', () => {
  const movimiento = readFileSync('src/components/movimiento.tsx', 'utf8');
  assert.match(movimiento, /CURVA_CRECER = Easing\.bezier\(\.\.\.CURVA_ACCESO\)/);
  for (const f of ['src/app/_layout.tsx', 'src/app/admin/_layout.tsx']) {
    const t = readFileSync(f, 'utf8');
    assert.match(t, /llegaCreciendo\(route\.params\) \? 'none' : 'fade'/, f);
    assert.match(t, /screenLayout=\{\(\{ route, children \}\) => <PantallaQueLlega params=\{route\.params\}>/, f);
  }
  // Con "Reducir movimiento" se abre y se vuelve sin la capa.
  const capa = readFileSync('src/components/Transformacion.tsx', 'utf8');
  assert.match(capa, /if \(!capa \|\| movimientoReducido\(\)\) \{ ir\(ruta\); return; \}/);
  assert.match(capa, /if \(!de \|\| !capa \|\| movimientoReducido\(\)/);
});

test('ninguna pantalla se queda afuera: todas se abren y se vuelven con la transformación', () => {
  const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? archivos(`${carpeta}/${e.name}`) : e.name.endsWith('.tsx') ? [`${carpeta}/${e.name}`] : []));
  // El acceso tiene su propia entrada, y la capa es la que llama al sistema.
  const propias = ['src/components/Transformacion.tsx', 'src/app/auth/pin.tsx', 'src/app/login.tsx'];
  for (const f of [...archivos('src/app'), ...archivos('src/components')]) {
    if (propias.includes(f)) continue;
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /router\.(push|back)\(/, `${f}: usar abrirPantalla o volverA`);
  }
});

test('adónde sube el nombre de lo tocado, y la marca en la dirección', () => {
  assert.equal(lugarDelTitulo('/materia/12?vista=apuntes'), 'grande');
  assert.equal(lugarDelTitulo('/perfil'), 'marca');
  assert.equal(lugarDelTitulo('/admin'), 'marca');
  assert.equal(lugarDelTitulo('/admin/carrera?id=3'), 'barra');
  assert.equal(conMarca('/avisos'), '/avisos?desde=toque');
  assert.equal(conMarca('/firma/2?x=1'), '/firma/2?x=1&desde=toque');
});

test('la capa no se va hasta que el sistema mostró la pantalla nueva: no se vuelve a ver la de antes', () => {
  const t = readFileSync('src/components/Transformacion.tsx', 'utf8');
  assert.match(t, /addListener\('transitionEnd'/);
  assert.match(t, /e\.crecio && e\.llego && e\.mostrada/);
});
