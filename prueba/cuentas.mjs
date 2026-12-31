import { admin, anotar, enlace, foto, guardado, hojear, nuevo, paso, terminar, tocar, URL_APP, correos } from './andar.mjs';
const { c, p } = await nuevo('A');
await paso('abre el acceso', async () => { await p.goto(URL_APP); await p.getByText('Crear cuenta').first().waitFor(); await p.waitForTimeout(2500); await foto(p, 'acceso'); anotar(await hojear(p)); });
await paso('registro', async () => {
  await tocar(p, 'Crear cuenta'); await p.waitForTimeout(1500);
  await p.getByLabel('Nombre').fill('Lucía'); await p.getByLabel('Apellido').fill('Benítez');
  await p.getByLabel('Correo').fill('lucia@ejemplo.com');
  await p.getByLabel('Contraseña', { exact: true }).fill('clave-inventada-1'); await p.getByLabel('Verificar contraseña').fill('clave-inventada-1');
  await foto(p, 'registro'); await tocar(p, 'Crear cuenta'); await p.waitForTimeout(3000); await foto(p, 'registro-listo'); anotar(await hojear(p));
});
await paso('confirmar en otro navegador (como Gmail)', async () => {
  const otro = await nuevo('Gmail'); await otro.p.goto(await enlace('lucia@ejemplo.com')); await otro.p.waitForTimeout(3500); await foto(otro.p, 'correo-en-otro-navegador'); anotar(otro.p.url().replace(/code=[^&]+/, 'code=X'), await hojear(otro.p)); await otro.c.close();
});
await paso('entrar', async () => {
  await p.goto(URL_APP); await p.waitForTimeout(2500); await tocar(p, 'Iniciar sesión'); await p.waitForTimeout(1500);
  await p.getByLabel('Correo').fill('lucia@ejemplo.com'); await p.getByLabel('Contraseña', { exact: true }).fill('clave-inventada-1'); await foto(p, 'entrar');
  await tocar(p, 'Entrar'); await p.waitForTimeout(3500); await foto(p, 'primeros-datos'); anotar(await hojear(p));
});
await paso('primeros datos', async () => {
  await tocar(p, 'Seguir'); await p.waitForTimeout(1500); await tocar(p, 'Ingeniería Química', false); await p.waitForTimeout(1500); await foto(p, 'carrera'); anotar(await hojear(p));
  await tocar(p, 'Seguir'); await p.waitForTimeout(1500); await foto(p, 'otra-carrera'); await tocar(p, 'No, empezar'); await p.waitForTimeout(5000); await foto(p, 'entrada'); anotar(await hojear(p));
});
anotar('guardado', JSON.stringify(await guardado(p)));
await c.storageState({ path: 'sesion-a.json' });
await paso('cuenta B', async () => {
  await admin('/auth/v1/admin/users', { email: 'eva@ejemplo.com', password: 'clave-inventada-2', email_confirm: true, user_metadata: { nombre: 'Eva Ríos' } });
  const b = await admin('/auth/v1/admin/users', { email: 'marcos@ejemplo.com', password: 'clave-inventada-2', email_confirm: true, user_metadata: { nombre: 'Marcos Ayala' } });
  anotar('B', b.id.length);
});
await terminar();
