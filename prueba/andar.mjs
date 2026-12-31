import { webkit, chromium, devices, _android } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const URL_APP = 'http://localhost:8080', API = process.env.API_URL, SERVICIO = process.env.SERVICE_ROLE_KEY;
const DIR = process.env.DIR ?? 'fotos';
mkdirSync(DIR, { recursive: true });
const notas = []; const anotar = (...x) => { console.log(...x); notas.push(x.join(' ')); };
const admin = (ruta, cuerpo, metodo = 'POST', extra = {}) => fetch(`${API}${ruta}`, { method: metodo, headers: { apikey: SERVICIO, Authorization: `Bearer ${SERVICIO}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...extra }, body: cuerpo && JSON.stringify(cuerpo) }).then(async (r) => { const t = await r.text(); if (!r.ok) throw new Error(`${ruta} ${r.status} ${t}`); return t ? JSON.parse(t) : null; });
const MOTOR = process.env.MOTOR ?? 'webkit';
const adb = (...x) => execFileSync('adb', x, { maxBuffer: 1 << 26 });
const ZONA = { locale: 'es-PY', timezoneId: 'America/Asuncion' };
const TELEFONO = MOTOR === 'webkit' ? null : MOTOR === 'android' ? await (async () => { const [d] = await _android.devices(); d.setDefaultTimeout(60000); anotar('Android', d.model(), adb('shell', 'dumpsys package com.android.chrome | grep versionName | head -1').toString().trim()); return d; })() : null;
const navegador = MOTOR === 'webkit' ? await webkit.launch() : MOTOR === 'chrome' ? await chromium.launch({ channel: 'chrome' }) : { ctx: await TELEFONO.launchBrowser({ ...ZONA, hasTouch: true }), close: () => TELEFONO.close() };
const IPHONE = { ...(MOTOR === 'webkit' ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 } } : devices['Pixel 7']), ...ZONA };
const nuevo = async (nombre, mas = {}) => {
  let c, p;
  if (MOTOR === 'android') {
    // Un solo Chrome, el del teléfono: la sesión se pone a mano en la página.
    p = await navegador.ctx.newPage();
    c = { close: () => p.close(), setOffline: (x) => navegador.ctx.setOffline(x), route: (...x) => navegador.ctx.route(...x) };
    if (mas.colorScheme) await p.emulateMedia({ colorScheme: mas.colorScheme });
    if (mas.storageState) { await p.goto(URL_APP); await p.evaluate((o) => { localStorage.clear(); for (const x of o) localStorage.setItem(x.name, x.value); }, mas.storageState.origins.flatMap((o) => o.localStorage)); await p.goto('about:blank'); }
  } else { c = await navegador.newContext({ ...IPHONE, ...mas }); p = await c.newPage(); }
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) anotar(`[${nombre}] ${m.type()}: ${m.text().slice(0, 300)}`); });
  p.on('pageerror', (e) => anotar(`[${nombre}] EXCEPCIÓN: ${String(e).slice(0, 400)}`));
  p.setDefaultTimeout(12000);
  return { c, p };
};
let n = 0;
const foto = async (p, nombre) => { await p.waitForTimeout(900); await p.screenshot({ path: `${DIR}/${String(++n).padStart(2, '0')}-${nombre}.png` }); };
const tocar = async (p, texto, exacto = true) => {
  const b = p.getByRole('button', { name: texto, exact: exacto }).or(p.getByRole('tab', { name: texto, exact: exacto })).or(p.getByRole('link', { name: texto, exact: exacto })).or(p.getByText(texto, { exact: exacto }));
  const todos = await b.all();
  for (const x of todos) if (await x.isVisible().catch(() => false)) { try { await x.tap({ timeout: 3000 }); return; } catch { /* el siguiente */ } }
  await b.first().tap();
};
const paso = async (nombre, f) => { try { await f(); anotar('BIEN', nombre); return true; } catch (e) { anotar('MAL', nombre, String(e).slice(0, 700)); return false; } };
const hojear = (p) => p.locator('body').innerText().then((t) => t.replace(/\n+/g, ' | ').slice(0, 1500));
const guardado = (p) => p.evaluate(() => ({ local: Object.keys(localStorage), sesion: Object.keys(sessionStorage) }));
const correos = async (a) => { const r = await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${a}`)}`).then((x) => x.json()); return r.messages ?? []; };
const enlace = async (a, desde = 0) => { for (let i = 0; i < 20; i++) { const m = await correos(a); if (m.length > desde) { const d = await fetch(`http://127.0.0.1:54324/api/v1/message/${m[0].ID}`).then((x) => x.json()); return /https?:\/\/[^\s"<>]*\/auth\/v1\/verify[^\s"<>]*/.exec(d.HTML)[0].replaceAll('&amp;', '&'); } await new Promise((r) => setTimeout(r, 500)); } throw new Error('no llegó el correo'); };

export { adb, MOTOR, admin, anotar, enlace, foto, guardado, hojear, IPHONE, navegador, notas, nuevo, paso, tocar, URL_APP, correos };
export const terminar = async () => { writeFileSync(`${DIR}/notas.txt`, notas.join('\n')); await navegador.close(); };
