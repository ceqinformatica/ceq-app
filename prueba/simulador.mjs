// Safari de verdad en el simulador de iPhone, con la versión de ejemplo (datos inventados, sin base).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('fotos-sim', { recursive: true });
const sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const notas = []; const anotar = (...x) => { console.log(...x); notas.push(x.join(' ')); };
const todos = Object.entries(JSON.parse(sim('list', 'devices', 'available', '-j')).devices).flatMap(([so, ds]) => ds.map((d) => ({ ...d, so: so.split('.').pop() }))).filter((d) => /iPhone/.test(d.name));
const d = todos.filter((x) => /^iPhone \d+( Pro)?$/.test(x.name)).at(-1) ?? todos.at(-1);
anotar('aparato', d.name, d.so);
execFileSync('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false']);
sim('boot', d.udid); sim('bootstatus', d.udid, '-b');
const foto = (n) => sim('io', d.udid, 'screenshot', `fotos-sim/${n}.png`);
const abrir = async (ruta, n, espera = 5000) => { for (let i = 0; ; i++) { try { sim('openurl', d.udid, `http://localhost:8081${ruta}`); break; } catch (e) { if (i > 3) throw e; await dormir(5000); } } await dormir(espera); foto(n); anotar('foto', n); };
sim('status_bar', d.udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
await abrir('/', '01-inicio', 25000); foto('01-inicio-b');
sim('ui', d.udid, 'appearance', 'dark'); await dormir(1500); await abrir('/', '03-oscuro'); sim('ui', d.udid, 'appearance', 'light');
// Con WebDriver: teclado, errores y fluidez.
spawn('safaridriver', ['-p', '4445'], { stdio: 'inherit' });
for (let i = 0; i < 30; i++) { await dormir(2000); if (await fetch('http://localhost:4445/status').then(() => true, () => false)) break; }
const w = async (m, ruta, cuerpo) => { const r = await fetch(`http://localhost:4445${ruta}`, { method: m, body: cuerpo && JSON.stringify(cuerpo) }).then((x) => x.json()); if (r.value?.error) throw new Error(JSON.stringify(r.value).slice(0, 400)); return r.value; };
try {
  const { sessionId: id } = await w('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': d.udid } } });
  const S = `/session/${id}`; const js = (script, args = []) => w('POST', `${S}/execute/sync`, { script, args }); const jsa = (script, args = []) => w('POST', `${S}/execute/async`, { script, args });
  const ir = async (r) => { await w('POST', `${S}/url`, { url: `http://localhost:8081${r}` }); await dormir(4500); };
  const buscar = async (x) => { const e = await w('POST', `${S}/element`, { using: 'xpath', value: x }); return Object.values(e)[0]; };
  const medidas = () => js('const v=visualViewport;const c=document.activeElement?.getBoundingClientRect();return {alto:innerHeight,visible:v.height,pan:v.pageTop,corrido:scrollY,campo:c&&[Math.round(c.top),Math.round(c.bottom)],activo:document.activeElement?.tagName,rutas:location.pathname,agente:navigator.userAgent}');
  await ir('/'); anotar(JSON.stringify(await medidas()));
  { const e = await buscar("//*[@role='button' and contains(.,'Saltar')]"); await js('arguments[0].click()', [{ 'element-6066-11e4-a52e-4f735466cecf': e }]); await dormir(1500); }
  // Fluidez: cuánto tarda cada cuadro mientras se cambia de pestaña.
  for (const t of ['Mi carrera', 'Firma', 'Agenda', 'Más', 'Inicio']) {
    const e = await buscar(`//*[@role='tab' or @role='button' or @role='link'][contains(@aria-label,'${t}') or contains(.,'${t}')]`);
    await js('window.__c=[];let a=performance.now();const f=(b)=>{__c.push(b-a);a=b;if(__c.length<90)requestAnimationFrame(f)};requestAnimationFrame(f)');
    await js('arguments[0].click()', [{ 'element-6066-11e4-a52e-4f735466cecf': e }]); await dormir(1900);
    const c = await js('return __c.map(Math.round)'); const o = [...c].sort((x, y) => x - y);
    anotar('cuadros', t, 'mediana', o[45], 'p95', o[85], 'peor', o.at(-1), 'largos', c.filter((x) => x > 34).length);
  }
  await ir('/asistente'); const campo = await buscar('//textarea'); await w('POST', `${S}/element/${campo}/click`, {}); await dormir(2500); foto('04-teclado-curie'); anotar('teclado', JSON.stringify(await medidas()));
  anotar('hoja de estilos', JSON.stringify(await js('return [CSS.supports("height","100dvh"), getComputedStyle(document.documentElement).backgroundColor, document.documentElement.scrollWidth>innerWidth]')));
  await w('DELETE', S);
} catch (e) { anotar('MAL webdriver', String(e)); foto('99-error'); }
writeFileSync('fotos-sim/notas.txt', notas.join('\n')); process.exit(0);
