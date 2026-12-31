/**
 * Arma Portal FCQ para la web de estudiantes, la que se usa desde el iPhone.
 *
 *   npm run web:estudiantes [-- carpeta]      (por defecto, dist-estudiantes)
 *
 * Lleva las mismas variables que el editor (EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY) y, si va en una
 * subcarpeta, EXPO_BASE_URL y EXPO_PUBLIC_BASE_URL. Compila con `expo export` y le agrega lo que hace falta para que
 * funcione como una app: ícono y nombre para la pantalla de inicio, abrir sin internet y qué puede cargar la página.
 * El editor web no pasa por acá: sale igual que siempre.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(import.meta.dirname, '..');
const NOMBRE = 'Portal FCQ';
const CELESTE = '#CDE7F8';

/** Qué puede cargar y con quién puede hablar la página: solo ella misma y el Supabase de la app. */
export function politica(supabase) {
  const base = new URL(supabase).origin;
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${base}`,
    "font-src 'self' data:",
    `connect-src 'self' blob: data: ${base} ${base.replace(/^http/, 'ws')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

export const manifiesto = (base) => ({
  name: NOMBRE,
  short_name: NOMBRE,
  description: 'Tu carrera, tu agenda y tu carnet del Centro de Estudiantes de Química.',
  lang: 'es-PY',
  id: `${base}/`,
  start_url: `${base}/`,
  scope: `${base}/`,
  display: 'standalone',
  background_color: CELESTE,
  theme_color: CELESTE,
  icons: [192, 512].map((n) => ({ src: `${base}/icono-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })),
});

/** El index.html de Expo, con lo de la pantalla de inicio del iPhone y la política de la página. */
export function pagina(html, { base, supabase }) {
  const cabeza = [
    `<meta http-equiv="Content-Security-Policy" content="${politica(supabase)}">`,
    '<meta name="referrer" content="no-referrer">',
    '<meta name="robots" content="noindex">',
    '<meta name="format-detection" content="telephone=no">',
    `<meta name="theme-color" content="${CELESTE}">`,
    `<link rel="manifest" href="${base}/manifest.webmanifest">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="${base}/icono-180.png">`,
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    `<meta name="apple-mobile-web-app-title" content="${NOMBRE}">`,
    // Es una app, no una página: sin el estirón de Safari, sin el recuadro gris al tocar y sin seleccionar el texto de un
    // botón al dejar el dedo. `#root` va suelto para poder seguir a lo que se ve (ver `prepararAppWeb`), y con su propia capa: si no, Safari deja franjas sin pintar. El fondo pinta la barra de estado (ver `pintarBordes`).
    `<style>html,body{background:var(--borde,${CELESTE})!important;overscroll-behavior:none;-webkit-text-size-adjust:100%}body{-webkit-tap-highlight-color:transparent}#root{position:absolute;top:0;left:0;right:0;will-change:transform}[role=button],[role=tab],[role=link],[role=checkbox],[role=radio]{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>`,
  ].join('');
  const sacar = (t, patron) => t.replace(patron, '');
  let r = sacar(sacar(html, /<title[^>]*>[^<]*<\/title>/i), /<meta name="viewport"[^>]*>/i);
  if (/<script(?![^>]*\bsrc=)/i.test(r)) throw new Error('index.html trae un script escrito adentro y la política de la página no lo deja correr.');
  r = r.replace(/<html[^>]*>/i, '<html lang="es">');
  const conCabeza = r.replace(/<head>/i, `<head><title>${NOMBRE}</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${cabeza}`);
  if (conCabeza === r) throw new Error('index.html vino distinto: no se encontró <head>.');
  return conCabeza;
}

/**
 * El encargado de abrir sin internet. Guarda solo los archivos de la app, nunca lo que contesta Supabase: los datos
 * de la persona los guarda la app, y se borran al cerrar la sesión.
 */
export function trabajador({ base, version, archivos, primero }) {
  return `const CACHE = ${JSON.stringify(`portal-fcq-${version}`)};
const INICIO = ${JSON.stringify(`${base}/`)};
const ARCHIVOS = new Set(${JSON.stringify(archivos)});
const PRIMERO = ${JSON.stringify([`${base}/`, ...primero])};

// Si un archivo ya no está, el servidor contesta con la página de inicio: eso no es el archivo y no se guarda.
const esPagina = (r) => /text\\/html/.test(r.headers.get('content-type') ?? '');
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRIMERO.map(async (u) => {
  const r = await fetch(new Request(u, { cache: 'reload' }));
  if (!r.ok || (u !== INICIO && esPagina(r))) throw new Error('falta ' + u);
  await c.put(u, r);
})))));
// Sin apurar a la versión nueva: entra cuando se cierra la app, así nadie queda con la mitad de cada una. La excepción es
// activar las notificaciones: el encargado de antes no sabe mostrarlas, y la página le pide a este que entre.
self.addEventListener('message', (e) => { if (e.data === 'ceq.entrar') e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('portal-fcq-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

/** La página más nueva; si la red falla o tarda, la guardada. Se pide siempre la de inicio: la dirección abierta puede traer un código. */
async function pagina() {
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(INICIO);
  const red = fetch(INICIO, { cache: 'no-cache' }).then((r) => (r.ok && !r.redirected ? r : Promise.reject(new Error('sin página'))));
  if (!guardada) return red;
  return Promise.race([red, new Promise((_, mal) => setTimeout(mal, 4000))]).catch(() => guardada);
}
async function archivo(pedido, ruta) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(ruta);
  if (guardado) return guardado;
  const r = await fetch(pedido);
  if (r.ok && !esPagina(r)) cache.put(ruta, r.clone()).catch(() => {});
  return r;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(INICIO)) return;
  // Los corchetes de "[id]" llegan escritos o como código, según el navegador.
  const ruta = url.pathname.replace(/%5B/gi, '[').replace(/%5D/gi, ']');
  if (ARCHIVOS.has(ruta)) e.respondWith(archivo(e.request, ruta));
  else if (e.request.mode === 'navigate') e.respondWith(pagina());
});

// Una notificación (ver supabase/functions/notificaciones-web). Siempre se muestra algo: el iPhone le saca el permiso a
// una página que recibe y no muestra nada. Con el mismo id, si llega dos veces se ve una.
self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data?.json() ?? {}; } catch { /* sin texto: va el general */ }
  e.waitUntil(self.registration.showNotification(String(n.titulo || 'Portal FCQ'), {
    body: String(n.cuerpo || 'Tenés una novedad.'),
    icon: INICIO + 'icono-192.png',
    badge: INICIO + 'insignia-96.png',
    lang: 'es',
    tag: n.id ? String(n.id) : undefined,
    data: { ruta: n.ruta ?? null, carrera: n.carrera ?? null },
  }));
});
// Al tocarla: si la app ya está abierta va adelante y abre esa pantalla; si no, se abre ahí.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { ruta, carrera } = e.notification.data ?? {};
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const ya = abiertas.find((c) => c.url.startsWith(self.registration.scope));
    if (ya) {
      ya.postMessage({ tipo: 'ceq.notificacion', ruta, carrera });
      try { await ya.focus(); return; } catch { /* no se dejó: se abre de nuevo */ }
    }
    await self.clients.openWindow(INICIO + (ruta ? '?' + new URLSearchParams({ notificacion: ruta, ...(carrera && { carrera }) }) : ''));
  })());
});
`;
}

/** Los encabezados para Cloudflare Pages. La página no se puede meter dentro de otra, y lo que tiene huella en el nombre no se vuelve a pedir. */
export const encabezados = () => `/*
  Content-Security-Policy: frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Strict-Transport-Security: max-age=31536000
  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()
/_expo/static/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
`;

const listar = (carpeta) => readdirSync(carpeta, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => join(d.parentPath, d.name).slice(carpeta.length).replaceAll('\\', '/'));

/**
 * Expo deja las letras y los íconos en assets/node_modules, y Cloudflare no sube nada que esté en una carpeta con ese
 * nombre: la página sale sin su letra y sin íconos. Los pasa a assets/modulos. El código que los nombra cambia, así que
 * cambia también su nombre: el navegador no vuelve a pedir un archivo que ya guardó con el mismo.
 */
export function sacarNodeModules(salida) {
  const de = join(salida, 'assets', 'node_modules');
  if (!existsSync(de)) throw new Error('Expo ya no deja las letras en assets/node_modules: revisar sacarNodeModules.');
  renameSync(de, join(salida, 'assets', 'modulos'));
  const codigo = listar(salida).filter((f) => /\.(js|css|html)$/.test(f));
  const nombres = [];
  for (const f of codigo) {
    const antes = readFileSync(join(salida, f), 'utf8');
    const ahora = antes.replaceAll('/assets/node_modules/', '/assets/modulos/');
    if (ahora === antes) continue;
    writeFileSync(join(salida, f), ahora);
    const huella = createHash('md5').update(ahora).digest('hex');
    const nuevo = f.replace(/-[0-9a-f]{32}(?=\.(js|css)$)/, `-${huella}`);
    if (nuevo === f) throw new Error(`${f} cambió y no tiene huella en el nombre.`);
    renameSync(join(salida, f), join(salida, nuevo));
    nombres.push([f.split('/').at(-1), nuevo.split('/').at(-1)]);
  }
  for (const f of listar(salida).filter((x) => /\.(js|css|html)$/.test(x))) {
    const antes = readFileSync(join(salida, f), 'utf8');
    const ahora = nombres.reduce((t, [viejo, nuevo]) => t.replaceAll(viejo, nuevo), antes);
    if (ahora === antes) continue;
    // Si otro archivo con huella nombrara al que cambió, también tendría que cambiar de nombre. Hoy solo lo nombra la página.
    if (f !== '/index.html') throw new Error(`${f} nombra un archivo que cambió de nombre.`);
    writeFileSync(join(salida, f), ahora);
  }
}

function armar(salida) {
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
  const demo = process.env.EXPO_PUBLIC_DEMO === '1';
  const supabase = process.env.EXPO_PUBLIC_SUPABASE_URL ?? (demo ? 'https://sin-configurar.supabase.co' : null);
  if (!supabase) throw new Error('Falta EXPO_PUBLIC_SUPABASE_URL.');
  if ((process.env.EXPO_PUBLIC_BASE_URL ?? '') !== (process.env.EXPO_BASE_URL ?? '')) throw new Error('EXPO_BASE_URL y EXPO_PUBLIC_BASE_URL tienen que ser iguales.');
  rmSync(salida, { recursive: true, force: true });
  // --clear: sin eso, Metro puede reusar lo compilado para el editor, con las otras variables.
  execFileSync(process.execPath, [join(RAIZ, 'node_modules', 'expo', 'bin', 'cli'), 'export', '-p', 'web', '--clear', '--output-dir', salida], {
    cwd: RAIZ, stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_WEB: 'estudiantes' },
  });
  sacarNodeModules(salida);
  cpSync(join(RAIZ, 'assets', 'web'), salida, { recursive: true });
  // El iPhone a veces no mira la página y busca el ícono con este nombre.
  cpSync(join(salida, 'icono-180.png'), join(salida, 'apple-touch-icon.png'));
  cpSync(join(salida, 'icono-180.png'), join(salida, 'apple-touch-icon-precomposed.png'));
  const index = join(salida, 'index.html');
  writeFileSync(index, pagina(readFileSync(index, 'utf8'), { base, supabase }));
  writeFileSync(join(salida, 'manifest.webmanifest'), JSON.stringify(manifiesto(base), null, 2));
  const archivos = listar(salida).filter((f) => !['/index.html', '/metadata.json', '/_headers', '/sw.js'].includes(f)).sort();
  const huella = createHash('sha256');
  for (const f of ['/index.html', ...archivos]) huella.update(f).update(readFileSync(join(salida, f)));
  const rutas = archivos.map((f) => encodeURI(base + f).replaceAll('%5B', '[').replaceAll('%5D', ']'));
  // De entrada se guarda lo que hace falta para abrir: el código, las letras y los íconos que se usan. El resto, la primera vez que se pide.
  const letras = rutas.filter((f) => /\/(Inter_(400Regular|500Medium|600SemiBold|700Bold)|Ionicons)\.[^/]*ttf$/.test(f));
  if (letras.length !== 5) throw new Error(`Se esperaban 5 letras para abrir sin internet y hay ${letras.length}.`);
  const primero = [...letras, ...rutas.filter((f) => /\.(js|css|webmanifest)$/.test(f) || /\/icono-180\.png$/.test(f))];
  writeFileSync(join(salida, 'sw.js'), trabajador({ base, version: huella.digest('hex').slice(0, 12), archivos: rutas, primero }));
  writeFileSync(join(salida, '_headers'), encabezados());
  console.log(`Listo en ${salida}: ${archivos.length} archivos, ${primero.length} para abrir sin internet.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) armar(resolve(process.argv[2] ?? 'dist-estudiantes'));
