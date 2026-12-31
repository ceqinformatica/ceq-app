import { anotar, foto, guardado, hojear, navegador, nuevo, paso, terminar, tocar, URL_APP } from './andar.mjs';
const entrar = async (p, tocarlo = tocar) => { await p.goto(URL_APP); await p.waitForTimeout(3000); await tocarlo(p, 'Iniciar sesión'); await p.waitForTimeout(1500); await p.getByLabel('Correo').fill('marcos@ejemplo.com'); await p.getByLabel('Contraseña', { exact: true }).fill('clave-inventada-2'); };
const clic = async (p, t) => { for (const x of await p.getByRole('button', { name: t, exact: true }).all()) if (await x.isVisible()) return x.click(); throw new Error('no está ' + t); };
const sinSesion = async (p) => { await p.goto(URL_APP); await p.waitForTimeout(3000); const t = await hojear(p); if (!/Iniciar sesión/.test(t)) throw new Error('sigue abierta: ' + t.slice(0, 200)); };
const c = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-PY' });
await paso('computadora: la sesión vive en la pestaña', async () => {
  const p = await c.newPage(); await entrar(p, clic); await foto(p, 'compu-entrar'); await clic(p, 'Entrar'); await p.waitForTimeout(5000); await foto(p, 'compu-inicio');
  const g = await guardado(p); anotar(JSON.stringify(g)); if (g.local.some((k) => /auth-token$|cache/.test(k))) throw new Error('quedó en localStorage');
  await p.reload(); await p.waitForTimeout(3000); if (/Iniciar sesión/.test(await hojear(p))) throw new Error('recargar la cierra');
  const otra = await c.newPage(); await sinSesion(otra); await otra.close(); await p.waitForTimeout(500); if (/Iniciar sesión/.test(await hojear(p))) throw new Error('la otra pestaña cerró esta');
  await p.close(); const n = await c.newPage(); await sinSesion(n); anotar('después de cerrar', JSON.stringify(await guardado(n))); await n.close();
});
await paso('computadora: mantener la sesión', async () => {
  const p = await c.newPage(); await entrar(p, clic); await p.getByRole('checkbox').click(); await foto(p, 'compu-mantener'); await clic(p, 'Entrar'); await p.waitForTimeout(5000); await p.close();
  const n = await c.newPage(); await n.goto(URL_APP); await n.waitForTimeout(3500); if (/Iniciar sesión/.test(await hojear(n))) throw new Error('no se mantuvo');
  // En dos pestañas a la vez: salir en una la cierra en la otra, porque comparten la sesión.
  const m = await c.newPage(); await m.goto(URL_APP); await m.waitForTimeout(3500); await clic(m, 'Saltar').catch(() => {}); await m.waitForTimeout(1000); await m.goto(`${URL_APP}/perfil`); await m.waitForTimeout(3000); for (const x of await m.getByRole('button', { name: 'Saltar' }).all()) await x.click().catch(() => {}); await m.waitForTimeout(1500); await foto(m, 'compu-perfil'); await clic(m, 'Cerrar sesión'); await m.waitForTimeout(1000); await m.getByRole('button', { name: 'Cerrar sesión', exact: true }).last().click(); await m.waitForTimeout(3000);
  anotar('quedó', JSON.stringify(await guardado(m))); await n.reload(); await n.waitForTimeout(3000); if (!/Iniciar sesión/.test(await hojear(n))) throw new Error('la otra sigue abierta');
});
await paso('computadora: salir de la temporal no toca la que se pidió mantener', async () => {
  const b = await c.newPage(); await entrar(b, clic); await b.getByLabel('Correo').fill('eva@ejemplo.com'); await clic(b, 'Entrar'); await b.waitForTimeout(5000);
  const a = await c.newPage(); await entrar(a, clic); await a.getByRole('checkbox').click(); await clic(a, 'Entrar'); await a.waitForTimeout(5000); anotar('temporal', JSON.stringify(await guardado(b)), 'mantenida', JSON.stringify(await guardado(a)));
  if (!(await guardado(b)).sesion.some((k) => /auth-token$/.test(k)) || !(await guardado(a)).local.some((k) => /auth-token$/.test(k))) throw new Error('no quedaron como hacía falta');
  await b.evaluate(() => { for (const x of document.querySelectorAll('[role=button]')) if (x.innerText.trim() === 'Saltar') x.click(); });
  // Eva no eligió carrera: se sale desde ahí.
  await b.waitForTimeout(800); await foto(b, 'compu-temporal'); await clic(b, 'Cerrar sesión'); await b.waitForTimeout(1200); for (const x of (await b.getByRole('button', { name: 'Cerrar sesión', exact: true }).all()).reverse()) if (await x.isVisible()) { await x.click().catch(() => {}); break; }
  await b.waitForTimeout(3000); if (!/Iniciar sesión/.test(await hojear(b))) throw new Error('la temporal no salió: ' + (await hojear(b)).slice(0, 200));
  await a.reload(); await a.waitForTimeout(3500); if (/Iniciar sesión/.test(await hojear(a))) throw new Error('le cerró la sesión a la otra');
  // Una pestaña dormida que se perdió el aviso: la sesión guardada ya no está y al volver a verla se da cuenta.
  await a.evaluate(() => { for (const k of Object.keys(localStorage)) if (/auth-token$/.test(k)) localStorage.removeItem(k); });
  await a.waitForTimeout(500); if (/Iniciar sesión/.test(await hojear(a))) throw new Error('se fue sola antes de tiempo');
  await a.evaluate(() => window.dispatchEvent(new Event('focus'))); await a.waitForTimeout(3500); if (!/Iniciar sesión/.test(await hojear(a))) throw new Error('la pestaña dormida sigue mostrando la cuenta');
  await b.close(); await a.close();
});
await c.close();
const { p } = await nuevo('PIN');
const teclear = async (n) => { for (const d of n) await tocar(p, d); };
await paso('PIN: crear, recargar, equivocarse, entrar', async () => {
  await entrar(p); await tocar(p, 'Entrar'); await p.waitForTimeout(5000); await tocar(p, 'Saltar').catch(() => {}); await p.goto(`${URL_APP}/pin`); await p.waitForTimeout(2500);
  const listo = async () => { for (const x of await p.getByRole('button', { name: /listo|confirmar|seguir|aceptar|guardar|✓/i }).all()) if (await x.isVisible()) return x.tap(); anotar('botones', JSON.stringify(await p.getByRole('button').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label') ?? x.innerText)))); throw new Error('sin botón'); };
  await teclear('2468'); await listo(); await p.waitForTimeout(1500); await foto(p, 'pin-repetir'); await teclear('2468'); await p.waitForTimeout(2500); await foto(p, 'pin-listo');
  await p.goto(URL_APP); await p.waitForTimeout(3000); await foto(p, 'bloqueo'); anotar(await hojear(p));
  await teclear('1357'); await listo().catch(() => {}); await p.waitForTimeout(1500); await foto(p, 'pin-mal');
  await tocar(p, 'Cerrar sesión'); await p.waitForTimeout(3000); anotar('salir desde el bloqueo', JSON.stringify(await guardado(p)));
  await entrar(p); await tocar(p, 'Entrar'); await p.waitForTimeout(5000); await foto(p, 'vuelve-a-pedir-pin'); const t = await hojear(p); anotar(t); if (!/PIN/.test(t)) throw new Error('entró sin PIN');
  await teclear('2468'); await listo().catch(() => {}); await p.waitForTimeout(3000); await foto(p, 'desbloqueada'); anotar(await hojear(p));
});
await terminar();
