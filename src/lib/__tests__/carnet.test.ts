/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finDeSemestre, opcionesSemestre, semestreDe, sumarSemestres, textoSemestre, isoDeTexto, problemaVencimiento, sumarAnios, contenidoQr, estadoCarnet, fechaCorta, formatearCi, hoyPy, leerQr, normalizarCi, opcionesVigencia, cuadrosCarnet, porVencer, semestreEnCurso, textoVencimiento, valeHasta, valeHastaSinCalendario, validarSocio, type FormularioSocio } from '../carnet.ts';

test('el QR lleva solo el código, sin datos personales', () => {
  assert.equal(contenidoQr('abc123'), 'CEQ1:abc123');
  assert.equal(leerQr(' CEQ1:abc123 '), 'abc123');
  assert.equal(leerQr('ceq1:abc123'), 'abc123');
  assert.equal(leerQr('CEQ-0042'), 'CEQ-0042');
});

test('cédula con o sin puntos', () => {
  assert.equal(normalizarCi('4.555.666'), '4555666');
  assert.equal(normalizarCi(' 4 555-666 '), '4555666');
  assert.equal(formatearCi('4555666'), '4.555.666');
  assert.equal(formatearCi('123'), '123');
});

test('la fecha de hoy es la de Paraguay, no la UTC', () => {
  // 01:00 UTC del 1 de enero = 22:00 del 31 de diciembre en Asunción
  assert.equal(hoyPy(new Date('2027-01-01T01:00:00Z')), '2026-12-31');
});

test('estado del carnet', () => {
  const ahora = new Date('2026-11-22T15:00:00Z');
  assert.equal(estadoCarnet({ activo: true, vigente_hasta: '2026-12-31' }, ahora), 'vigente');
  assert.equal(estadoCarnet({ activo: true, vigente_hasta: '2026-11-22' }, ahora), 'vigente');
  assert.equal(estadoCarnet({ activo: true, vigente_hasta: '2026-11-21' }, ahora), 'vigente', 'vence por semestre, no en una fecha exacta');
  assert.equal(estadoCarnet({ activo: true, vigente_hasta: '2026-07-31' }, ahora), 'vencido');
  assert.equal(estadoCarnet({ activo: true, vigente_hasta: null }, ahora), 'vigente');
  assert.equal(estadoCarnet({ activo: false, vigente_hasta: '2099-12-31' }, ahora), 'inactivo');
});

test('vigencias para elegir sin teclear fechas', () => {
  const o = opcionesVigencia(new Date('2026-11-22T15:00:00Z'));
  assert.deepEqual(o.map((x) => x.valor), ['2029-07-31', null], '6 semestres contando el actual: 2.º 2026 a 1.º 2029');
  assert.equal(o[0].texto, '6 semestres (hasta el 1.er semestre 2029)');
  assert.equal(sumarAnios('2028-02-29', 3), '2031-02-28');
  assert.equal(fechaCorta('2026-12-31'), '31/12/2026');
});

test('validación del alta de socio', () => {
  const base: FormularioSocio = { nombre: 'Ana Giménez', ci: '5.123.456', numero_socio: '', vigente_hasta: '2026-12-31', usuario_id: 'u1', pagado_en: null, observacion: '', activo: true };
  assert.equal(validarSocio(base), null);
  assert.match(validarSocio({ ...base, nombre: 'A' }) ?? '', /nombre/);
  assert.match(validarSocio({ ...base, ci: '1.2' }) ?? '', /cédula/);
  assert.equal(validarSocio({ ...base, usuario_id: null }), null, 'se puede dar de alta sin cuenta (solo carnet físico)');
});

test('vencimiento del carnet físico al validarlo', () => {
  const ahora = new Date('2026-11-22T15:00:00Z');
  assert.match(problemaVencimiento(null, ahora) ?? '', /Elegí/);
  assert.match(problemaVencimiento('2026-07-31', ahora) ?? '', /vencido/);
  assert.equal(problemaVencimiento('2026-11-22', ahora), null);
  assert.equal(problemaVencimiento('2029-11-22', ahora), null);
  assert.equal(problemaVencimiento('2030-07-31', ahora), null, 'hay diseños de carnet con otra duración: vale la fecha impresa');
  assert.equal(problemaVencimiento('2032-11-22', ahora), null, 'hasta 6 años, como la base');
  assert.match(problemaVencimiento('2032-11-23', ahora) ?? '', /no parece correcto/);
  assert.equal(isoDeTexto('5/3/2028'), '2028-03-05');
  assert.equal(isoDeTexto('31/02/2028'), null);
});

test('el carnet vence por semestre', () => {
  assert.equal(finDeSemestre({ semestre: 1, anio: 2027 }), '2027-07-31');
  assert.equal(finDeSemestre({ semestre: 2, anio: 2027 }), '2027-12-31');
  assert.deepEqual(semestreDe('2027-03-15'), { semestre: 1, anio: 2027 });
  assert.deepEqual(semestreDe('2027-08-01'), { semestre: 2, anio: 2027 });
  assert.equal(textoSemestre('2027-07-31'), '1.er semestre 2027');
  assert.equal(textoSemestre('2028-12-31'), '2.º semestre 2028');
  assert.deepEqual(sumarSemestres({ semestre: 2, anio: 2026 }, 1), { semestre: 1, anio: 2027 });
  assert.deepEqual(sumarSemestres({ semestre: 2, anio: 2026 }, 5), { semestre: 1, anio: 2029 });
  const ops = opcionesSemestre(new Date('2026-11-22T15:00:00Z'));
  assert.equal(ops[0].texto, '2.º semestre 2026');
  assert.equal(ops.length, 7, 'el actual y los 6 siguientes');
  assert.equal(ops.at(-1)!.texto, '2.º semestre 2029');
  for (const o of ops) assert.equal(problemaVencimiento(o.valor, new Date('2026-11-22T15:00:00Z')), null);
  const marzo = opcionesSemestre(new Date('2027-03-10T15:00:00Z'));
  assert.equal(marzo[0].texto, '1.er semestre 2027');
  assert.equal(marzo.at(-1)!.texto, '1.er semestre 2030');
});

test('cuadrosCarnet: 6 cuadritos que terminan en el vencimiento, con X en los semestres pasados', () => {
  const socio = { vigente_hasta: '2029-07-31', created_at: '2026-12-01T10:00:00Z' };
  const claves = (ahora: string) => cuadrosCarnet(socio, new Date(ahora)).map((c) => `${c.anio}-${c.semestre}${c.pasado ? 'x' : ''}`);
  assert.deepEqual(claves('2026-12-13T12:00:00-03:00'), ['2026-2', '2027-1', '2027-2', '2028-1', '2028-2', '2029-1']);
  assert.deepEqual(claves('2027-03-10T12:00:00-03:00'), ['2026-2x', '2027-1', '2027-2', '2028-1', '2028-2', '2029-1']);
  assert.deepEqual(claves('2028-09-10T12:00:00-03:00'), ['2026-2x', '2027-1x', '2027-2x', '2028-1x', '2028-2', '2029-1']);
  assert.ok(cuadrosCarnet(socio, new Date('2030-01-10T12:00:00-03:00')).every((c) => c.pasado));
});

test('cuadrosCarnet: sin vencimiento empieza en el semestre actual y no tacha nada', () => {
  const c = cuadrosCarnet({ vigente_hasta: null, created_at: '2022-03-01T10:00:00Z' }, new Date('2026-12-13T12:00:00-03:00'));
  assert.equal(`${c[0].anio}-${c[0].semestre}`, '2026-2');
  assert.ok(c.every((x) => !x.pasado));
  assert.equal(c.length, 6);
});

test('cuadrosCarnet: vencido al empezar el semestre siguiente tacha todo', () => {
  const c = cuadrosCarnet({ vigente_hasta: '2026-07-31', created_at: '2024-01-01T00:00:00Z' }, new Date('2026-08-03T12:00:00-03:00'));
  assert.ok(c.every((x) => x.pasado));
});

const mediodia = (dia: string) => new Date(`${dia}T12:00:00-03:00`);

test('el carnet vale hasta el día anterior al inicio de clases del semestre siguiente', () => {
  // 2.º semestre 2026, con el inicio de clases del 2/3/2027 cargado en el calendario (lo calcula la base).
  const segundo = { activo: true, vigente_hasta: '2026-12-31', vale_hasta: '2027-03-01' };
  for (const dia of ['2026-12-31', '2027-01-01', '2027-02-23', '2027-03-01']) assert.equal(estadoCarnet(segundo, mediodia(dia)), 'vigente', dia);
  assert.equal(estadoCarnet(segundo, mediodia('2027-03-02')), 'vencido');
  // 1.er semestre 2027, con clases desde el 9/8/2027.
  const primero = { activo: true, vigente_hasta: '2027-07-31', vale_hasta: '2027-08-08' };
  for (const dia of ['2027-07-31', '2027-08-01', '2027-08-08']) assert.equal(estadoCarnet(primero, mediodia(dia)), 'vigente', dia);
  assert.equal(estadoCarnet(primero, mediodia('2027-08-09')), 'vencido');
  assert.equal(estadoCarnet({ ...segundo, activo: false }, mediodia('2027-01-15')), 'inactivo');
});

test('sin inicio de clases cargado: fin de febrero o 31 de julio, igual que la base', () => {
  assert.equal(valeHastaSinCalendario('2026-12-31'), '2027-02-28');
  assert.equal(valeHastaSinCalendario('2027-12-31'), '2028-02-29');
  assert.equal(valeHastaSinCalendario('2027-07-31'), '2027-07-31');
  assert.equal(valeHastaSinCalendario('2026-09-15'), '2027-02-28');
  assert.equal(valeHasta({ vigente_hasta: null, vale_hasta: null }), null);
  const s = { activo: true, vigente_hasta: '2026-12-31' };
  assert.equal(estadoCarnet(s, mediodia('2027-02-28')), 'vigente');
  assert.equal(estadoCarnet(s, mediodia('2027-03-01')), 'vencido');
});

test('textoVencimiento suma la fecha solo entre el fin del semestre y el inicio de clases', () => {
  const s = { vigente_hasta: '2026-12-31', vale_hasta: '2027-03-01' };
  assert.equal(textoVencimiento(s, mediodia('2026-12-31')), '2.º semestre 2026');
  assert.equal(textoVencimiento(s, mediodia('2027-01-01')), '2.º semestre 2026 (vale hasta el 01/03/2027)');
  assert.equal(textoVencimiento(s, mediodia('2027-03-02')), '2.º semestre 2026');
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-03-01', '2027-03-02'].map((d) => porVencer(s, mediodia(d))), [false, true, true, false]);
  assert.equal(porVencer({ vigente_hasta: null }, mediodia('2027-01-01')), false);
  assert.deepEqual(semestreEnCurso('2027-02-28'), { semestre: 2, anio: 2026 });
  assert.deepEqual(semestreEnCurso('2027-03-01'), { semestre: 1, anio: 2027 });
});

test('cuadrosCarnet en enero y febrero: el 2.º semestre sigue en curso', () => {
  const claves = (vigente_hasta: string, vale_hasta: string, dia: string) =>
    cuadrosCarnet({ vigente_hasta, vale_hasta, created_at: '2024-01-01T00:00:00Z' }, mediodia(dia)).map((c) => `${c.anio}-${c.semestre}${c.pasado ? 'x' : ''}`);
  const antes = ['2024-1x', '2024-2x', '2025-1x', '2025-2x', '2026-1x'];
  assert.deepEqual(claves('2026-12-31', '2027-03-01', '2027-01-01'), [...antes, '2026-2']);
  assert.deepEqual(claves('2026-12-31', '2027-03-01', '2027-03-01'), [...antes, '2026-2'], 'el último no se tacha mientras vale');
  assert.deepEqual(claves('2026-12-31', '2027-03-01', '2027-03-02'), [...antes, '2026-2x']);
  assert.deepEqual(claves('2027-12-31', '2028-02-29', '2027-02-10').slice(3), ['2026-2', '2027-1', '2027-2']);
  assert.deepEqual(claves('2027-12-31', '2028-02-29', '2027-03-10').slice(3), ['2026-2x', '2027-1', '2027-2']);
});

test('en enero y febrero todavía se puede validar un carnet del 2.º semestre', () => {
  assert.equal(problemaVencimiento('2026-12-31', mediodia('2027-01-15')), null);
  assert.equal(opcionesSemestre(mediodia('2027-01-15'))[0].texto, '2.º semestre 2026');
  assert.match(problemaVencimiento('2026-12-31', mediodia('2027-03-10')) ?? '', /vencido/);
});
