/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { avisoDeLaDireccion, avisoDeOtraPestana, clavesParaBorrar, codigoParaPegar, esIphone, leerCodigoPegado, mismaClave, navegadorDeOtraApp, pasoParaLaWeb, pedidoEnOtroNavegador, pestanaReabierta, situacionAvisos, textoAvisos, textoSinAvisos, vaEnLaPestana } from '../navegador.ts';
import { PASOS_RECORRIDO } from '../recorrido.ts';
import { textoDelRecordatorio } from '../elegir-finales.ts';
import { textoGuardado } from '../recordatorio-calendario.ts';
import { CURVA_ENTERA } from '../transformacion.ts';
import { encabezados, manifiesto, pagina, politica, sacarNodeModules, trabajador } from '../../../scripts/web-estudiantes.mjs';

const SRC = join(import.meta.dirname, '..', '..');
const leer = (ruta: string) => readFileSync(join(SRC, ruta), 'utf8');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';

test('reconoce un iPhone, un iPad que dice ser una Mac, y los navegadores de otras apps', () => {
  assert.ok(esIphone(IPHONE, 5));
  assert.ok(esIphone(MAC, 5));
  assert.ok(!esIphone(MAC, 0));
  assert.ok(!esIphone('Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36', 5));
  assert.equal(navegadorDeOtraApp(IPHONE), null);
  assert.equal(navegadorDeOtraApp(`${IPHONE} Instagram 390.0`), 'Instagram');
  assert.equal(navegadorDeOtraApp(`${IPHONE} [FBAN/FBIOS;FBAV/500]`), 'Facebook');
});

test('al cerrar la sesión no queda nada de la persona, ni el PIN de su cuenta; el de otra sí', () => {
  const claves = ['sb-abc-auth-token', 'sb-abc-auth-token-code-verifier', 'ceq.cache.v1.a.inicio', 'ceq.curie.a.1', 'ceq.uid', 'ceq.tema', 'ceq_pin.a', 'ceq_pin_intentos.a', 'ceq.conPin.ceq_pin.a', 'ceq_pin.b', 'otra-pagina'];
  assert.deepEqual(
    claves.filter((k) => !clavesParaBorrar(claves, { pinDe: 'a', conservarPin: false }).includes(k)),
    ['ceq.tema', 'ceq_pin.b', 'otra-pagina'],
  );
  // Desde la pantalla de bloqueo: si se borrara el PIN, alcanzaba con salir y volver a entrar para sacárselo.
  assert.deepEqual(
    claves.filter((k) => !clavesParaBorrar(claves, { pinDe: 'a', conservarPin: true }).includes(k)),
    ['ceq.tema', 'ceq_pin.a', 'ceq_pin_intentos.a', 'ceq.conPin.ceq_pin.a', 'ceq_pin.b', 'otra-pagina'],
  );
});

test('en una computadora la sesión y los datos van en la pestaña; el pedido del enlace no', () => {
  assert.ok(vaEnLaPestana('sb-abc-auth-token', true));
  assert.ok(vaEnLaPestana('ceq.cache.v1.a.inicio', true));
  assert.ok(!vaEnLaPestana('sb-abc-auth-token-code-verifier', true));
  assert.ok(!vaEnLaPestana('sb-abc-auth-token', false));
});

test('recargar no cierra la sesión temporal; reabrir una pestaña cerrada sí', () => {
  const salida = 1_800_000_000_000;
  assert.ok(!pestanaReabierta(String(salida), salida + 40));
  // Con una red lenta la página vieja se va después de haber empezado a cargar la nueva.
  assert.ok(!pestanaReabierta(String(salida), salida - 9000));
  assert.ok(pestanaReabierta(String(salida), salida + 8000));
  assert.ok(pestanaReabierta(String(salida), salida + 3 * 3600_000));
  // Se cerró de golpe, o le atrasaron la hora a la computadora.
  assert.ok(pestanaReabierta(null, salida));
  assert.ok(pestanaReabierta('x', salida));
  assert.ok(pestanaReabierta(String(salida), salida - 3600_000));
});

test('lo que pasa en otra pestaña no mete ni saca una cuenta de esta', () => {
  assert.ok(avisoDeOtraPestana('SIGNED_IN', 'b', 'a'));
  assert.ok(avisoDeOtraPestana('SIGNED_IN', 'b', null));
  assert.ok(!avisoDeOtraPestana('SIGNED_IN', 'a', 'a'));
  assert.ok(avisoDeOtraPestana('SIGNED_OUT', null, 'a'));
  assert.ok(!avisoDeOtraPestana('SIGNED_OUT', null, null));
});

test('el código de un correo abierto en otro navegador: se copia, se pega y vuelve igual', () => {
  const code = '0a1b2c3d-1111-2222-3333-444455556666';
  assert.deepEqual(leerCodigoPegado(codigoParaPegar(code, 'flujo-123')), { code, flujo: 'flujo-123' });
  assert.deepEqual(leerCodigoPegado(`  ${code}\n`), { code, flujo: null });
  assert.deepEqual(leerCodigoPegado(`https://ejemplo.dev/auth/callback?code=${code}&sb_flow_id=flujo-123`), { code, flujo: 'flujo-123' });
  for (const malo of ['', 'hola', 'no sé qué poner acá', `${code}.x`, '<script>']) assert.equal(leerCodigoPegado(malo), null, malo);
  assert.ok(pedidoEnOtroNavegador('PKCE code verifier not found in storage.'));
  assert.ok(!pedidoEnOtroNavegador('Email link is invalid or has expired'));
});

test('la web no promete la huella ni un aviso que no va a llegar', () => {
  // Llegan solo si se activan: el recorrido dice que se activan, no que ya llegan.
  for (const p of PASOS_RECORRIDO.map(pasoParaLaWeb)) assert.doesNotMatch(p.texto.replace('activar las notificaciones', ''), /avisamos|huella|notificaci/i, p.id);
  // Y tampoco dicen que no llega: puede llegar a otro celular o por la app.
  for (const situacion of ['computadora', 'falta_inicio', 'sin_activar', 'bloqueados', 'no_puede'] as const) for (const iphone of [true, false]) {
    const aca = textoSinAvisos(situacion, iphone);
    for (const t of [textoDelRecordatorio(aca, false), textoGuardado('2027-03-01T10:00:00Z', true, Date.parse('2027-02-01'), aca)]) {
      assert.ok(t.endsWith(aca));
      assert.doesNotMatch(t, /te avisamos|sin aviso|no te va a llegar|no llega/i);
    }
    // Con los recordatorios apagados en Perfil no llega a ningún lado.
    assert.match(textoDelRecordatorio(aca, true), /recordatorios apagados/);
    assert.match(textoGuardado('2027-03-01T10:00:00Z', false, Date.parse('2027-02-01'), aca), /recordatorios apagados/);
  }
  assert.doesNotMatch(textoSinAvisos('computadora', false), /este celular|Perfil/);
  assert.match(textoSinAvisos('sin_activar', false), /Si tenés la app/);
  assert.doesNotMatch(textoSinAvisos('sin_activar', true), /la app/);
});

test('las notificaciones: cuándo sirve el botón y qué se dice cuando no', () => {
  const android = { computadora: false, iphone: false, enInicio: false, dentroDe: null, puede: true, permiso: 'default' };
  const iphone = { ...android, iphone: true, enInicio: true };
  assert.equal(situacionAvisos(android), 'sin_activar');
  assert.equal(situacionAvisos({ ...android, permiso: 'granted' }), 'activos');
  assert.equal(situacionAvisos({ ...android, permiso: 'denied' }), 'bloqueados');
  assert.equal(situacionAvisos(iphone), 'sin_activar');
  assert.equal(situacionAvisos({ ...iphone, puede: false }), 'no_puede');
  // En Safari común ni siquiera existen: hay que decir lo del ícono, no que el iPhone no puede.
  assert.equal(situacionAvisos({ ...iphone, enInicio: false, puede: false }), 'falta_inicio');
  assert.equal(situacionAvisos({ ...iphone, enInicio: false, dentroDe: 'Instagram', puede: false }), 'otra_app');
  // Aunque el navegador de la computadora ya tuviera el permiso.
  assert.equal(situacionAvisos({ ...android, computadora: true, permiso: 'granted' }), 'computadora');
  for (const s of ['sin_activar', 'bloqueados', 'falta_inicio', 'otra_app', 'computadora', 'no_puede'] as const) {
    for (const esUno of [true, false]) assert.ok(textoAvisos(s, esUno).length > 20, s);
  }
  assert.equal(textoAvisos('activos', true), '');
});

test('la clave con la que se anotó el navegador se compara con la de ahora', () => {
  const bytes = Uint8Array.from({ length: 65 }, (_, i) => (i * 37 + 250) % 256);
  const texto = Buffer.from(bytes).toString('base64url');
  assert.ok(mismaClave(bytes.buffer, texto));
  assert.ok(!mismaClave(bytes.buffer, `B${texto.slice(1)}`));
  // Si el navegador no lo dice, no se lo da de baja en cada arranque.
  assert.ok(mismaClave(null, texto));
});

test('la notificación que abrió la app sale de la dirección, y el resto queda', () => {
  assert.deepEqual(avisoDeLaDireccion('?notificacion=%2Fagenda%3Ffecha%3D1&carrera=abc&x=1'), { tocada: { ruta: '/agenda?fecha=1', carrera: 'abc' }, resto: '?x=1' });
  assert.deepEqual(avisoDeLaDireccion('?notificacion=/avisos'), { tocada: { ruta: '/avisos', carrera: null }, resto: '' });
  // Lo que no es de una notificación no se toca: el código de un correo tiene que llegar igual.
  assert.deepEqual(avisoDeLaDireccion('?code=abc&carrera=1'), { tocada: null, resto: '?code=abc&carrera=1' });
});

test('el encargado nuevo entra solo si la página se lo pide', async () => {
  const oyentes: Record<string, (e: unknown) => void> = {};
  let entro = 0;
  const self = { location: { origin: 'https://app.dev' }, skipWaiting: async () => { entro++; }, addEventListener: (n: string, f: (e: unknown) => void) => { oyentes[n] = f; } };
  new Function('self', trabajador({ base: '', version: 'v2', archivos: [], primero: [] }))(self);
  const waitUntil = () => {};
  oyentes.message({ data: { tipo: 'otra cosa' }, waitUntil });
  assert.equal(entro, 0);
  oyentes.message({ data: 'ceq.entrar', waitUntil });
  assert.equal(entro, 1);
});

test('el encargado: muestra lo que llega y, al tocarlo, abre la pantalla una sola vez', async () => {
  const oyentes: Record<string, (e: unknown) => void> = {};
  const mostradas: { titulo: string; o: { body: string; tag?: string; data: unknown } }[] = [];
  const hechas: unknown[] = [];
  let abiertas: { url: string; postMessage: (m: unknown) => void; focus: () => Promise<void> }[] = [];
  const self = {
    location: { origin: 'https://app.dev' },
    registration: { scope: 'https://app.dev/', showNotification: async (titulo: string, o: never) => { mostradas.push({ titulo, o }); } },
    clients: { claim: async () => {}, matchAll: async () => abiertas, openWindow: async (u: string) => { hechas.push(u); } },
    addEventListener: (n: string, f: (e: unknown) => void) => { oyentes[n] = f; },
  };
  new Function('self', trabajador({ base: '', version: 'v1', archivos: [], primero: [] }))(self);
  const mandar = async (que: string, e: object) => { let fin: Promise<unknown> | undefined; oyentes[que]({ ...e, waitUntil: (p: Promise<unknown>) => { fin = p; } }); await fin; };

  await mandar('push', { data: { json: () => ({ id: 'n1', titulo: 'Final de Física', cuerpo: 'Mañana, 07:00', ruta: '/agenda', carrera: 'c1' }) } });
  assert.equal(mostradas[0].titulo, 'Final de Física');
  assert.equal(mostradas[0].o.tag, 'n1');
  // Safari saca el permiso si llega algo y no se muestra nada: también lo que venga roto se muestra.
  await mandar('push', { data: { json: () => { throw new SyntaxError('roto'); } } });
  await mandar('push', { data: null });
  assert.equal(mostradas.length, 3);
  assert.equal(mostradas[2].titulo, 'Portal FCQ');

  const notification = { close: () => hechas.push('cerrada'), data: { ruta: '/agenda', carrera: 'c1' } };
  await mandar('notificationclick', { notification });
  assert.deepEqual(hechas.splice(0), ['cerrada', '/?notificacion=%2Fagenda&carrera=c1']);
  abiertas = [{ url: 'https://app.dev/materia/1', postMessage: (m) => hechas.push(m), focus: async () => { hechas.push('adelante'); } }];
  await mandar('notificationclick', { notification });
  assert.deepEqual(hechas, ['cerrada', { tipo: 'ceq.notificacion', ruta: '/agenda', carrera: 'c1' }, 'adelante']);
});

const HTML = '<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" /><title>Portal FCQ</title><style id="expo-reset">#root{display:flex}</style></head>\n<body><div id="root"></div><script src="/_expo/static/js/web/entry-1.js" defer></script></body>\n</html>';
const SUPABASE = 'https://abc.supabase.co';

test('la página: un solo título, en castellano y lista para la pantalla de inicio', () => {
  const p = pagina(HTML, { base: '/x', supabase: SUPABASE });
  assert.match(p, /<html lang="es">/);
  assert.equal(p.match(/<title>/g)?.length, 1);
  assert.equal(p.match(/name="viewport"/g)?.length, 1);
  assert.match(p, /viewport-fit=cover/);
  assert.match(p, /rel="manifest" href="\/x\/manifest\.webmanifest"/);
  assert.match(p, /rel="apple-touch-icon" sizes="180x180" href="\/x\/icono-180\.png"/);
  // Achicar la página con dos dedos tiene que seguir andando.
  assert.doesNotMatch(p, /user-scalable|maximum-scale/);
  assert.throws(() => pagina(HTML.replace('<body>', '<body><script>1</script>'), { base: '', supabase: SUPABASE }), /script/);
});

test('la política de la página: sin scripts de afuera ni escritos adentro, y solo el Supabase de la app', () => {
  const p = politica(`${SUPABASE}/`);
  assert.match(p, /script-src 'self'(;|$)/);
  assert.match(p, /connect-src 'self' blob: data: https:\/\/abc\.supabase\.co wss:\/\/abc\.supabase\.co(;|$)/);
  assert.doesNotMatch(p, /unsafe-eval|\*|https:(;| |$)/);
  assert.match(encabezados(), /frame-ancestors 'none'/);
});

test('el manifiesto abre la app y no la dirección que se esté viendo', () => {
  const m = manifiesto('');
  assert.equal(m.start_url, '/');
  assert.equal(m.display, 'standalone');
  assert.deepEqual(m.icons.map((i: { src: string }) => i.src), ['/icono-192.png', '/icono-512.png']);
});

test('sin internet: guarda solo los archivos de la app, nunca una respuesta de la base ni una dirección con un código', async () => {
  const guardado = new Map<string, string>();
  const pedidos: string[] = [];
  const oyentes: Record<string, (e: unknown) => void> = {};
  let hayRed = true;
  const ruta = (x: string | { url: string }) => new URL(typeof x === 'string' ? x : x.url, 'https://app.dev').pathname;
  const red = async (x: string | { url: string }) => {
    pedidos.push(typeof x === 'string' ? x : x.url);
    if (!hayRed) throw new TypeError('sin red');
    const cuerpo = `red ${ruta(x)}`;
    const tipo = ruta(x) === '/' || ruta(x) === '/js/viejo.js' ? 'text/html; charset=utf-8' : 'text/javascript';
    return { ok: true, redirected: false, cuerpo, headers: { get: () => tipo }, clone: () => ({ cuerpo }) };
  };
  const cache = {
    match: async (x: string) => (guardado.has(x) ? { cuerpo: guardado.get(x) } : undefined),
    put: async (x: string, r: { cuerpo: string }) => { guardado.set(x, r.cuerpo); },
  };
  class Pedido { url: string; constructor(u: string) { this.url = u; } }
  const self = { location: { origin: 'https://app.dev' }, clients: { claim: async () => {} }, addEventListener: (n: string, f: (e: unknown) => void) => { oyentes[n] = f; } };
  const codigo = trabajador({ base: '', version: 'v1', archivos: ['/js/a.js', '/js/[id].js', '/js/viejo.js', '/letra.ttf'], primero: ['/js/a.js', '/js/[id].js'] });
  new Function('self', 'caches', 'fetch', 'Request', codigo)(self, { open: async () => cache, keys: async () => [], delete: async () => true }, red, Pedido);
  await new Promise<void>((ok) => { oyentes.install({ waitUntil: (p: Promise<unknown>) => void p.then(() => ok()) }); });
  assert.deepEqual([...guardado.keys()], ['/', '/js/a.js', '/js/[id].js']);

  const pedir = async (url: string, mode = 'cors', method = 'GET') => {
    let r: Promise<{ cuerpo: string }> | null = null;
    oyentes.fetch({ request: { url, method, mode }, respondWith: (p: Promise<{ cuerpo: string }>) => { r = p; } });
    return r ? (await r as { cuerpo: string }).cuerpo : null;
  };
  // Supabase, y todo lo que no sea leer, pasa de largo.
  assert.equal(await pedir('https://abc.supabase.co/rest/v1/perfiles'), null);
  assert.equal(await pedir('https://app.dev/js/a.js', 'cors', 'POST'), null);
  assert.equal(await pedir('https://app.dev/cualquier-cosa'), null);
  pedidos.length = 0;
  assert.equal(await pedir('https://app.dev/auth/callback?code=secreto', 'navigate'), 'red /');
  assert.deepEqual(pedidos, ['/']);
  await pedir('https://app.dev/letra.ttf');
  // Un archivo que ya no está: contesta la página de inicio, y no se guarda en su lugar.
  await pedir('https://app.dev/js/viejo.js');
  assert.ok(!guardado.has('/js/viejo.js'));
  hayRed = false;
  assert.equal(await pedir('https://app.dev/materia/1', 'navigate'), 'red /');
  assert.equal(await pedir('https://app.dev/js/a.js'), 'red /js/a.js');
  assert.equal(await pedir('https://app.dev/letra.ttf'), 'red /letra.ttf');
  for (const u of ['[id]', '%5Bid%5D']) assert.equal(await pedir(`https://app.dev/js/${u}.js`), 'red /js/[id].js');
  assert.ok([...guardado.keys()].every((k) => !k.includes('secreto')));
});

// Guardan marcas (qué tarjeta se cerró, el tema, el estilo de la imagen), no datos: se borran al salir, por empezar con "ceq".
const SOLO_MARCAS = [
  'app/(tabs)/index.tsx', 'components/ImagenHorario.tsx', 'components/aviso-finales.tsx', 'components/pregunta-fin-semestre.tsx',
  'context/RecorridoProvider.tsx', 'context/TemaProvider.tsx', 'datos/ventanas.ts', 'lib/auth.ts', 'lib/notificaciones.ts', 'lib/pinGuardado.ts',
];
const NO_ESTAN_EN_LA_WEB = ['app/admin/revision.tsx', 'datos/widget.ts', 'widget/tarea.ts'];

test('los datos de la persona pasan por su almacén, no directo a AsyncStorage', () => {
  // En la web es localStorage a secas: lo que pase por ahí queda en la computadora aunque se cierre la pestaña.
  const usan = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__') && /import AsyncStorage/.test(leer(f)));
  assert.deepEqual(usan.sort(), [...SOLO_MARCAS, ...NO_ESTAN_EN_LA_WEB, 'lib/almacen-web.ts'].sort());
});

test('al abrir una pantalla, la web hace lo mismo que el sistema en Android, y solo la web', () => {
  // Las mismas pantallas (apareceEntera), la misma curva y la misma subida que los recursos de Android.
  const pila = leer('app/_layout.tsx');
  assert.match(pila, /screenLayout=\{WEB_ESTUDIANTES \? \(\{ route, children \}\) => \(apareceEntera\(route\.name\) \? <ApareceEntera>\{children\}<\/ApareceEntera> : <>\{children\}<\/>\) : undefined\}/);
  const plugin = readFileSync(join(SRC, '..', 'plugins', 'entrar-pantalla.js'), 'utf8');
  assert.ok(plugin.includes(`'ceq_curva_entrar.xml': curva(${CURVA_ENTERA.join(', ')})`));
  const web = leer('components/ApareceEntera.tsx');
  assert.ok(plugin.includes('fromYDelta="4%"') && web.includes("translateY(4%)"));
  assert.match(web, /movimientoReducido\(\)/);
  // En cero se vería el fondo vacío: el navegador ya sacó la pantalla anterior.
  assert.match(web, /'0%': \{ opacity: 0\.4,/);
});

test('en la web para estudiantes cada pantalla se abre sin ir a buscar su archivo; el editor y Android quedan igual', () => {
  const raiz = join(SRC, '..');
  const armar = createRequire(join(raiz, 'package.json'))('./app.config.js') as (a: { config: { version: string; plugins: unknown[] } }) => { plugins: unknown[] };
  const { expo } = JSON.parse(readFileSync(join(raiz, 'app.json'), 'utf8')) as { expo: { version: string; plugins: unknown[] } };
  const antes = process.env.EXPO_PUBLIC_WEB;
  try {
    delete process.env.EXPO_PUBLIC_WEB;
    assert.deepEqual(armar({ config: expo }).plugins, expo.plugins);
    process.env.EXPO_PUBLIC_WEB = 'estudiantes';
    const { plugins } = armar({ config: expo });
    assert.deepEqual(plugins.filter((p) => JSON.stringify(p).includes('expo-router')), [['expo-router', { asyncRoutes: { web: false } }]]);
    assert.equal(plugins.length, expo.plugins.length);
  } finally {
    if (antes === undefined) delete process.env.EXPO_PUBLIC_WEB; else process.env.EXPO_PUBLIC_WEB = antes;
  }
});

test('las letras y los íconos salen de node_modules, que Cloudflare no publica, y el código que los nombra cambia de nombre', () => {
  const salida = mkdtempSync(join(tmpdir(), 'web-'));
  const poner = (ruta: string, texto: string) => { mkdirSync(dirname(join(salida, ruta)), { recursive: true }); writeFileSync(join(salida, ruta), texto); };
  const [uno, dos] = ['a'.repeat(32), 'b'.repeat(32)];
  const armar = () => {
    rmSync(salida, { recursive: true, force: true });
    poner('assets/node_modules/@x/letra.1.ttf', 'letra');
    poner(`js/index-${uno}.js`, `x="/base/assets/node_modules/@x/letra.1.ttf";y="/base/js/tarea-${dos}.js"`);
    poner(`js/tarea-${dos}.js`, 'z=1');
    poner('index.html', `<script src="/base/js/index-${uno}.js" defer></script>`);
  };
  try {
    armar();
    sacarNodeModules(salida);
    assert.equal(readFileSync(join(salida, 'assets/modulos/@x/letra.1.ttf'), 'utf8'), 'letra');
    assert.ok(!existsSync(join(salida, 'assets/node_modules')));
    const js = readdirSync(join(salida, 'js')).sort();
    assert.equal(js.length, 2);
    assert.ok(js.includes(`tarea-${dos}.js`) && !js.includes(`index-${uno}.js`));
    const nuevo = js.find((f) => f.startsWith('index-'))!;
    assert.equal(readFileSync(join(salida, 'js', nuevo), 'utf8'), `x="/base/assets/modulos/@x/letra.1.ttf";y="/base/js/tarea-${dos}.js"`);
    assert.equal(readFileSync(join(salida, 'index.html'), 'utf8'), `<script src="/base/js/${nuevo}" defer></script>`);
    // Si otro archivo con huella nombra al que cambió, frena en vez de publicar algo a medias.
    armar();
    poner(`js/tarea-${dos}.js`, `z="index-${uno}.js"`);
    assert.throws(() => sacarNodeModules(salida), /cambió de nombre/);
    assert.throws(() => sacarNodeModules(salida), /ya no deja las letras/);
  } finally {
    rmSync(salida, { recursive: true, force: true });
  }
});
