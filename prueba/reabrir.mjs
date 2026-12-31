// En Chrome y Firefox de verdad, con ventana: recargar, cerrar y reabrir la pestaña, cerrar el navegador y que se corte de golpe.
import { createServer } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const [cual, carpeta = 'dist-estudiantes', etiqueta = 'nueva'] = process.argv.slice(2);
const URL_APP = 'http://localhost:8080/';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json' };
const SONDA = `(() => {
  const haySesion = () => Object.keys(sessionStorage).some((k) => /^sb-.+-auth-token$/.test(k));
  const yo = Math.random().toString(36).slice(2);
  const al_cargar = { tipo: performance.getEntriesByType('navigation')[0]?.type, sesion: haySesion(), claves: Object.keys(sessionStorage).length, salida: sessionStorage.getItem('ceq.web.salida'), carga: Math.round(Date.now() - performance.now()), descartada: document.wasDiscarded ?? null, compu: matchMedia('(hover: hover) and (pointer: fine)').matches };
  const boton = (t) => [...document.querySelectorAll('[role=button],button')].filter((b) => (b.getAttribute('aria-label') === t || b.innerText.trim() === t) && b.getClientRects().length).at(-1);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const poner = (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); };
  const hacer = { entrar: async () => { boton('Iniciar sesión')?.click(); await esperar(2000); const c = [...document.querySelectorAll('input')]; poner(c.find((x) => x.type !== 'password'), 'marcos@ejemplo.com'); poner(c.find((x) => x.type === 'password'), 'clave-inventada-2'); await esperar(500); boton('Entrar')?.click(); }, irse: async () => { location.href = 'http://127.0.0.1:8080/otra.html'; } };
  const latido = async () => { try { const r = await fetch('/sonda', { method: 'POST', body: JSON.stringify({ yo, ...al_cargar, ahora: haySesion(), texto: (document.body?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 160), acceso: Boolean(boton('Iniciar sesión')) }) }); const { orden } = await r.json(); if (orden) await hacer[orden](); } catch (e) { al_cargar.fallo = String(e); } };
  latido(); setInterval(latido, 600);
})();`;
const paginas = new Map(); let orden = null;
createServer((q, r) => {
  if (q.url === '/sonda.js') { r.setHeader('Content-Type', 'text/javascript'); return r.end(SONDA); }
  if (q.url === '/sonda') { let t = ''; q.on('data', (x) => { t += x; }); q.on('end', () => { const d = JSON.parse(t); paginas.set(d.yo, { ...d, cuando: Date.now() }); r.end(JSON.stringify({ orden })); orden = null; }); return; }
  if (q.url === '/otra.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<h1>Otra pagina</h1><script>setTimeout(() => history.back(), 8000)</script>'); }
  let f = join(carpeta, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(carpeta, 'index.html');
  r.setHeader('Content-Type', TIPOS[extname(f)] ?? 'application/octet-stream');
  r.end(f.endsWith('index.html') ? readFileSync(f, 'utf8').replace('<head>', '<head><script src="/sonda.js"></script>') : readFileSync(f));
}).listen(8080);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const x = (...a) => { try { return execFileSync('xdotool', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return ''; } };
const PERFIL = `/tmp/perfil-${cual}-${etiqueta}`; mkdirSync(PERFIL, { recursive: true });
if (cual === 'firefox') writeFileSync(join(PERFIL, 'user.js'), Object.entries({ 'browser.startup.page': 3, 'browser.warnOnQuitShortcut': false, 'browser.warnOnQuit': false, 'browser.tabs.warnOnClose': false, 'browser.aboutwelcome.enabled': false, 'browser.startup.homepage_override.mstone': 'ignore', 'datareporting.policy.dataSubmissionEnabled': false, 'browser.shell.checkDefaultBrowser': false, 'signon.rememberSignons': false, 'termsofuse.bypassNotification': true, 'browser.sessionstore.resume_from_crash': true, 'browser.sessionstore.max_resumed_crashes': 5 }).map(([k, v]) => `user_pref("${k}", ${JSON.stringify(v)});`).join('\n'));
let proceso;
const abrir = async (restaurar) => {
  const a = cual === 'chrome' ? [`--user-data-dir=${PERFIL}`, '--no-first-run', '--no-default-browser-check', '--password-store=basic', '--window-size=1200,850', ...(restaurar ? ['--restore-last-session'] : [URL_APP])] : ['--no-remote', '--profile', PERFIL, ...(restaurar ? [] : [URL_APP])];
  proceso = spawn(cual === 'chrome' ? 'google-chrome' : 'firefox', a, { stdio: 'ignore', detached: true });
  await dormir(6000); foco();
};
const foco = () => { const v = x('search', '--onlyvisible', '--class', cual === 'chrome' ? 'chrome' : 'firefox').split('\n').filter(Boolean).at(-1); if (v) x('windowactivate', '--sync', v); };
const tecla = async (t, ms = 900) => { foco(); x('key', '--clearmodifiers', t); await dormir(ms); };
const nueva = async (desde, seg = 40) => { for (let i = 0; i < seg * 2; i++) { const p = [...paginas.values()].filter((d) => !desde.has(d.yo)).at(-1); if (p) return p.yo; await dormir(500); } throw new Error('la página no cargó'); };
const conocidas = () => new Set(paginas.keys());
const ver = (id) => paginas.get(id);
const hasta = async (id, f, que, seg = 25) => { for (let i = 0; i < seg * 2; i++) { if (f(ver(id))) return; await dormir(500); } throw new Error(`${que}: ${JSON.stringify(ver(id))}`); };
const enAcceso = (d) => !d.ahora && d.acceso;
const entrar = async (id) => { if (Date.now() - ver(id).cuando < 2500 && ver(id).ahora) return; await hasta(id, enAcceso, 'no llegó al acceso'); await dormir(2500); orden = 'entrar'; await hasta(id, (d) => d.ahora && !d.acceso, 'no entró'); };
let mal = 0; const contar = (d) => `[al cargar: ${d.tipo}, el navegador devolvió la sesión: ${d.sesion ? 'SÍ' : 'no'}, salida hace ${d.salida ? d.carga - Number(d.salida) : '-'} ms, descartada ${d.descartada}, compu ${d.compu}]`;
const SOLO = process.env.SOLO; const paso = async (n, f) => { if (SOLO && !new RegExp(SOLO).test(n)) return; try { const d = await f(); console.log('BIEN', cual, etiqueta, n, d ? contar(d) : ''); } catch (e) { mal++; console.log('MAL', cual, etiqueta, n, String(e).slice(0, 700)); try { execFileSync('import', ['-window', 'root', `fotos/${cual}-${mal}.png`]); } catch {} } };
const afuera = async (id) => { await dormir(5000); await hasta(id, enAcceso, `SIGUE ABIERTA ${contar(ver(id))}`, 6); return ver(id); };
const cerrarPestana = async () => { await tecla('ctrl+t', 1500); await tecla('ctrl+Page_Up', 1000); await tecla('ctrl+w', 800); };
let id;
console.log(execFileSync(cual === 'chrome' ? 'google-chrome' : 'firefox', ['--version'], { encoding: 'utf8' }).trim());
await abrir(false);
await paso('entrar', async () => { id = await nueva(new Set()); await entrar(id); });
if (mal) { console.log('sin entrar no se puede seguir', JSON.stringify(ver(id))); process.exit(1); }
await paso('recargar no cierra la sesión', async () => { const c = conocidas(); await tecla('ctrl+r'); id = await nueva(c); await dormir(5000); if (enAcceso(ver(id)) || !ver(id).ahora) throw new Error('recargar la cerró ' + contar(ver(id)) + ver(id).texto); return ver(id); });
await paso('cerrar la pestaña y reabrirla a los 8 segundos', async () => { await dormir(18000); const c = conocidas(); await cerrarPestana(); await dormir(8000); await tecla('ctrl+shift+t'); id = await nueva(c); return afuera(id); });
await paso('salir a otra página y volver con Atrás a los 8 segundos', async () => { await entrar(id); const c = conocidas(); orden = 'irse'; await dormir(5000); if (Date.now() - ver(id).cuando < 2500) throw new Error('no se fue'); await dormir(8000); const otro = [...paginas.values()].filter((d) => !c.has(d.yo)).at(-1); console.log('  volvió', otro ? 'cargando de nuevo' : Date.now() - ver(id).cuando < 2500 ? 'entera, sin cargarse' : 'nada'); if (otro) id = otro.yo; return afuera(id); });
const relanzar = async (cerrar) => { await entrar(id); await dormir(18000); const c = conocidas(); await cerrar(); await dormir(8000); await abrir(true); if (!paginas.size || ![...paginas.keys()].some((k) => !c.has(k))) { await dormir(3000); if (![...paginas.keys()].some((k) => !c.has(k))) await tecla('ctrl+shift+t', 3000); } id = await nueva(c); return afuera(id); };
await paso('cerrar el navegador y abrirlo con las ventanas de antes', () => relanzar(async () => { await tecla(cual === 'chrome' ? 'ctrl+shift+w' : 'ctrl+q', 3000); }));
await paso('se corta de golpe y el navegador restaura', () => relanzar(async () => { execFileSync('pkill', ['-9', '-f', PERFIL]); }));
await paso('para saber: reabrirla enseguida (1 segundo)', async () => { await entrar(id); const c = conocidas(); await cerrarPestana(); await tecla('ctrl+shift+t'); id = await nueva(c); await dormir(5000); console.log('  quedó', ver(id).ahora ? 'adentro' : 'afuera'); return ver(id); });
try { execFileSync('pkill', ['-9', '-f', PERFIL]); } catch {}
console.log(`FIN ${cual} ${etiqueta} mal ${mal}`); process.exit(0);
