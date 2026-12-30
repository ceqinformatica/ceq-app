/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUIA_TRAMITES_FCQ } from '../../datos/guia-tramites-fcq.ts';
import { aFormulario, agruparPorCategoria, esHttps, CATEGORIAS_TRAMITE, filtrarTramites, lineas, mencionaPeriodoSinDia, normalizar, PALABRAS_DE_ESTUDIANTE, plazoVencido, sqlSemilla, validarTramite } from '../tramites.ts';

const migracion = readFileSync(new URL('../../../supabase/migrations/20261122190000_guia_tramites.sql', import.meta.url), 'utf8');

// La migración ya aplicada no se regenera (la guarda no la deja volver a correr y
// terminaría en "on conflict do nothing"): los trámites nuevos van en una
// migración nueva con node scripts/seed-tramites.ts AAAAMMDDhhmmss_descripcion.
test('la migración de la guía conserva su guarda y solo agrega lo que falta', () => {
  assert.ok(migracion.includes('-- control-migracion'));
  assert.match(sqlSemilla(GUIA_TRAMITES_FCQ), /on conflict \(clave\) do nothing;$/);
});

test('la guía inicial es coherente', () => {
  const claves = GUIA_TRAMITES_FCQ.map((t) => t.clave);
  assert.equal(new Set(claves).size, claves.length, 'claves repetidas');
  for (const t of GUIA_TRAMITES_FCQ) {
    assert.match(t.clave ?? '', /^[a-z0-9-]+$/, `clave inválida en ${t.nombre}`);
    assert.ok((CATEGORIAS_TRAMITE as readonly string[]).includes(t.categoria), `categoría desconocida en ${t.nombre}`);
    assert.ok(t.pasos.length > 0, `${t.nombre} sin pasos`);
    for (const u of [t.formulario_url, t.fuente_url]) if (u) assert.match(u, /^https:\/\//, `${t.nombre}: ${u}`);
    // Lo que se edita en el panel vuelve igual al guardarlo.
    const r = validarTramite(aFormulario(t), t.clave);
    assert.ok('tramite' in r, `${t.nombre}: ${'error' in r ? r.error : ''}`);
    if ('tramite' in r) assert.deepEqual(r.tramite, t);
  }
});

test('busca sin tildes ni mayúsculas y por varias palabras', () => {
  assert.equal(normalizar('  Inscripción '), 'inscripcion');
  const nombres = (q: string, c: string | null = null) => filtrarTramites(GUIA_TRAMITES_FCQ, q, c).map((t) => t.clave);
  assert.ok(nombres('inscripcion final').includes('inscripcion-finales'));
  assert.ok(nombres('CERTIFICADO').includes('certificado-estudios'));
  assert.deepEqual(nombres('palabra-que-no-existe'), []);
  assert.ok(nombres('', 'Exámenes').every((c) => GUIA_TRAMITES_FCQ.find((t) => t.clave === c)!.categoria === 'Exámenes'));
  assert.equal(nombres('').length, GUIA_TRAMITES_FCQ.length);
});

test('agrupa en el orden de las categorías', () => {
  const g = agruparPorCategoria([
    { categoria: 'Servicios' }, { categoria: 'Inventada' }, { categoria: 'Exámenes' }, { categoria: 'Servicios' },
  ]);
  assert.deepEqual(g.map((x) => [x.categoria, x.tramites.length]), [['Exámenes', 1], ['Servicios', 2], ['Inventada', 1]]);
});

test('un renglón por paso, sin viñetas ni números', () => {
  assert.deepEqual(lineas('1. Pagar\n\n- Presentar \n• Retirar\n2) Listo'), ['Pagar', 'Presentar', 'Retirar', 'Listo']);
});

test('valida el formulario del panel', () => {
  const base = aFormulario(GUIA_TRAMITES_FCQ[0]);
  assert.deepEqual(validarTramite({ ...base, nombre: 'ab' }), { error: 'Poné un nombre de al menos 3 letras.' });
  assert.ok('error' in validarTramite({ ...base, pasos: '  \n ' }));
  assert.ok('error' in validarTramite({ ...base, formulario_url: 'http://inseguro.com' }));
  assert.ok('error' in validarTramite({ ...base, fuente_url: 'javascript:alert(1)' }));
  const r = validarTramite({ ...base, costo: '   ', categoria: '' });
  assert.ok('tramite' in r);
  if ('tramite' in r) {
    assert.equal(r.tramite.costo, null);
    assert.equal(r.tramite.categoria, 'Otros');
    assert.equal(r.tramite.clave, null);
  }
});

test('el SQL escapa comillas', () => {
  const sql = sqlSemilla([{ ...GUIA_TRAMITES_FCQ[0], nombre: "D'Alessandro", pasos: ["it's"], requisitos: [] }]);
  assert.ok(sql.includes("'D''Alessandro'"));
  assert.ok(sql.includes("array['it''s']::text[]"));
  assert.ok(sql.includes("'{}'::text[]"));
  assert.ok(sql.trim().endsWith('on conflict (clave) do nothing;'));
});

test('solo abre enlaces https completos', () => {
  assert.ok(esHttps('https://www.qui.una.py/x.pdf'));
  assert.ok(esHttps(' HTTPS://tramites.una.py/ '));
  for (const u of ['http://x.com', 'javascript:alert(1)', 'https://', 'https://a b', '', null, undefined]) assert.equal(esHttps(u), false, String(u));
});

test('plazoVencido: todas las fechas pasadas, con año en la fecha o en la línea', () => {
  const hoy = '2026-12-21';
  assert.equal(plazoVencido('Hasta el 06/04/2026 (1.er semestre) y el 22/09/2026 (2.º semestre).', hoy), true);
  assert.equal(plazoVencido('1.er semestre 2026: 23/03, 15/04, 13/05 y 08/06.\n2.º semestre 2026: 31/08, 18/09, 16/10 y 18/11.', hoy), true);
  assert.equal(plazoVencido('Ordinaria: hasta el 16/03/2026 y el 24/08/2026.\nTardía: hasta el 29/04/2026 y el 02/10/2026.', hoy), true);
  // La fecha sin año toma el único año de la línea.
  assert.equal(plazoVencido('Hasta el 06/04/2026 y el 22/09.', hoy), true);
});

test('plazoVencido: alguna fecha futura u hoy no vence', () => {
  const hoy = '2026-12-21';
  assert.equal(plazoVencido('Hasta el 06/04/2026 y el 21/12/2026.', hoy), false);
  assert.equal(plazoVencido('1.er semestre 2027: del 15/02 al 16/03.', hoy), false);
  assert.equal(plazoVencido('Hasta el 06/04/2026 y el 10/02/2027.', hoy), false);
  // Cruza de año: el 15/01 es del año siguiente.
  assert.equal(plazoVencido('Inscripción 2026: del 15/12 al 15/01.', hoy), false);
  assert.equal(plazoVencido('Inscripción 2025: del 15/12 al 15/01.', hoy), true);
});

test('plazoVencido: ante la duda no avisa', () => {
  const hoy = '2026-12-21';
  assert.equal(plazoVencido(null, hoy), false);
  assert.equal(plazoVencido('Hasta 1 día hábil antes del examen, 15:00.', hoy), false);
  // Sin año a la vista.
  assert.equal(plazoVencido('Del 23/02 al 03/08, consultá el año en la sede.', hoy), false);
  // Dos años en la misma línea: no se sabe de cuál es la fecha sin año.
  assert.equal(plazoVencido('Del 2025 al 2026: hasta el 10/03.', hoy), false);
  // Una fecha imposible no cuenta.
  assert.equal(plazoVencido('Hasta el 31/02/2026.', hoy), false);
  // "Desde" sin cierre sigue abierto; con cierre se mira el cierre.
  assert.equal(plazoVencido('Desde el 10/03/2026.', hoy), false);
  assert.equal(plazoVencido('Desde el 10/03/2026 hasta el 10/04/2026.', hoy), true);
  // Fechas en otro formato: no se afirma nada.
  assert.equal(plazoVencido('Hasta el 06/04/2026 o el 5 de mayo.', hoy), false);
  assert.equal(plazoVencido('Hasta el 06-04-2026.', hoy), false);
  assert.equal(plazoVencido('Hasta el 6/4/26.', hoy), false);
  // Una lista desordenada: la fecha que queda antes de la anterior pasa al año siguiente.
  assert.equal(plazoVencido('2026: del 19/11 al 03/12 (exámenes del 23/11 al 05/12).', hoy), false);
});

test('mencionaPeriodoSinDia: un mes sin día puede seguir vigente', () => {
  assert.equal(mencionaPeriodoSinDia('3.er periodo a fines de enero (ver calendario).'), true);
  assert.equal(mencionaPeriodoSinDia('Hasta el 06/04/2026.'), false);
  assert.equal(mencionaPeriodoSinDia(null), false);
});

test('plazoVencido: la guía de trámites cargada hoy tiene plazos vencidos y otros sin fecha', () => {
  const hoy = '2026-12-21';
  const vencidos = GUIA_TRAMITES_FCQ.filter((t) => plazoVencido(t.plazo, hoy));
  assert.ok(vencidos.length > 5);
  assert.ok(GUIA_TRAMITES_FCQ.some((t) => t.plazo && !plazoVencido(t.plazo, hoy)));
  // Inscripción a finales: nombra dos años y la inscripción nueva todavía no se publicó, así que no se afirma que venció.
  const finales = GUIA_TRAMITES_FCQ.find((t) => t.nombre === 'Inscripción a exámenes finales')!;
  assert.deepEqual([plazoVencido(finales.plazo, hoy), mencionaPeriodoSinDia(finales.plazo)], [false, false]);
  assert.equal(plazoVencido(finales.plazo, '2027-02-24'), false);
});

test('busca con palabras de estudiante', () => {
  const claves = (q: string) => filtrarTramites(GUIA_TRAMITES_FCQ, q).map((t) => t.clave);
  const casos: [string, string][] = [
    ['anotarme', 'matriculacion'], ['anotarme a un final', 'inscripcion-finales'], ['dejar materia', 'desmatriculacion'],
    ['falté a un parcial', 'regularizacion'], ['me enfermé', 'justificacion-ausencia'], ['reposo', 'justificacion-ausencia'],
    ['pagar', 'pago-aranceles'], ['¿Cuánto cuesta?', 'pago-aranceles'], ['cuánto cuesta un certificado', 'certificado-estudios'],
    ['cambiarme de carrera', 'traslado-carrera'],
  ];
  for (const [q, clave] of casos) assert.ok(claves(q).includes(clave), `${q}: ${claves(q).join(', ') || 'nada'}`);
  // Lo que ya andaba sigue igual.
  for (const [q, clave] of [['certificado', 'certificado-estudios'], ['beca', 'beca-rectorado'], ['recu', 'recuperatorio'], ['dar de baja una materia', 'desmatriculacion']]) assert.ok(claves(q).includes(clave), q);
});

test('las palabras de estudiante no traen cualquier cosa', () => {
  const claves = (q: string) => filtrarTramites(GUIA_TRAMITES_FCQ, q).map((t) => t.clave);
  // "nota" no es "anotarme", y no se inventa un trámite que la guía no tiene.
  assert.ok(!claves('nota').includes('matriculacion'));
  assert.deepEqual(claves('ealu'), []);
  assert.deepEqual(claves('me gusta'), []);
  // Con todas las palabras: una sola que no está alcanza para no mostrarlo.
  assert.ok(!claves('reposo certificado xyz').length);
  for (const clave of Object.keys(PALABRAS_DE_ESTUDIANTE)) assert.ok(GUIA_TRAMITES_FCQ.some((t) => t.clave === clave), `sin trámite: ${clave}`);
  for (const p of Object.values(PALABRAS_DE_ESTUDIANTE)) assert.equal(p, normalizar(p), 'van sin tildes ni mayúsculas');
  // Uno que agregó el CEQ, sin clave, se busca por su propio texto.
  assert.equal(filtrarTramites([{ ...GUIA_TRAMITES_FCQ[0], clave: null }], 'anotarme').length, 0);
});
