// El editor del panel tiene que seguir igual: entra el administrador, y un estudiante no.
import { admin, anotar, foto, hojear, navegador, paso, terminar } from './andar.mjs';
const URL_E = 'http://localhost:8082';
const nuevoUsuario = async (email, rol) => { const u = await admin('/auth/v1/admin/users', { email, password: 'clave-inventada-3', email_confirm: true, user_metadata: { nombre: 'Prueba' } }); return u.id; };
const clic = async (p, t) => { for (const x of await p.getByRole('button', { name: t, exact: true }).all()) if (await x.isVisible()) return x.click(); throw new Error('no está ' + t); };
const probar = async (quien, email, esperado) => paso(`editor: ${quien}`, async () => {
  const c = await navegador.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-PY' }); const p = await c.newPage(); p.on('pageerror', (e) => anotar('EXCEPCIÓN', String(e).slice(0, 300)));
  await p.goto(URL_E); await p.waitForTimeout(4000); const antes = await hojear(p); if (/Mantener la sesión|Tenerla como app/.test(antes)) throw new Error('tiene cosas de la versión de estudiantes');
  await clic(p, 'Iniciar sesión'); await p.waitForTimeout(1500); if (await p.getByRole('checkbox').count()) throw new Error('tiene la casilla de mantener la sesión');
  await p.getByLabel('Correo').fill(email); await p.getByLabel('Contraseña', { exact: true }).fill('clave-inventada-3'); await clic(p, 'Entrar'); await p.waitForTimeout(6000); await foto(p, `editor-${quien}`);
  const t = await hojear(p); anotar(p.url(), t.slice(0, 400)); if (!esperado.test(t)) throw new Error('no se ve lo esperado');
  anotar(await p.evaluate(async () => JSON.stringify({ sesion: Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length, encargados: (await navigator.serviceWorker.getRegistrations()).length, manifiesto: !!document.querySelector('link[rel=manifest]') }))); await c.close();
});
await nuevoUsuario('alumno@ejemplo.com'); await nuevoUsuario('jefa@ejemplo.com');
const { execFileSync } = await import('node:child_process');
execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-c', "set session_replication_role = replica; update public.perfiles set rol = 'admin' where id = (select id from auth.users where email = 'jefa@ejemplo.com')"], { env: { ...process.env, PGPASSWORD: 'postgres' }, stdio: 'inherit' });
await probar('estudiante', 'alumno@ejemplo.com', /para el equipo del CEQ/);
await probar('administrador', 'jefa@ejemplo.com', /editor|Textos|Deshacer|administrador/i);
await terminar();
