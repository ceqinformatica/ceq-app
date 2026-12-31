import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { abreDosVeces, alArrastrar, animacionDePantalla, apareceEntera, DURACION_ENTERA, estirarLente, TURNO_ULTIMO, turnoDeParte, vuelveDosVeces } from '../transformacion.ts';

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

test('ninguna pantalla se queda afuera: todas se abren con abrirPantalla y se vuelven con volverA', () => {
  const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? archivos(`${carpeta}/${e.name}`) : e.name.endsWith('.tsx') ? [`${carpeta}/${e.name}`] : []));
  // El acceso tiene su propia entrada, y Transformacion es la que llama al sistema.
  const propias = ['src/components/Transformacion.tsx', 'src/app/auth/pin.tsx', 'src/app/login.tsx'];
  for (const f of [...archivos('src/app'), ...archivos('src/components')]) {
    if (propias.includes(f)) continue;
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /router\.(push|back)\(/, `${f}: usar abrirPantalla o volverA`);
  }
});

test('lo escondido va además transparente: Android lo dibujaría mientras la pantalla se va', () => {
  const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? archivos(`${carpeta}/${e.name}`) : e.name.endsWith('.tsx') ? [`${carpeta}/${e.name}`] : []));
  for (const f of [...archivos('src/app'), ...archivos('src/components')]) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /display: ?'none'(?!, opacity: 0)/, `${f}: usar ESCONDIDO de components/cambio`);
  }
});

test('todas las pantallas aparecen enteras, con la misma animación del sistema', () => {
  const archivos = (carpeta: string, antes = ''): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? archivos(`${carpeta}/${e.name}`, `${antes}${e.name}/`) : [`${antes}${e.name.replace('.tsx', '')}`]));
  const pantallas = archivos('src/app').filter((n) => !n.endsWith('_layout') && !n.startsWith('(tabs)/'));
  assert.ok(pantallas.length > 60 && pantallas.includes('tutorias') && pantallas.includes('aviso/[id]') && pantallas.includes('admin/tutorias'));
  // Las que no se abren tocando algo. Todo lo demás, el panel incluido, entra igual que una materia.
  const sinEntrada = pantallas.filter((n) => animacionDePantalla(n, false) !== 'fade_from_bottom');
  assert.deepEqual(sinEntrada.sort(), ['auth/callback', 'auth/pin', 'login', 'onboarding', 'vetada']);
  assert.ok(!apareceEntera('(tabs)'));
  assert.ok(pantallas.every((n) => animacionDePantalla(n, true) === 'fade'), 'con Reducir movimiento solo se funden');
  assert.match(readFileSync('src/app/_layout.tsx', 'utf8'), /screenOptions=\{\(\{ route \}\) => \(\{[^\n]*animation: animacionDePantalla\(route\.name, movimientoReducido\(\)\)/);
  assert.match(readFileSync('src/app/admin/_layout.tsx', 'utf8'), /animation: animacionDePantalla\(`admin\/\$\{route\.name\}`, movimientoReducido\(\)\)/);
});

test('la animación del sistema dura lo mismo adelante y atrás', () => {
  // Los recursos que pisa el plugin son los que usa la librería, y la pantalla de atrás espera lo mismo que tarda la de adelante.
  const plugin = readFileSync('plugins/entrar-pantalla.js', 'utf8');
  for (const r of ['rns_fade_from_bottom', 'rns_no_animation_350', 'rns_fade_to_bottom', 'rns_no_animation_250']) assert.ok(plugin.includes(`'${r}.xml'`), r);
  assert.match(plugin, /350\.xml': quieto\(ENTRAR\)/);
  assert.match(plugin, /250\.xml': quieto\(VOLVER\)/);
  assert.ok(readFileSync('app.json', 'utf8').includes('./plugins/entrar-pantalla'));
  assert.equal(Number(/ENTRAR = (\d+)/.exec(plugin)?.[1]), DURACION_ENTERA);
});

test('un doble toque abre la pantalla una sola vez, y en la flecha vuelve una sola; otra se abre enseguida', () => {
  const quimica = { ruta: '"/materia/1"', cuando: 1000 };
  assert.ok(!abreDosVeces(null, quimica));
  assert.ok(abreDosVeces(quimica, { ...quimica, cuando: 1200 }));
  assert.ok(!abreDosVeces(quimica, { ...quimica, cuando: 1600 }));
  assert.ok(!abreDosVeces(quimica, { ruta: '"/materia/2"', cuando: 1200 }));
  assert.ok(!vuelveDosVeces(null, 1000) && vuelveDosVeces(1000, 1200) && !vuelveDosVeces(1000, 1400));
  // Con la hora del celular, corregirla para atrás dejaba sin abrir las materias.
  assert.doesNotMatch(readFileSync('src/components/Transformacion.tsx', 'utf8'), /Date\.now/);
});
