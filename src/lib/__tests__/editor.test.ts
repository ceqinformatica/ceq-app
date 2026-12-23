import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajustesLimpios, erroresDelBorrador, filasDeBorrador, partesCambiadas, PASOS_ORIGINALES, valoresAGuardar, type Borrador } from '../editor-borrador.ts';
import { elementoDeTexto, esMensajeAPrevia, esMensajeDePrevia, esVistaPrevia, indiceEditable, indiceVisible, ORIGEN_MENSAJE, valoresDeTextos } from '../editor-previa.ts';
import { aEditable, aPasoRecorrido, leerRecorridoPropio, moverPaso, normalizarPaso, pasoEnBlanco, validarPasoEditable } from '../recorrido-editable.ts';
import { fijarTextos, pasosDelRecorrido, pasosRecorrido, versionRecorrido } from '../textos-app.ts';
import { PASOS_RECORRIDO, VERSION_RECORRIDO, posicionVentana } from '../recorrido.ts';
import { huecoCircular, medirObjetivo, registrarObjetivo } from '../objetivos-recorrido.ts';

const vacio = { apagadas: [], textos: {}, redes: [], orden: [] };
const borrador = (cambios: Partial<Borrador> = {}): Borrador => ({ ajustes: vacio, pasos: [...PASOS_ORIGINALES], versionPublicada: VERSION_RECORRIDO, verDeNuevo: false, ...cambios });

test('un borrador sin cambios no guarda nada y se parece al publicado', () => {
  const b = borrador();
  assert.deepEqual(valoresAGuardar(b), { ajustes: null, recorrido: null });
  assert.deepEqual(filasDeBorrador(b), []);
  assert.deepEqual(partesCambiadas(b, borrador()), []);
});

test('un texto igual al original no cuenta como cambio y uno distinto sí', () => {
  const igualAlOriginal = borrador({ ajustes: { ...vacio, textos: { 'ceq.servicios': 'Servicios' } } });
  assert.deepEqual(valoresAGuardar(igualAlOriginal).ajustes, null);
  const distinto = borrador({ ajustes: { ...vacio, textos: { 'ceq.servicios': '  Trámites y más ' } } });
  assert.deepEqual(valoresAGuardar(distinto).ajustes?.textos, { 'ceq.servicios': 'Trámites y más' });
  assert.deepEqual(partesCambiadas(distinto, borrador()), ['Textos y títulos']);
});

test('lo escrito a medias frena la publicación pero no rompe la vista previa', () => {
  const largo = 'x'.repeat(200);
  const b = borrador({ ajustes: { ...vacio, textos: { 'ceq.servicios': largo }, redes: [{ etiqueta: 'IG', enlace: 'http://malo' }] } });
  const errores = erroresDelBorrador(b);
  assert.equal(errores.length, 2);
  assert.deepEqual(ajustesLimpios(b.ajustes).textos, {});
  assert.deepEqual(ajustesLimpios(b.ajustes).redes, []);
});

test('el recorrido sin tocar es el original; con cambios se guarda completo', () => {
  const pasos = PASOS_ORIGINALES.map((p, i) => (i === 1 ? { ...p, titulo: 'Tu inicio' } : p));
  const v = valoresAGuardar(borrador({ pasos }));
  assert.equal(v.recorrido?.pasos[1].titulo, 'Tu inicio');
  assert.equal(v.recorrido?.version, VERSION_RECORRIDO);
  assert.deepEqual(partesCambiadas(borrador({ pasos }), borrador()), ['Recorrido']);
});

test('"que todos lo vean de nuevo" sube la versión por encima de la publicada', () => {
  const v = valoresAGuardar(borrador({ verDeNuevo: true }));
  assert.equal(v.recorrido?.version, VERSION_RECORRIDO + 1);
  assert.equal(v.recorrido?.pasos.length, PASOS_ORIGINALES.length);
});

test('un paso con título vacío o ícono inventado se rechaza', () => {
  const ok = pasoEnBlanco([]);
  assert.ok('paso' in validarPasoEditable(ok));
  assert.ok('error' in validarPasoEditable({ ...ok, titulo: '  ' }));
  assert.ok('error' in validarPasoEditable({ ...ok, icono: 'rocket' as never }));
  assert.ok('error' in validarPasoEditable({ ...ok, id: 'Mal Id' }));
  assert.ok('error' in validarPasoEditable({ ...ok, texto: 'x'.repeat(501) }));
});

test('encerrar una pestaña sin pantalla se corrige, y los íconos de arriba abren Inicio', () => {
  const base = pasoEnBlanco([]);
  assert.equal(normalizarPaso({ ...base, resalta: 'pestana', pantalla: null }).resalta, 'nada');
  const curie = normalizarPaso({ ...base, resalta: 'curie', pantalla: null });
  assert.equal(curie.pantalla, 0);
  assert.equal(aPasoRecorrido(curie).objetivo, 'curie');
  assert.equal(aPasoRecorrido(curie).ruta, '/');
  const pestana = aPasoRecorrido(normalizarPaso({ ...base, resalta: 'pestana', pantalla: 3, forma: 'circulo' }));
  assert.equal(pestana.pestana, 3);
  assert.equal(pestana.ruta, '/agenda');
  assert.equal(pestana.forma, undefined);
});

test('los pasos originales vuelven igual tras editarlos y convertirlos', () => {
  const idas = PASOS_RECORRIDO.map((p) => aPasoRecorrido(aEditable(p)));
  for (const [i, p] of PASOS_RECORRIDO.entries()) {
    assert.equal(idas[i].id, p.id);
    assert.equal(idas[i].pestana, p.pestana);
    assert.equal(idas[i].ruta, p.ruta);
  }
});

test('leer lo guardado: descarta pasos rotos y repetidos, y sin pasos válidos no hay recorrido propio', () => {
  const ok = pasoEnBlanco([]);
  assert.equal(leerRecorridoPropio(null), null);
  assert.equal(leerRecorridoPropio({ pasos: [{ nada: 1 }] }), null);
  const r = leerRecorridoPropio({ pasos: [ok, ok, { ...ok, id: 'otro', titulo: '' }, { ...ok, id: 'b' }], version: 7 });
  assert.deepEqual(r?.pasos.map((p) => p.id), [ok.id, 'b']);
  assert.equal(r?.version, 7);
});

test('la app usa el recorrido propio y su versión cuando está guardado', () => {
  fijarTextos([]);
  assert.equal(pasosRecorrido().length, PASOS_RECORRIDO.length);
  assert.equal(versionRecorrido(), VERSION_RECORRIDO);
  const paso = { ...pasoEnBlanco([]), id: 'unico', resalta: 'perfil' as const, pantalla: 0 };
  fijarTextos([{ clave: 'recorrido_pasos', valor: { pasos: [paso], version: 5 } }]);
  assert.equal(pasosRecorrido().length, 1);
  assert.equal(pasosRecorrido()[0].objetivo, 'perfil');
  assert.equal(versionRecorrido(), 5);
  fijarTextos([]);
  assert.equal(pasosRecorrido().length, PASOS_RECORRIDO.length);
});

test('mover pasos', () => {
  assert.deepEqual(moverPaso([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.equal(moverPaso([1, 2, 3], 0, -1), null);
  assert.equal(moverPaso([1, 2, 3], 2, 1), null);
});

test('mensajes: solo los del editor y bien formados', () => {
  const o = ORIGEN_MENSAJE;
  assert.ok(esMensajeAPrevia({ origen: o, tipo: 'borrador', filas: [{ clave: 'ajustes', valor: {} }] }));
  assert.ok(esMensajeAPrevia({ origen: o, tipo: 'ir', ruta: '/ceq' }));
  assert.ok(!esMensajeAPrevia({ origen: o, tipo: 'ir', ruta: 'https://malo.com' }));
  assert.ok(!esMensajeAPrevia({ origen: o, tipo: 'ir', ruta: '/admin' }));
  assert.ok(!esMensajeAPrevia({ origen: 'otro', tipo: 'tema', oscuro: true }));
  assert.ok(esMensajeAPrevia({ origen: o, tipo: 'recorrido', paso: null }));
  assert.ok(!esMensajeAPrevia({ origen: o, tipo: 'recorrido', paso: 1.5 }));
  assert.ok(esMensajeDePrevia({ origen: o, tipo: 'toque', texto: 'Hola', ruta: '/' }));
  assert.ok(!esMensajeDePrevia({ origen: o, tipo: 'toque', texto: 5, ruta: '/' }));
});

test('la vista previa solo se activa dentro de un marco y con ?editor=1', () => {
  assert.equal(esVistaPrevia('?editor=1', true), true);
  assert.equal(esVistaPrevia('?editor=1', false), false);
  assert.equal(esVistaPrevia('', true), false);
  assert.equal(esVistaPrevia('?editor=2', true), false);
});

test('tocar un texto en la vista previa: título de la app, pestaña o paso del recorrido', () => {
  const valores = valoresDeTextos({ textos: { 'ceq.avisos': 'Novedades' } });
  const pasos = [{ titulo: 'Hola', texto: 'Un texto largo del paso' }];
  assert.deepEqual(elementoDeTexto('Novedades', '/ceq', valores, pasos, null), { tipo: 'texto', id: 'ceq.avisos' });
  assert.deepEqual(elementoDeTexto('Avisos del CEQ', '/', valores, pasos, null), { tipo: 'texto', id: 'inicio.avisos' });
  assert.deepEqual(elementoDeTexto('Agenda', '/', valores, pasos, null), { tipo: 'pestana', id: 'pestana.agenda' });
  assert.deepEqual(elementoDeTexto('  Hola ', '/', valores, pasos, 0), { tipo: 'paso', indice: 0 });
  assert.equal(elementoDeTexto('Hola', '/', valores, pasos, null), null);
  assert.equal(elementoDeTexto('', '/', valores, pasos, null), null);
});

test('índices del recorrido sin el paso de Curie cuando el asistente está apagado', () => {
  const lista = [{ id: 'a' }, { id: 'curie' }, { id: 'b' }];
  assert.equal(indiceVisible(lista, 2, true), 2);
  assert.equal(indiceVisible(lista, 2, false), 1);
  assert.equal(indiceVisible(lista, 1, false), null);
  assert.equal(indiceEditable(lista, 1, false), 2);
  assert.equal(indiceEditable(lista, 5, true), null);
});

test('objetivos del recorrido: se miden y el círculo los rodea con aire', async () => {
  assert.equal(await medirObjetivo('inexistente'), null);
  const baja = registrarObjetivo('curie', async () => ({ x: 100, y: 20, ancho: 48, alto: 48 }));
  assert.deepEqual(await medirObjetivo('curie'), { x: 100, y: 20, ancho: 48, alto: 48 });
  baja();
  assert.equal(await medirObjetivo('curie'), null);
  const c = huecoCircular({ x: 100, y: 20, ancho: 48, alto: 40 }, 4);
  assert.equal(c.ancho, 56);
  assert.equal(c.x + c.ancho / 2, 124);
  assert.equal(c.y + c.alto / 2, 40);
});

test('la ventanita va debajo de lo resaltado arriba', () => {
  const zona = { x: 300, y: 20, ancho: 40, alto: 40 };
  const p = posicionVentana(zona, 390, 844, { barraLateral: false, altoVentana: 200, arriba: 0, debajo: true });
  assert.ok(p.y >= zona.y + zona.alto);
  assert.equal(p.flecha?.lado, 'arriba');
});

test('sin ningún paso visible la app usa los originales (no se cae)', () => {
  const solo = { ...pasoEnBlanco([]), id: 'solo', resalta: 'curie' as const, pantalla: 0 };
  fijarTextos([{ clave: 'recorrido_pasos', valor: { pasos: [solo], version: 2 } }]);
  assert.equal(pasosDelRecorrido(true).length, 1);
  // Con el asistente apagado el único paso (que encierra a Curie) no se ve: se usan los originales.
  assert.equal(pasosDelRecorrido(false).length, pasosDelRecorrido(false).filter((p) => p.objetivo !== 'curie').length);
  assert.ok(pasosDelRecorrido(false).length >= 1);
  assert.ok(pasosDelRecorrido(false).every((p) => p.id !== 'solo'));
  fijarTextos([]);
});

test('el editor no deja publicar un recorrido que quedaría vacío sin Curie', () => {
  const solo = { ...pasoEnBlanco([]), id: 'solo', resalta: 'curie' as const, pantalla: 0 };
  const b = borrador({ pasos: [solo], ajustes: { ...vacio, apagadas: ['asistente'] } });
  assert.ok(erroresDelBorrador(b).some((e) => e.includes('ningún paso')));
  assert.deepEqual(erroresDelBorrador(borrador({ pasos: [solo] })), []);
});

test('volver a los pasos originales no hace retroceder la versión ya publicada', () => {
  const v = valoresAGuardar(borrador({ versionPublicada: 4 }));
  assert.equal(v.recorrido?.version, 4);
  assert.equal(valoresAGuardar(borrador({ versionPublicada: VERSION_RECORRIDO })).recorrido, null);
});

test('objetivos: con varias cabeceras montadas se elige la que está dentro de la ventana', async () => {
  const fuera = registrarObjetivo('perfil', async () => ({ x: 1878, y: 20, ancho: 48, alto: 48 }));
  const dentroDe = registrarObjetivo('perfil', async () => ({ x: 300, y: 20, ancho: 48, alto: 48 }));
  const otraFuera = registrarObjetivo('perfil', async () => ({ x: -400, y: 20, ancho: 48, alto: 48 }));
  assert.deepEqual(await medirObjetivo('perfil', { ancho: 390, alto: 844 }), { x: 300, y: 20, ancho: 48, alto: 48 });
  fuera(); dentroDe(); otraFuera();
  assert.equal(await medirObjetivo('perfil', { ancho: 390, alto: 844 }), null);
});
