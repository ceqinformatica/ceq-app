// Notificaciones de punta a punta, con la base, la función y el servicio de verdad del navegador (FCM).
import { execFileSync } from 'node:child_process';
import { rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';
import { adb, admin, anotar, foto, hojear, MOTOR, navegador, nuevo, paso, terminar, tocar, URL_APP } from './andar.mjs';
const sql = (q) => execFileSync('psql', ['-tAXc', q]).toString().trim();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const hasta = async (que, f, ms = 120000) => { const t = Date.now(); let u; while (Date.now() - t < ms) { u = await f().catch((e) => { u = String(e).slice(0, 200); }); if (u) { anotar(que, 'a los', Math.round((Date.now() - t) / 1000), 's'); return u; } await dormir(1500); } throw new Error(`no pasó: ${que}`); };
let clave = 'clave-inventada-3';
const correo = `nora-${MOTOR}@ejemplo.com`;
const u = await admin('/auth/v1/admin/users', { email: correo, password: 'clave-inventada-3', email_confirm: true, user_metadata: { nombre: 'Nora Paredes' } });
const [plan] = sql("select plan_id||' '||carrera_id from perfiles where plan_id is not null limit 1").split('\n').map((x) => x.split(' '));
await admin(`/rest/v1/perfiles?id=eq.${u.id}`, { nombre: 'Nora Paredes', plan_id: plan[0], carrera_id: plan[1] }, 'PATCH');

let p, c;
if (MOTOR === 'chrome') {
  // Las ventanas de incógnito no reciben push, y Playwright apaga la conexión de fondo de Chrome.
  c = await chromium.launchPersistentContext('/tmp/perfil-chrome', { ...devices['Pixel 7'], locale: 'es-PY', timezoneId: 'America/Asuncion', channel: 'chrome', headless: false, ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps'] });
  p = await c.newPage(); p.setDefaultTimeout(12000);
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) anotar('consola', m.text().slice(0, 300)); });
} else ({ p, c } = await nuevo('Nora'));
const notas = () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ t: n.title, c: n.body, tag: n.tag, d: n.data })));
const enPantalla = () => adb('shell', 'dumpsys', 'notification', '--noredact').toString();
const captura = (n) => writeFileSync(`${process.env.DIR}/telefono-${n}.png`, adb('exec-out', 'screencap', '-p'));
const arbol = () => { adb('shell', 'rm', '-f', '/sdcard/v.xml'); anotar(adb('shell', 'uiautomator', 'dump', '/sdcard/v.xml').toString().trim()); return adb('exec-out', 'cat', '/sdcard/v.xml').toString(); };
const tocarEnElTelefono = (re) => { for (const m of arbol().matchAll(/<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)) if (re.test(m[1])) { adb('shell', 'input', 'tap', String((+m[2] + +m[4]) >> 1), String((+m[3] + +m[5]) >> 1)); return m[1]; } return null; };

const entrar = async () => {
  await p.goto(URL_APP); await p.waitForTimeout(4000); await tocar(p, 'Iniciar sesión'); await p.waitForTimeout(1500);
  await p.getByLabel('Correo').fill(correo); await p.getByLabel('Contraseña', { exact: true }).fill(clave); await tocar(p, 'Entrar'); await p.waitForTimeout(6000);
  if (/¿Olvidaste tu contraseña/.test(await hojear(p))) {
    anotar('sigue el formulario: sesiones creadas', sql(`select count(*) from auth.sessions where user_id='${u.id}' and created_at > now() - interval '15 seconds'`), 'teclado', MOTOR === 'android' ? adb('shell', 'dumpsys input_method | grep -m1 mInputShown').toString().trim() : '-', 'clave', await p.getByLabel('Contraseña', { exact: true }).inputValue().then((v) => v.length)); await foto(p, 'sigue-el-formulario'); if (MOTOR === 'android') captura(`formulario-${Date.now()}`);
    await tocar(p, 'Entrar'); await p.waitForTimeout(6000);
  }
  await tocar(p, 'Saltar').catch(() => {}); await p.waitForTimeout(1000); anotar((await hojear(p)).slice(0, 200));
};
const estado = () => sql(`select coalesce(string_agg(plataforma||' '||split_part(endpoint,'/',3), ','),'') from navegadores where usuario_id='${u.id}'`);
const servir = (carpeta) => { rmSync('sirve'); symlinkSync(carpeta, 'sirve'); };
const encargado = () => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { activo: r?.active?.state, espera: r?.waiting?.state ?? null, instala: r?.installing?.state ?? null, manda: Boolean(navigator.serviceWorker.controller) }; });
const evento = (titulo, minutos = 40) => admin('/rest/v1/eventos', { usuario_id: u.id, tipo: 'examen', titulo, fecha: new Date(Date.now() + minutos * 60e3).toISOString(), aviso_minutos: 60 });
const envios = () => sql("select string_agg(estado||':'||coalesce(n::text,''), ' ') from (select estado, count(*) n from envios_web group by 1) x");

await paso('abre la versión publicada hoy, y después sale la nueva', async () => {
  servir('dist-viejo'); await entrar(); await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(3000); if (!/En la versión web no llegan notificaciones/.test(await hojear(p))) throw new Error('no es la vieja');
  await hasta('la vieja quedó guardada', async () => { await p.reload(); await p.waitForTimeout(1500); return (await encargado()).manda; });
  servir('dist-estudiantes'); await p.reload(); await p.waitForTimeout(4000); if (!/Activar notificaciones/.test(await hojear(p))) throw new Error('no se ve la nueva');
  await hasta('la nueva espera', async () => (await encargado()).espera); anotar('encargados', JSON.stringify(await encargado()));
});
await paso('abrir la función deja la clave lista', async () => {
  anotar(sql('select count(*) from ajustes_notificaciones_web'));
  const r = await fetch(`${process.env.API_URL}/functions/v1/notificaciones-web`); const t = await r.text(); anotar(r.status, t); if (t !== '{"lista":true}') throw new Error(t);
  anotar('url', sql('select url from ajustes_notificaciones_web'), 'en Vault', sql("select count(*) from vault.secrets where name='clave_notificaciones_web'"));
});
await paso('el botón en Avisos y en Perfil', async () => {
  await p.goto(`${URL_APP}/avisos`); await p.waitForTimeout(3000); await foto(p, 'avisos-sin-activar'); if (!/Activar notificaciones/.test(await hojear(p))) throw new Error(await hojear(p));
  await p.goto(`${URL_APP}/agenda`); await p.waitForTimeout(2500); await foto(p, 'agenda');
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(3000); const b = p.getByText('Activar notificaciones en este celular'); await b.first().scrollIntoViewIfNeeded(); await foto(p, 'perfil-sin-activar');
});
await paso('la fecha en la Agenda no dice que no llega', async () => {
  await evento('Entrega del informe', 4000);
  const ver = async (q, nombre) => { await q.goto(`${URL_APP}/agenda`); await q.waitForTimeout(3000); for (const l of [q.getByRole('tab', { name: 'Fechas', exact: true }).or(q.getByRole('button', { name: 'Fechas', exact: true })), q.getByRole('button', { name: /Entrega del informe/ })]) { let ok = false; for (const x of await l.all()) if (await x.isVisible()) { await x.evaluate((e) => e.scrollIntoView({ block: 'center' })); await q.waitForTimeout(400); await x.evaluate((e) => e.click()); ok = true; break; } if (!ok) { await foto(q, nombre + '-falla'); throw new Error('no está ' + l); } await q.waitForTimeout(1500); } await foto(q, nombre); const t = (await q.locator('body').innerText()).replace(/\n+/g, ' | '); anotar(/[^|]*(aviso|notificaciones)[^|]*/gi[Symbol.match](t)?.join(' // ')); if (/Sin aviso\b|te avisamos/i.test(t)) throw new Error(t.slice(-600)); };
  await ver(p, 'fecha-sin-activar');
  if (MOTOR === 'chrome') { const o = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-PY' }); const q = await o.newPage(); await q.goto(URL_APP); await q.waitForTimeout(3000); const clic = async (t) => { for (const x of await q.getByRole('button', { name: t, exact: true }).all()) if (await x.isVisible()) return x.click(); }; await clic('Iniciar sesión'); await q.waitForTimeout(1500); await q.getByLabel('Correo').fill(correo); await q.getByLabel('Contraseña', { exact: true }).fill(clave); await clic('Entrar'); await q.waitForTimeout(6000); await clic('Saltar'); await q.waitForTimeout(1000); await ver(q, 'fecha-en-la-compu'); await o.close(); }
});
await paso('activarlas', async () => {
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(3000); anotar('encargados antes', JSON.stringify(await encargado()));
  if (MOTOR === 'chrome') await c.grantPermissions(['notifications'], { origin: URL_APP });
  // Quieta: con la rueda girando, uiautomator nunca encuentra la pantalla lista para leerla.
  if (MOTOR === 'android') await p.evaluate(() => { const e = document.createElement('style'); e.textContent = '*{animation:none!important;transition:none!important}'; document.head.append(e); });
  await tocar(p, 'Activar notificaciones en este celular');
  if (MOTOR === 'android') for (let i = 0; i < 6; i++) { await dormir(2500); captura(`permiso-${i}`); const t = tocarEnElTelefono(/^(Allow|Permitir|Continue|Continuar)$/i); anotar('toqué', t ?? 'nada'); if (!t && i > 1) break; }
  await hasta('quedó anotado', async () => estado()); anotar(estado(), await p.evaluate(() => Notification.permission));
  const e = await encargado(); anotar('encargados', JSON.stringify(e)); if (e.espera || e.instala) throw new Error('el nuevo no entró');
  await p.waitForTimeout(1500); await foto(p, 'perfil-activadas'); const t = await hojear(p); if (/Activar notificaciones en|No pudimos/.test(t)) throw new Error(t);
});
await paso('llega un recordatorio de la Agenda', async () => {
  await evento('Parcial de Física II');
  await hasta('llegó', async () => (await notas()).some((n) => (n.t + n.c).includes('Física II'))); anotar(JSON.stringify(await notas()), envios());
  if (MOTOR === 'android') { adb('shell', 'cmd', 'statusbar', 'expand-notifications'); await dormir(2500); captura('notificacion'); }
});
if (MOTOR === 'android') {
  await paso('tocarla con la página abierta', async () => {
    const t = tocarEnElTelefono(/Física II/); anotar('toqué', t); await p.waitForTimeout(5000); anotar(p.url()); captura('tocada-abierta'); if (!p.url().includes('/agenda')) throw new Error(p.url());
  });
  await paso('con la página cerrada llega y abre la pantalla', async () => {
    await p.goto('about:blank'); await p.close(); adb('shell', 'input', 'keyevent', '3');
    await evento('Final de Química Orgánica');
    await hasta('llegó', async () => /Orgánica/.test(enPantalla()));
    adb('shell', 'cmd', 'statusbar', 'expand-notifications'); await dormir(2500); captura('notificacion-cerrada');
    const espera = navegador.ctx.waitForEvent('page', { timeout: 30000 }).catch(() => null);
    anotar('toqué', tocarEnElTelefono(/Orgánica/)); p = (await espera) ?? navegador.ctx.pages().at(-1); await dormir(9000); anotar(p.url()); captura('tocada-cerrada'); if (!/\/agenda/.test(p.url())) throw new Error(p.url());
    if (/notificacion=/.test(p.url())) throw new Error('quedó en la dirección');
  });
}
await paso('un aviso del CEQ', async () => {
  await admin('/rest/v1/avisos', { titulo: `Atención en enero ${MOTOR}`, cuerpo: 'Atendemos de 8 a 12.', publicado: true, notificar: true });
  await hasta('llegó', async () => (await notas()).some((n) => (n.t + n.c).includes(`enero ${MOTOR}`))); anotar(JSON.stringify(await notas()));
});
await paso('con los recordatorios apagados no llega', async () => {
  await admin(`/rest/v1/perfiles?id=eq.${u.id}`, { notif_recordatorios: false }, 'PATCH'); await evento('No tiene que llegar'); await dormir(100000);
  if ((await notas()).some((n) => (n.t + n.c).includes('No tiene'))) throw new Error('llegó'); await admin(`/rest/v1/perfiles?id=eq.${u.id}`, { notif_recordatorios: true }, 'PATCH');
});
await paso('con la app de Android en la misma cuenta no se repiten', async () => {
  sql(`insert into dispositivos (token, usuario_id, plataforma) values ('ExponentPushToken[prueba-${MOTOR}]', '${u.id}', 'android')`);
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(4000); await p.getByText('Avisos del CEQ').first().scrollIntoViewIfNeeded(); await foto(p, 'perfil-por-la-app'); if (!/ya te llegan por la app/.test(await hojear(p))) throw new Error((await hojear(p)).slice(0, 900));
  sql(`delete from dispositivos where usuario_id='${u.id}'`);
});
await paso('cambiar la contraseña, sin recargar, y sigue llegando', async () => {
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(4000); await p.evaluate(() => { window.__misma = true; });
  const cual = () => sql(`select string_agg(sesion::text, ',') from navegadores where usuario_id='${u.id}'`); const antes = cual();
  await tocar(p, /^Cambiar contraseña/); await p.waitForTimeout(2000);
  await p.getByLabel('Contraseña actual').fill(clave); clave = 'clave-inventada-4'; await p.getByLabel('Contraseña nueva', { exact: true }).fill(clave); await p.getByLabel(/^(Repetí|Repetir|Verificar)/).fill(clave);
  await p.getByRole('button', { name: /^Guardar/ }).last().tap(); await p.getByText('¡Listo!').waitFor({ timeout: 20000 });
  await dormir(40000); const despues = cual(); anotar('sesión de antes', antes.slice(0, 8), 'ahora', despues.slice(0, 8) || 'ninguna', 'abiertas', sql(`select count(*) from auth.sessions where user_id='${u.id}'`)); if (!despues || despues === antes) throw new Error('no se anotó de nuevo');
  await evento('Con la contraseña nueva'); await hasta('llegó', async () => (await notas()).some((n) => (n.t + n.c).includes('contraseña nueva'))); if (!(await p.evaluate(() => window.__misma))) throw new Error('se recargó');
});
await paso('salir en la app corta también las de la página', async () => {
  sql(`insert into dispositivos (token, usuario_id, plataforma) values ('ExponentPushToken[salir-${MOTOR}]', '${u.id}', 'android')`);
  const s = await admin('/auth/v1/token?grant_type=password', { email: correo, password: clave });
  sql(`delete from dispositivos where usuario_id='${u.id}'`);
  await admin('/auth/v1/logout?scope=global', undefined, 'POST', { Authorization: `Bearer ${s.access_token}` });
  anotar('sesiones', sql(`select count(*) from auth.sessions where user_id='${u.id}'`)); await evento('Después de salir en la app');
  await dormir(110000); if ((await notas()).some((n) => (n.t + n.c).includes('Después de salir'))) throw new Error('llegó'); if (estado()) throw new Error('sigue anotado');
  if (MOTOR === 'android' && /Después de salir/.test(enPantalla())) throw new Error('llegó al teléfono');
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(6000); const t = await hojear(p); const r = await p.evaluate(async () => Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription())); anotar('la página', t.slice(0, 120), 'anotado acá', r); if (/Iniciar sesión/.test(t) && r) throw new Error('la página no se soltó');
  await p.evaluate(() => localStorage.clear()); await entrar(); await hasta('quedó anotado de nuevo', async () => estado());
});
await paso('al cerrar sesión se da de baja', async () => {
  await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(2500); await tocar(p, 'Cerrar sesión'); await p.waitForTimeout(1200); await p.getByRole('button', { name: 'Cerrar sesión', exact: true }).last().tap(); await p.waitForTimeout(5000);
  anotar('en la base', estado() || 'nada', 'en el navegador', await p.evaluate(async () => String(Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription())) + ' ' + (await (await navigator.serviceWorker.ready).getNotifications()).length));
  if (estado()) throw new Error('sigue anotado'); if (await p.evaluate(async () => Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription()))) throw new Error('sigue en el navegador');
});
await paso('volver a entrar lo anota solo, sin pedir permiso', async () => { await entrar(); await hasta('quedó anotado', async () => estado()); });
anotar('envíos', envios(), 'errores de la base', sql("select coalesce(string_agg(distinct status_code||' '||left(coalesce(error_msg,''),80), ' | '),'') from net._http_response"));
if (MOTOR === 'chrome') await c.close().catch(() => {});
await terminar();
