import { readFileSync } from 'node:fs';
import { admin, anotar, enlace, foto, guardado, hojear, nuevo, paso, terminar, tocar, URL_APP, navegador, correos, MOTOR } from './andar.mjs';
const leer = (ruta) => admin(ruta, undefined, 'GET');
const sembrar = async (que, f) => { if (process.argv[2]) return; try { await f(); } catch (e) { anotar('SIN SEMBRAR', que, String(e).slice(0, 300)); } };
const [a] = await leer('/rest/v1/perfiles?nombre=like.Luc*&select=id,plan_id,carrera_id');
const usuarios = (await leer('/auth/v1/admin/users')).users; const b = usuarios.find((u) => u.email === 'marcos@ejemplo.com').id;
const materias = await leer(`/rest/v1/materias?plan_id=eq.${a.plan_id}&select=id,nombre,semestre,tiene_laboratorio&order=semestre,orden`);
const del = (n) => materias.filter((m) => m.semestre === n);
const dia = (n, h = 12) => { const f = new Date(Date.now() + n * 864e5); f.setUTCHours(h, 0, 0, 0); return f.toISOString(); };
await sembrar('materias', () => admin('/rest/v1/materias_estudiante', [
  ...del(1).map((m, i) => ({ usuario_id: a.id, materia_id: m.id, estado: 'aprobada', nota_final: 2 + (i % 4) })),
  ...del(2).slice(0, 5).map((m, i) => ({ usuario_id: a.id, materia_id: m.id, estado: i < 3 ? 'aprobada' : 'firmada', nota_final: i < 3 ? 3 + i % 3 : null })),
  ...del(3).slice(0, 5).map((m) => ({ usuario_id: a.id, materia_id: m.id, estado: 'cursando', nota_final: null })),
], 'POST', { Prefer: 'resolution=merge-duplicates' }));
const cursa = del(3).slice(0, 5);
const hoy = new Date().getDay() || 7;
await sembrar('horario', () => admin('/rest/v1/horario', cursa.flatMap((m, i) => [0, 2].map((k) => ({ usuario_id: a.id, materia_id: m.id, dia_semana: ((hoy - 1 + i + k) % 6) + 1, hora_inicio: `${String(8 + i * 2).padStart(2, '0')}:00`, hora_fin: `${String(9 + i * 2).padStart(2, '0')}:30`, aula: `Aula ${10 + i}`, tipo_clase: null })))));
await sembrar('eventos', () => admin('/rest/v1/eventos', [
  { usuario_id: a.id, materia_id: cursa[0].id, tipo: 'examen', titulo: `Parcial de ${cursa[0].nombre}`, fecha: dia(5), aviso_minutos: 1440 },
  { usuario_id: a.id, materia_id: cursa[1].id, tipo: 'entrega', titulo: 'Informe de laboratorio', fecha: dia(9), aviso_minutos: 1440 },
]));
await sembrar('parciales', () => admin('/rest/v1/evaluaciones', cursa.slice(0, 3).flatMap((m, i) => [1, 2].map((n) => ({ usuario_id: a.id, materia_id: m.id, nombre: `${n}.er parcial`, componente: 'teoria', ponderacion: 50, porcentaje: n === 1 ? 62 + i * 9 : null, rendida: n === 1, orden: n })))));
await sembrar('socio', () => admin('/rest/v1/socios', { usuario_id: a.id, numero_socio: '0123', ci: '1234567', nombre: 'Lucía Benítez', vigente_hasta: '2027-02-28', activo: true }));
await sembrar('avisos', () => admin('/rest/v1/avisos', [{ titulo: 'Semana del estudiante', cuerpo: 'Actividades en el patio central, desde las 14.', publicado: true, notificar: false }, { titulo: 'Horario del CEQ en enero', cuerpo: 'Atendemos de 8 a 12.', publicado: true, notificar: false }]));
await sembrar('perfil B', () => admin(`/rest/v1/perfiles?id=eq.${b}`, { carrera_id: a.carrera_id, plan_id: a.plan_id }, 'PATCH'));
await sembrar('tutoría', async () => {
  const s = await admin('/auth/v1/token?grant_type=password', { email: 'marcos@ejemplo.com', password: 'clave-inventada-2' });
  await admin('/rest/v1/tutorias', { nombre: 'Marcos Ayala', materias: [del(1)[0].nombre], modalidad: 'ambas', whatsapp: '595981000000', descripcion: 'Doy clases de primer año, con ejercicios de parciales anteriores.' }, 'POST', { Authorization: `Bearer ${s.access_token}`, Prefer: 'return=minimal' });
});
// El sembrado puede haber sumado el recorrido: se da por visto.
const estado = JSON.parse(readFileSync('sesion-a.json', 'utf8'));
const oscuro = process.argv[2] === 'oscuro';
const { c, p } = await nuevo('A', { storageState: estado, colorScheme: oscuro ? 'dark' : 'light' });
const ruta = async (r, nombre, espera = 1800) => paso(r, async () => { await p.goto(URL_APP + r); await p.waitForTimeout(espera); await foto(p, nombre + (oscuro ? '-oscuro' : '')); const t = await hojear(p); anotar(r, '=>', t.slice(0, 700)); if (/No pudimos|Algo salió mal/.test(t)) throw new Error('la pantalla dice que falló'); });
await paso('inicio', async () => { await p.goto(URL_APP); await p.waitForTimeout(3500); await foto(p, 'recorrido'); anotar(await hojear(p)); for (const t of ['Saltar', 'Omitir', 'Ahora no']) { const x = p.getByText(t, { exact: true }); if (await x.count()) { await tocar(p, t); break; } } await p.waitForTimeout(1200); await foto(p, 'inicio'); anotar(await hojear(p)); });
await paso('la letra y los íconos cargan', async () => { const l = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map((f) => `${f.family} ${f.status}`); }); anotar(JSON.stringify(l)); if (l.some((x) => x.endsWith('error'))) throw new Error('una letra no cargó'); for (const x of ['Inter_400Regular', 'Inter_700Bold', 'ionicons']) if (!l.some((y) => y.toLowerCase().includes(x.toLowerCase()) && y.endsWith('loaded'))) throw new Error('falta ' + x); });
const rutas = [['/carrera', 'carrera'], ['/firma', 'firma'], ['/agenda', 'agenda'], ['/ceq', 'mas'], [`/materia/${cursa[0].id}`, 'materia'], [`/firma/${cursa[0].id}`, 'firma-materia'], ['/finales-fechas', 'finales'], ['/tutorias', 'tutorias'], ['/asistente', 'curie'], ['/contactos', 'contactos'], ['/tramites', 'tramites'], ['/calendario', 'calendario'], ['/carnet', 'carnet'], ['/perfil', 'perfil'], ['/estadisticas', 'estadisticas'], ['/extracto', 'extracto'], ['/pin', 'pin'], ['/avisos', 'avisos'], ['/calculadora-firma', 'calculadora'], ['/carnet-validar', 'renovar-carnet'], ['/verificar', 'verificar'], ['/admin', 'panel-no-esta']];
for (const [r, n] of oscuro ? rutas.filter(([, n]) => ['carrera', 'agenda', 'materia', 'curie', 'carnet', 'perfil'].includes(n)) : rutas) await ruta(r, n);
const pestana = async (n) => { for (const x of await p.getByRole('tab', { name: n, exact: true }).all()) if (await x.isVisible()) return x.tap(); throw new Error('no está la pestaña ' + n); };
await paso('tocar las pestañas y volver atrás', async () => { await p.goto(URL_APP); await p.waitForTimeout(2500); for (const t of ['Mi carrera', 'Firma', 'Agenda', 'Más', 'Inicio']) { await pestana(t); await p.waitForTimeout(900); } await pestana('Más'); await p.waitForTimeout(900); { const e = p.getByRole('button', { name: /^Avisos/ }); for (const x of await e.all()) if (await x.isVisible()) { await x.tap(); break; } } await p.waitForTimeout(1500); anotar(p.url()); await p.goBack(); await p.waitForTimeout(1200); anotar(p.url()); await foto(p, 'volver'); });
await paso('entrar a una materia y volver', async () => {
  await p.goto(`${URL_APP}/carrera`); await p.waitForTimeout(3000);
  const fila = async () => { for (const x of await p.getByRole('button', { name: new RegExp(cursa[0].nombre) }).all()) if (await x.isVisible()) return x; throw new Error('no está la fila de la materia'); };
  // Se anota lo que se ve en cada cuadro mientras entra.
  await p.evaluate(() => { window.__c = []; const mirar = () => { for (const a of document.getAnimations()) { const e = a.effect?.target; if (e && a.animationName) { const s = getComputedStyle(e); window.__c.push([Math.round(performance.now()), s.opacity, s.transform]); } } window.__q = requestAnimationFrame(mirar); }; mirar(); });
  const x = await fila(); await x.scrollIntoViewIfNeeded(); const largo = await p.evaluate(() => history.length);
  await x.tap(); await x.tap({ timeout: 300, force: true }).catch(() => {}); await p.waitForTimeout(1500);
  const c1 = await p.evaluate(() => { cancelAnimationFrame(window.__q); return { cuadros: window.__c, historia: history.length, quedan: document.getAnimations().length, alto: document.documentElement.scrollHeight, ventana: innerHeight }; });
  anotar(p.url(), 'historia', largo, '=>', c1.historia, 'cuadros', c1.cuadros.length, JSON.stringify(c1.cuadros.filter((_, i) => i % 3 === 0).slice(0, 10)), 'quedan', c1.quedan, 'alto', c1.alto, c1.ventana);
  await foto(p, 'materia-tocada' + (oscuro ? '-oscuro' : '')); const t1 = await hojear(p); anotar(t1.slice(0, 500));
  if (!p.url().includes('/materia/')) throw new Error('no entró'); if (c1.historia !== largo + 1) throw new Error('se abrió dos veces'); if (!c1.cuadros.length) throw new Error('no hubo efecto'); if (!/Parciales y firma/.test(t1)) throw new Error('no dice Parciales y firma');
  await tocar(p, 'Final'); await p.waitForTimeout(900); await foto(p, 'materia-final' + (oscuro ? '-oscuro' : '')); anotar((await hojear(p)).slice(0, 400));
  await tocar(p, 'Parciales y firma'); await p.waitForTimeout(900);
  await p.goBack(); await p.waitForTimeout(1200); anotar(p.url()); await foto(p, 'materia-volver' + (oscuro ? '-oscuro' : '')); if (!p.url().includes('/carrera')) throw new Error('no volvió a Mi carrera');
});
await paso('todas las pantallas se abren enteras', async () => {
  const visible = async (n) => { for (const x of await p.getByRole('button', { name: n }).all()) if (await x.isVisible()) return x; return null; };
  const mal = [];
  for (const [desde, n, ruta] of [['/ceq', /^Tutorías/, '/tutorias'], ['/ceq', /^Avisos/, '/avisos'], ['/ceq', /^Trámites|Ver todos los trámites/, '/tramites'], ['/ceq', /Mostrar mi código QR|Abre el carnet/, '/carnet'], ['/', /perfil/i, '/perfil'], ['/carrera', /estadísticas/i, '/estadisticas'], ['/', /^Calendario/, '/calendario'], ['/', /Curie/, '/asistente']]) {
    await p.goto(URL_APP + desde); await p.waitForTimeout(2800);
    const x = await visible(n); if (!x) { anotar(ruta, 'sin botón a la vista en', desde); mal.push(ruta + ' sin botón'); continue; }
    await x.scrollIntoViewIfNeeded(); const largo = await p.evaluate(() => history.length);
    await p.evaluate(() => { window.__c = []; window.__p = undefined; window.__v = []; window.__t = performance.now(); const mirar = () => { for (const a of document.getAnimations()) { const e = a.effect?.target; if (e && a.animationName) { const s = getComputedStyle(e); if (s.transform !== 'none' || s.opacity !== '1') { (window.__v ??= []).push([Math.round(performance.now()), e.className.includes('r-') ? e.childElementCount : -1, e.innerHTML.length, e.textContent.length, e.innerText.length]); if (!window.__p && e.innerText.length > 60) window.__p = e.innerText.replace(/\s+/g, ' '); window.__c.push([Math.round(performance.now()), Number(s.opacity).toFixed(2), s.transform]); } } } window.__q = requestAnimationFrame(mirar); }; mirar(); });
    await x.tap(); await x.tap({ timeout: 300, force: true }).catch(() => {}); await p.waitForTimeout(1600);
    const r = await p.evaluate(() => { cancelAnimationFrame(window.__q); return { ver: window.__v.slice(0, 8), t: Math.round(window.__t), primero: window.__p, cuadros: window.__c, historia: history.length, sobra: document.documentElement.scrollHeight - innerHeight }; });
    const ok = p.url().includes(ruta) && r.cuadros.length > 0 && r.sobra <= 0 && r.cuadros.every((q) => Number(q[1]) >= 0.4) && (r.primero ?? '').length > 60 && !/Cargando/.test(r.primero);
    anotar(ruta, ok ? 'bien' : 'MAL', p.url(), 'historia +' + (r.historia - largo), 'cuadros', r.cuadros.length, 'dura', r.cuadros.length ? r.cuadros.at(-1)[0] - r.cuadros[0][0] : 0, 'sobra', r.sobra, 't0', r.t, 'ver', JSON.stringify(r.ver), 'al empezar:', (r.primero ?? '').slice(0, 130), JSON.stringify(r.cuadros.slice(0, 3)));
    await foto(p, 'abre' + ruta.replace('/', '-') + (oscuro ? '-oscuro' : ''));
    if (!ok) mal.push(ruta);
    // Un solo Atrás tiene que alcanzar: si se abrió dos veces, sigue ahí. (El largo del historial no sirve: volver y recargar la misma no lo suma.)
    await p.goBack(); await p.waitForTimeout(900);
    if (new URL(p.url()).pathname !== desde) mal.push(`${ruta} no volvió: ${p.url()}`);
  }
  if (mal.length) throw new Error(mal.join(', '));
});
await paso('pregunta a Curie', async () => {
  const q = await nuevo('Curie', { storageState: estado, colorScheme: oscuro ? 'dark' : 'light', serviceWorkers: 'block' });
  await q.p.route('**/functions/v1/preguntar-reglamento', (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { estado: 'ok', modo: 'ia', respuesta: 'Para tener derecho a examen final necesitás el promedio mínimo en los parciales y la asistencia exigida [1].', fuentes: [{ n: 1, titulo: 'Régimen Académico FCQ', url: 'https://www.qui.una.py/', texto: 'Habilitación a examen final, Art. 43.' }] } })));
  await q.p.goto(URL_APP); await q.p.waitForTimeout(3500); await tocar(q.p, 'Saltar'); await q.p.waitForTimeout(1000); await q.p.goto(`${URL_APP}/asistente`); await q.p.waitForTimeout(2500); await q.p.getByRole('textbox').first().fill('¿Qué necesito para el examen final?'); await q.p.keyboard.press('Enter'); await q.p.waitForTimeout(4000); await foto(q.p, 'curie-respuesta' + (oscuro ? '-oscuro' : '')); anotar((await hojear(q.p)).slice(0, 600)); await q.c.close();
});
if (!oscuro) {
  await paso('sin internet', async () => { await p.goto(URL_APP); await p.waitForTimeout(3000); anotar('controla el encargado:', await p.evaluate(() => Boolean(navigator.serviceWorker?.controller))); await c.setOffline(true); await p.goto(`${URL_APP}/agenda`).catch((e) => anotar('sin red: ' + String(e).slice(0, 120))); await p.waitForTimeout(2500); await foto(p, 'sin-internet'); anotar(await hojear(p)); await p.goto(`${URL_APP}/materia/${cursa[0].id}`).catch(() => {}); await p.waitForTimeout(12000); await foto(p, 'sin-internet-materia'); anotar(await hojear(p)); });
  await c.setOffline(false);
  await paso('cerrar sesión no deja nada', async () => { await p.goto(`${URL_APP}/perfil`); await p.waitForTimeout(2000); await tocar(p, 'Cerrar sesión'); await p.waitForTimeout(1200); await foto(p, 'cerrar-sesion'); const si = p.getByRole('button', { name: 'Cerrar sesión', exact: true }); if (await si.count()) await si.last().tap().catch(() => {}); await p.waitForTimeout(3000); await foto(p, 'cerrada'); anotar('quedó', JSON.stringify(await guardado(p)), await p.evaluate(async () => JSON.stringify(await caches.keys()))); });
  await paso('entra otra cuenta y no ve nada de la anterior', async () => { await p.goto(URL_APP); await p.waitForTimeout(2500); await tocar(p, 'Iniciar sesión'); await p.waitForTimeout(1500); await p.getByLabel('Correo').fill('marcos@ejemplo.com'); await p.getByLabel('Contraseña', { exact: true }).fill('clave-inventada-2'); await tocar(p, 'Entrar'); await p.waitForTimeout(5000); await foto(p, 'otra-cuenta'); const t = await hojear(p); anotar(t); if (/Lucía|Informe de laboratorio/.test(t + await p.content())) throw new Error('se ve algo de la cuenta anterior'); });
  if (MOTOR !== 'android') await paso('recuperar la contraseña con el código copiado', async () => {
    const x = await nuevo('recuperar'); await x.p.goto(URL_APP); await x.p.waitForTimeout(2500); await tocar(x.p, 'Iniciar sesión'); await x.p.waitForTimeout(1500); await x.p.getByLabel('Correo').fill('lucia@ejemplo.com'); await tocar(x.p, '¿Olvidaste tu contraseña?'); await x.p.waitForTimeout(1200); await foto(x.p, 'recuperar');
    const antes = (await correos('lucia@ejemplo.com')).length; await tocar(x.p, 'Enviar enlace'); const e = await enlace('lucia@ejemplo.com', antes); await x.p.waitForTimeout(1500); await foto(x.p, 'recuperar-pedido');
    const g = await nuevo('Gmail'); await g.p.goto(e); await g.p.waitForTimeout(3000); await foto(g.p, 'recuperar-codigo'); const codigo = /[0-9a-f]{8}-[0-9a-f-]{27}(\.[\w-]+)?/.exec(await g.p.locator('body').innerText())?.[0]; if (!codigo) throw new Error('no muestra el código: ' + await hojear(g.p));
    await x.p.getByLabel(/pegalo acá/).fill(codigo); await tocar(x.p, 'Seguir'); await x.p.waitForTimeout(3000); await foto(x.p, 'recuperar-nueva'); anotar(await hojear(x.p));
  });
}
await terminar();
