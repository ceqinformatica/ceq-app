/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DURACION_SUSPENSION, MESES_SUSPENSION, PRIVACIDAD, TERMINOS, textosDe } from '../legal.ts';
import { AVISO_REPORTE, detalleSuspender, diaLargo, esperaRespuesta, estadoApelacion, historialDeReportes, nombreVetado, problemaApelacion, problemaMotivo } from '../vetos.ts';

test('el motivo y la apelación piden un mínimo y tienen tope, como en la base', () => {
  assert.ok(problemaMotivo('   corto  '));
  assert.equal(problemaMotivo('Reportó en falso a propósito'), null);
  assert.ok(problemaMotivo('x'.repeat(301)));
  assert.ok(problemaApelacion(' no '));
  assert.equal(problemaApelacion('Me confundí de publicación.'), null);
  assert.ok(problemaApelacion('x'.repeat(1001)));
});

test('la apelación pasa de poder mandarse a en revisión y a respondida', () => {
  assert.equal(estadoApelacion({ apelada_en: null, respondida_en: null }), 'puede_apelar');
  assert.equal(estadoApelacion({ apelada_en: '2026-12-30', respondida_en: null }), 'en_revision');
  assert.equal(estadoApelacion({ apelada_en: '2026-12-30', respondida_en: '2026-12-31' }), 'respondida');
  assert.equal(esperaRespuesta({ apelada_en: 'x', respondida_en: null, levantado_en: null }), true);
  assert.equal(esperaRespuesta({ apelada_en: 'x', respondida_en: null, levantado_en: 'y' }), false);
  assert.equal(esperaRespuesta({ apelada_en: null, respondida_en: null, levantado_en: null }), false);
});

test('el historial de quien reporta se lee bien en singular y plural', () => {
  assert.equal(historialDeReportes(1, 0), 'Hizo 1 reporte. Ninguno se desestimó hasta ahora.');
  assert.equal(historialDeReportes(1, 1), 'Hizo 1 reporte, y el CEQ mantuvo la publicación.');
  assert.equal(historialDeReportes(5, 3), 'Hizo 5 reportes: en 3 el CEQ mantuvo la publicación.');
});

test('una cuenta eliminada se nombra como tal', () => {
  assert.equal(nombreVetado({ nombre: ' ', correo: 'a@b.com' }), 'a@b.com');
  assert.equal(nombreVetado({ nombre: null, correo: null }), 'Cuenta eliminada');
});

test('los términos prohíben el reporte falso y explican la suspensión; la política dice qué queda guardado', () => {
  const t = textosDe(TERMINOS).join(' ');
  for (const f of ['Están prohibidos los reportes falsos', 'nunca un sistema automático', 'puede apelar una vez', 'de buena fe no se sanciona', 'El CEQ puede suspender una cuenta cuando el Usuario:', 'termina sola en esa fecha', 'hasta la misma fecha']) assert.ok(t.includes(f), f);
  const p = textosDe(PRIVACIDAD).join(' ');
  for (const f of ['huella de su correo', 'quién hizo cada reporte', 'sea o no estudiante', 'Suspensión de la cuenta', 'se borran al llegar esa fecha']) assert.ok(p.includes(f), f);
  // Al reportar se dice quién lo ve, sin nombrar la suspensión: asustaba a quien reporta de buena fe.
  assert.match(AVISO_REPORTE, /la persona reportada, no/);
  assert.doesNotMatch(AVISO_REPORTE, /falso|prohibid|suspen|acceso/i);
  // En lo que se lee se dice "suspendida", nunca "vetada".
  assert.doesNotMatch(`${t} ${p}`, /\bvet(o|os|a|ar|ad[oa]s?)\b/i);
});

test('la suspensión dura lo mismo en los términos, en el panel y en la base', () => {
  const sql = readFileSync(join(import.meta.dirname, '..', '..', '..', 'supabase', 'migrations', '20261231080000_vetos_y_reportes.sql'), 'utf8');
  assert.deepEqual([...sql.matchAll(/interval '(\d+) months'/g)].map((m) => Number(m[1])), [MESES_SUSPENSION]);
  assert.ok(textosDe(TERMINOS).join(' ').includes(`dura ${DURACION_SUSPENSION}, contado como ${MESES_SUSPENSION} meses`));
  assert.equal(detalleSuspender(false), 'No va a poder usar la app por un semestre. Va a ver el motivo y puede apelar.');
  assert.match(detalleSuspender(true), /y se saca su publicación/);
});

test('el día en que termina se lee igual en cualquier zona horaria', () => {
  assert.equal(diaLargo('2027-06-30'), '30 de junio de 2027');
  assert.equal(diaLargo('2027-01-01'), '1 de enero de 2027');
});
