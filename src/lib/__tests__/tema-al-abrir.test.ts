import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crearBarra, type IconosBarra } from '../barra-estado.ts';
import { alAbrir, esquemaDe, preferenciaGuardada, vaSiempreEnClaro, type PreferenciaTema } from '../tema-al-abrir.ts';

const leer = (f: string) => readFileSync(f, 'utf8');

test('recién instalada va en claro, aunque el celular esté en oscuro', () => {
  for (const nada of [null, undefined, '', 'otra cosa']) assert.equal(preferenciaGuardada(nada, false), 'claro');
  assert.equal(esquemaDe(preferenciaGuardada(null, false), true, false), 'claro');
  // Lo elegido se respeta, y la web sigue a la computadora como antes.
  for (const p of ['claro', 'oscuro', 'sistema'] as const) assert.equal(preferenciaGuardada(p, false), p);
  assert.equal(preferenciaGuardada(null, true), 'sistema');
});

/** Lo que se ve al abrir, en orden: la primera imagen (de Android), la carga, y lo que sigue. */
function abrir({ preferencia, celularOscuro, haySesion, anotado = alAbrir(haySesion, preferencia) }: { preferencia: PreferenciaTema; celularOscuro: boolean; haySesion: boolean; anotado?: PreferenciaTema }) {
  const con = (cargando: boolean) => esquemaDe(preferencia, celularOscuro, vaSiempreEnClaro({ cargando, haySesion: !cargando && haySesion, anotado }));
  const primera = anotado === 'sistema' ? (celularOscuro ? 'oscuro' : 'claro') : anotado;
  return [primera, con(true), con(false)];
}

test('al abrir no hay salto: la primera imagen, la carga y lo que sigue van iguales', () => {
  for (const preferencia of ['claro', 'oscuro', 'sistema'] as const) {
    for (const celularOscuro of [false, true]) {
      const elegido = preferencia === 'sistema' ? (celularOscuro ? 'oscuro' : 'claro') : preferencia;
      const caso = `${preferencia}, celular ${celularOscuro ? 'oscuro' : 'claro'}`;
      assert.deepEqual(abrir({ preferencia, celularOscuro, haySesion: true }), [elegido, elegido, elegido], caso);
      // Sin sesión se va al acceso, que es claro: la carga también, para que no salte al llegar.
      assert.deepEqual(abrir({ preferencia, celularOscuro, haySesion: false }), ['claro', 'claro', 'claro'], `sin sesión, ${caso}`);
    }
  }
});

test('solo el acceso va siempre en claro: el bloqueo y la carga no lo fuerzan', () => {
  const pila = leer('src/app/_layout.tsx');
  assert.match(pila, /const haySesion = Boolean\(sesion\);\s*useLayoutEffect\(\(\) => \{\s*fijarSesion\(\{ cargando, haySesion \}\);/);
  assert.doesNotMatch(pila, /<StatusBar/);
  assert.match(leer('src/components/Bloqueo.tsx'), /export function Bloqueo\(\) \{\s*useTema\(\);/);
  // Ningún color fijo en lo que se ve al abrir: salen de src/tema.ts, que tiene los dos modos.
  for (const f of ['Arranque', 'EntradaPortal', 'SalidaBloqueo', 'Bloqueo']) {
    assert.doesNotMatch(leer(`src/components/${f}.tsx`), /'#[0-9A-Fa-f]{3,8}'/, f);
  }
});

test('la primera imagen de Android lleva los mismos colores que la pantalla de carga', () => {
  const tema = leer('src/tema.ts');
  const franjas = [...tema.matchAll(/^ {2}franja: '(#[0-9A-F]{6})'/gm)].map((m) => m[1]);
  assert.equal(franjas.length, 2);
  assert.match(tema, /claro: \{ fondo: claro\.franja,/);
  assert.match(tema, /oscuro: \{ fondo: tintaOscura\.franja,[^\n]*logo: '#FFFFFF'/);
  const { expo } = JSON.parse(leer('app.json'));
  const carga = expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen');
  assert.equal(carga[1].backgroundColor, franjas[0]);
  // Sin versión oscura propia: la claridad no la decide el celular. Ese tema lo elige modules/tema-al-abrir.
  assert.equal(carga[1].dark, undefined);
  const plugin = leer('plugins/tema-al-abrir.js');
  assert.ok(plugin.includes(`FONDO_OSCURO = '${franjas[1]}'`) && plugin.includes("LOGO_OSCURO = '#FFFFFF'"));
  // Los plugins se aplican del último al primero: este completa lo que escribe expo-splash-screen.
  assert.ok(expo.plugins.indexOf('./plugins/tema-al-abrir') >= 0 && expo.plugins.indexOf('./plugins/tema-al-abrir') < expo.plugins.indexOf(carga));
});

test('el módulo busca los temas y las imágenes con los nombres que escribe el plugin', () => {
  const plugin = leer('plugins/tema-al-abrir.js');
  const kotlin = leer('modules/tema-al-abrir/android/src/main/java/expo/modules/temaalabrir/PrimeraImagen.kt');
  for (const t of ['Theme.App.SplashScreen.Oscuro', 'Theme.App.SplashScreen.Sistema']) {
    assert.ok(plugin.includes(`<style name="${t}" parent="Theme.App.SplashScreen">`) && kotlin.includes(`"${t}"`), t);
  }
  for (const d of ['carga_clara', 'carga_oscura', 'carga_sistema']) assert.ok(plugin.includes(`'drawable/${d}.xml'`) && kotlin.includes(`"${d}"`), d);
  assert.match(leer('src/lib/primera-imagen.ts'), /requireOptionalNativeModule<\{[^}]*\}>\('TemaAlAbrir'\)/);
  const modulo = leer('modules/tema-al-abrir/android/src/main/java/expo/modules/temaalabrir/TemaAlAbrirModule.kt');
  for (const n of ['Name("TemaAlAbrir")', 'AsyncFunction("anotar")', 'AsyncFunction("sacarPrimeraImagen")', 'AsyncFunction("botonesDelCelular")']) assert.ok(modulo.includes(n), n);
});

test('en Android 11 o menos la imagen se saca cuando la app ya dibujó, junto con la de expo-splash-screen', () => {
  assert.match(leer('src/app/_layout.tsx'), /SplashScreen\.hideAsync\(\)\.catch\(\(\) => \{\}\);\s*sacarPrimeraImagen\(\);/);
});

test('el logo de Android 12 en adelante no va centrado: saldría más grande que el claro', () => {
  const plugin = leer('plugins/tema-al-abrir.js');
  assert.match(plugin, /const logo = \(tinte\) => xml\(`<bitmap \$\{A\} android:src="@drawable\/splashscreen_logo"\$\{tinte\} \/>`\);/);
});

test('los recuadros de Privacidad y Términos van sin borde de costado', () => {
  assert.doesNotMatch(leer('src/components/DocumentoLegal.tsx'), /borderLeft/);
});

test('en el celular no se dibuja nada antes de tener la letra: el título quedaría angosto y con la Q cortada', () => {
  const pila = leer('src/app/_layout.tsx');
  assert.match(pila, /const seDibuja = Platform\.OS === 'web' \? tema\.lista : listo;/);
  assert.match(pila, /if \(!seDibuja\) return null;/);
  assert.match(pila, /if \(!seDibuja\) return;\s*const cuadro = requestAnimationFrame/);
});

test('la entrada es clara solo si lo último que se vio fue el acceso: tras el bloqueo o la carrera va como la app', () => {
  const pila = leer('src/app/_layout.tsx');
  assert.match(pila, /<EntradaPortal siempreClara=\{trasElAcceso\}/);
  // Sin sesión se ve el acceso; con sesión y bloqueado (o con el error de conexión), no.
  assert.match(pila, /if \(!sesion \|\| bloqueado \|\| [^\n]*\{\s*setInicioVisible\(false\);\s*desdeAcceso\.current = !sesion;\s*setTrasElAcceso\(!sesion\);/);
  assert.match(pila, /if \(eligio\.current [^\n]*\{\s*setInicioVisible\(false\);\s*setTrasElAcceso\(false\);/);
  // Nadie más la pone en clara, y al terminar se olvida.
  assert.equal([...pila.matchAll(/setTrasElAcceso\(/g)].length, 3);
  assert.match(pila, /const terminar = useCallback\(\(\) => \{\s*setRevelando\(false\);\s*setTrasElAcceso\(false\);/);
});

test('la hora y la batería: mientras algo las fija, lo que pida la pantalla espera', () => {
  const puestos: IconosBarra[] = [];
  const barra = crearBarra((e) => puestos.push(e));
  barra.pedir('dark');
  barra.fijar('dark');
  barra.pedir('light'); // la app en oscuro se montó debajo de la entrada celeste
  assert.equal(puestos.at(-1), 'dark');
  barra.fijar(null);
  assert.equal(puestos.at(-1), 'light');
  const antes = puestos.length;
  barra.fijar(null);
  assert.equal(puestos.length, antes, 'soltarla dos veces no hace nada');
});
