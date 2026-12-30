/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { anchoDeslizable, apuntesDe, armarApunte, faltaLaTabla, leerEnlace, MAX_NOTA, sitioDe } from '../apuntes.ts';
import type { ApunteDb } from '../tipos-db.ts';

test('acepta enlaces https, y completa los que se pegan sin https://', () => {
  for (const [escrito, url] of [
    ['https://drive.google.com/drive/folders/1a?usp=sharing', 'https://drive.google.com/drive/folders/1a?usp=sharing'],
    ['  HTTPS://Classroom.google.com/c/abc  ', 'https://Classroom.google.com/c/abc'],
    ['drive.google.com/x', 'https://drive.google.com/x'],
    ['www.qui.una.py', 'https://www.qui.una.py'],
    ['https://campus.una.py:8443/curso#tema-1', 'https://campus.una.py:8443/curso#tema-1'],
  ]) assert.deepEqual(leerEnlace(escrito), { url });
});

test('rechaza lo que no es una dirección web segura', () => {
  assert.match((leerEnlace('http://drive.google.com') as { error: string }).error, /no es seguro/);
  assert.match((leerEnlace('   ') as { error: string }).error, /Pegá el enlace/);
  for (const malo of ['javascript:alert(1)', 'intent://x.com#Intent;end', 'file:///sdcard/a', 'mailto:a@b.com', 'tel:123', 'data:text/html,x', 'https://google.com@otro.com', 'google.com@otro.com', 'https://', 'https://sinpunto', 'https://.com', 'https://a..com', 'https:\\\\x.com', 'https://x.com\\@otro.com', 'https://x.com/con espacio', 'https://x.com/\njavascript:1', 'hola']) {
    assert.ok('error' in leerEnlace(malo), malo);
  }
  assert.match((leerEnlace(`https://x.com/${'a'.repeat(1995)}`) as { error: string }).error, /demasiado largo/);
});

test('todo enlace que acepta la app también lo acepta la base', () => {
  const dir = join(import.meta.dirname, '..', '..', '..', 'supabase', 'migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.includes('apuntes_por_materia'))!), 'utf8');
  const patron = /url ~ '([^']+)'/.exec(sql)![1].replaceAll('[:space:]', '\\s');
  const base = new RegExp(patron);
  for (const t of ['https://drive.google.com/a?b=c#d', 'www.qui.una.py', 'https://campus.una.py:8443/x', 'HTTPS://A.com', 'a.b?x', 'https://a.com#x']) {
    const r = leerEnlace(t);
    assert.ok('url' in r && base.test(r.url), t);
  }
  assert.ok(!base.test('https://google.com@otro.com') && !base.test('http://a.com'));
});

test('muestra a qué sitio lleva', () => {
  assert.equal(sitioDe('https://www.Drive.google.com:443/x?y'), 'drive.google.com');
  assert.equal(sitioDe('cualquier cosa'), '');
});

test('arma un enlace: sin nombre queda el sitio', () => {
  assert.deepEqual(armarApunte({ tipo: 'enlace', titulo: '', enlace: 'drive.google.com/x', nota: 'no va' }), { datos: { tipo: 'enlace', titulo: 'drive.google.com', url: 'https://drive.google.com/x', texto: null } });
  assert.deepEqual(armarApunte({ tipo: 'enlace', titulo: '  Carpeta   de Drive ', enlace: 'https://a.com', nota: '' }), { datos: { tipo: 'enlace', titulo: 'Carpeta de Drive', url: 'https://a.com', texto: null } });
  assert.equal((armarApunte({ tipo: 'enlace', titulo: 'x', enlace: 'http://a.com', nota: '' }) as { campo: string }).campo, 'contenido');
});

test('arma una nota: pide título y texto, y respeta los renglones', () => {
  assert.deepEqual(armarApunte({ tipo: 'nota', titulo: 'Temas', enlace: 'https://a.com', nota: ' Unidad 4\nUnidad 5 ' }), { datos: { tipo: 'nota', titulo: 'Temas', url: null, texto: 'Unidad 4\nUnidad 5' } });
  assert.equal((armarApunte({ tipo: 'nota', titulo: ' ', enlace: '', nota: 'x' }) as { campo: string }).campo, 'titulo');
  assert.equal((armarApunte({ tipo: 'nota', titulo: 'x', enlace: '', nota: ' ' }) as { campo: string }).campo, 'contenido');
  assert.ok('error' in armarApunte({ tipo: 'nota', titulo: 'x', enlace: '', nota: 'a'.repeat(MAX_NOTA + 1) }));
});

const ap = (id: string, materia_id: string, tipo: 'enlace' | 'nota', dia: number): ApunteDb =>
  ({ id, usuario_id: 'yo', materia_id, tipo, titulo: id, url: null, texto: null, created_at: `2027-03-0${dia}T00:00:00Z`, updated_at: '' });

test('los de cada materia, con los enlaces primero', () => {
  const l = [ap('n1', 'a', 'nota', 1), ap('otra', 'b', 'enlace', 1), ap('e2', 'a', 'enlace', 3), ap('e1', 'a', 'enlace', 2)];
  assert.deepEqual(apuntesDe(l, 'a').map((x) => x.id), ['e1', 'e2', 'n1']);
});

test('reconoce que falta la migración, y no lo confunde con otro error', () => {
  assert.equal(faltaLaTabla({ code: 'PGRST205', message: "Could not find the table 'public.apuntes_materia' in the schema cache" }), true);
  assert.equal(faltaLaTabla({ code: '42P01' }), true);
  assert.equal(faltaLaTabla({ message: 'TypeError: Network request failed' }), false);
  assert.equal(faltaLaTabla({ code: '42501', message: 'permission denied for table apuntes_materia' }), false);
  assert.equal(faltaLaTabla(null), false);
});

test('los apuntes no llegan a Curie: ningún archivo del asistente los lee', () => {
  const src = join(import.meta.dirname, '..', '..');
  const archivos = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /curie|asistente/i.test(f) && /\.tsx?$/.test(f) && !f.includes('__tests__'));
  assert.ok(archivos.length > 8);
  for (const f of archivos) assert.ok(!/apuntes_materia|datos\/apuntes|cargarApuntes|lib\/apuntes/.test(readFileSync(join(src, f), 'utf8')), f);
});

test('la fila de apuntes: con los que entran no se desliza; con más, el que sigue asoma cortado', () => {
  for (const [pantalla, util] of [[320, 288], [360, 328], [393, 361], [411, 379], [600, 568], [800, 768]]) {
    for (const n of [1, 2, 3]) assert.equal(anchoDeslizable(util, 16, 8, n), null);
    const ancho = anchoDeslizable(util, 16, 8, 25)!;
    assert.ok(ancho >= 100, `${pantalla}: ${ancho}`);
    // Lo que se ve del último que asoma, con la fila al principio: ni entero ni una astilla.
    const asoma = ((util + 16) % (ancho + 8)) / ancho;
    assert.ok(asoma > 0.4 && asoma < 0.75, `${pantalla}: asoma ${asoma}`);
  }
  assert.ok(anchoDeslizable(328, 16, 8, 4));
  // En la tablet entran más: con cuatro no hace falta deslizar.
  assert.equal(anchoDeslizable(768, 16, 8, 4), null);
});
