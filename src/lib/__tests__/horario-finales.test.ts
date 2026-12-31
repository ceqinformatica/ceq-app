/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { textoDePdfGeneral } from '../pdf-texto.ts';
import { leerHorarioFinales, mismaMateria, normalizar, textoLlamado } from '../horario-finales.ts';

const MATERIAS = [
  'Química General I', 'Química General II', 'Matemática I', 'Química Orgánica I', 'Química Orgánica II',
  'Fisicoquímica II', 'Análisis Instrumental', 'Microbiología', 'Física I', 'Introducción a la Bioquímica Clínica',
];
const REF = new Date(2026, 10, 23);
const fixture = (n: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));
const resumen = (r: ReturnType<typeof leerHorarioFinales>) => r.filas.map((f) => `${f.materia}|${f.llamado}|${f.fecha}|${f.hora}`);

test('PDF de LibreOffice: tabla con una columna por llamado', () => {
  const texto = textoDePdfGeneral(fixture('finales-columnas.pdf'));
  assert.match(texto, /CARRERA: BIOQUÍMICA/);
  const r = leerHorarioFinales(texto, MATERIAS, REF);
  const filas = resumen(r);
  assert.ok(filas.includes('Química General I|1|2026-12-01|08:00'));
  assert.ok(filas.includes('Química General I|3|2027-02-05|08:00'));
  assert.ok(filas.includes('Química Orgánica II|2|2026-12-19|08:00'), '"8:00 hs"');
  assert.ok(filas.includes('Fisicoquímica II|1|2026-12-07|14:00'), '"14 hs"');
  // "Química Orgánica I" no se confunde con la II
  assert.equal(r.filas.filter((f) => f.materia === 'Química Orgánica I').length, 3);
  assert.equal(r.filas.filter((f) => f.materia === 'Química Orgánica II').length, 3);
  // La materia que no está en la malla queda para revisar
  assert.equal(r.filas.filter((f) => f.materia == null).length, 3);
  assert.equal(r.sinUsar.length, 1);
  assert.equal(r.filas.length, 21);
});

test('PDF de Chrome: secciones por llamado, fechas sin año, aula', () => {
  const texto = textoDePdfGeneral(fixture('finales-secciones.pdf'));
  const r = leerHorarioFinales(texto, MATERIAS, REF);
  assert.deepEqual(resumen(r), [
    'Análisis Instrumental|1|2026-11-30|07:30',
    'Microbiología|1|2026-12-01|13:00',
    'Análisis Instrumental|2|2026-12-14|07:30',
    'Microbiología|2|2026-12-15|13:00',
  ]);
  assert.equal(r.filas[0].aula, 'Aula 12');
  assert.equal(r.filas[1].aula, 'Aula 3');
});

test('texto: fechas largas, abreviaturas, mayúsculas y nombre en dos renglones', () => {
  const texto = [
    'SEGUNDO LLAMADO',
    'QCA. ORGANICA 2   lunes 7 de diciembre   8.00 hs',
    'Introducción a la Bioquímica',
    'Clínica   9 de diciembre de 2026   14h30',
    'Fisica 1   10-12-26   13:00',
  ].join('\n');
  const r = leerHorarioFinales(texto, MATERIAS, REF);
  assert.deepEqual(resumen(r), [
    'Química Orgánica II|2|2026-12-07|08:00',
    'Introducción a la Bioquímica Clínica|2|2026-12-09|14:30',
    'Física I|2|2026-12-10|13:00',
  ]);
});

test('fechas de febrero sin año pasan al año siguiente', () => {
  const r = leerHorarioFinales('1er llamado\nMicrobiología 08/02 08:00', MATERIAS, REF);
  assert.equal(r.filas[0].fecha, '2027-02-08');
});

test('ignora fechas imposibles y horas sueltas sin "hs"', () => {
  const r = leerHorarioFinales('Microbiología 31/02/2027 8', MATERIAS, REF);
  assert.equal(r.filas.length, 0);
  const r2 = leerHorarioFinales('Microbiología 03/12/2026 Aula 8', MATERIAS, REF);
  assert.equal(r2.filas[0].hora, null);
});

test('mismaMateria compara sin tildes ni mayúsculas', () => {
  assert.ok(mismaMateria('QUÍMICA ORGÁNICA II', 'Química Orgánica II'));
  assert.ok(!mismaMateria('Química Orgánica I', 'Química Orgánica II'));
  assert.equal(normalizar('Análisis07:30hAula'), 'analisis 07:30 haula');
  assert.equal(textoLlamado(1), '1.er llamado');
  assert.equal(textoLlamado(2), '2.º llamado');
});

/** PDF 1.5 con objetos comprimidos (ObjStm) y fuente Identity-H con ToUnicode, como los de Word. */
function pdfEstiloWord(): Uint8Array {
  const latin = (b: Buffer) => b.toString('latin1');
  // Glifos 0001..0005 → "Micro"; 0006 → espacio; 0007..000A → "0", "8", "/", "1"
  const cmap = [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '1 begincodespacerange <0000> <FFFF> endcodespacerange',
    '2 beginbfchar <0001> <004D> <0006> <0020> endbfchar',
    '2 beginbfrange <0002> <0005> [<0069> <0063> <0072> <006F>] <0007> <0007> <0030> endbfrange',
    '3 beginbfchar <0008> <0038> <0009> <002F> <000A> <0031> endbfchar',
    'endcmap CMapName currentdict /CMap defineresource pop end end',
  ].join('\n');
  // "Micro" + " " + "08/01" → en dos TJ en la misma línea, con cm que escala.
  const contenido = 'q 0.75 0 0 0.75 0 0 cm BT /F1 12 Tf 1 0 0 1 100 700 Tm [<00010002>-20<000300040005>] TJ ET BT /F1 12 Tf 1 0 0 1 400 700 Tm <0007000800090007000A> Tj ET Q';
  const z = (s: string) => latin(deflateSync(Buffer.from(s, 'latin1')));
  const objs = ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>'];
  // ObjStm con los objetos 2 y 3
  let cuerpo = '';
  const offs: number[] = [];
  for (const o of objs) {
    offs.push(cuerpo.length);
    cuerpo += o + '\n';
  }
  const cab = `2 ${offs[0]} 3 ${offs[1]} `;
  const objstm = z(cab + cuerpo);
  const cont = z(contenido);
  const cm = z(cmap);
  const partes = [
    '%PDF-1.5\n',
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `4 0 obj\n<< /Length ${cont.length} /Filter /FlateDecode >>\nstream\n${cont}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type0 /BaseFont /Calibri /Encoding /Identity-H /ToUnicode 6 0 R >>\nendobj\n',
    `6 0 obj\n<< /Length ${cm.length} /Filter /FlateDecode >>\nstream\n${cm}\nendstream\nendobj\n`,
    `7 0 obj\n<< /Type /ObjStm /N 2 /First ${cab.length} /Length ${objstm.length} /Filter /FlateDecode >>\nstream\n${objstm}\nendstream\nendobj\n`,
    '%%EOF',
  ];
  return new Uint8Array(Buffer.from(partes.join(''), 'latin1'));
}

test('lee PDF con objetos comprimidos y fuentes de 2 bytes', () => {
  const texto = textoDePdfGeneral(pdfEstiloWord());
  assert.equal(texto, 'Micro   08/01');
});

test('PDF sin texto (escaneado) o que no es PDF', () => {
  assert.equal(textoDePdfGeneral(new Uint8Array(Buffer.from('hola'))), '');
  const soloImagen = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] >>\nendobj\n3 0 obj\n<< /Type /Page /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 20 >>\nstream\nq 600 0 0 800 0 0 cm\nendstream\nendobj\n%%EOF';
  assert.equal(textoDePdfGeneral(new Uint8Array(Buffer.from(soloImagen, 'latin1'))), '');
});

test('detecta la carrera en el encabezado', async () => {
  const { detectarCarrera, isoATexto, textoAIso } = await import('../horario-finales.ts');
  const carreras = [
    { id: 'b', nombre: 'Bioquímica' }, { id: 'iq', nombre: 'Ingeniería Química' }, { id: 'qi', nombre: 'Química Industrial' },
    { id: 'ia', nombre: 'Ingeniería de Alimentos' }, { id: 'cta', nombre: 'Ciencia y Tecnología de Alimentos' },
  ];
  assert.equal(detectarCarrera(textoDePdfGeneral(fixture('finales-columnas.pdf')), carreras), 'b');
  assert.equal(detectarCarrera(textoDePdfGeneral(fixture('finales-secciones.pdf')), carreras), 'qi');
  assert.equal(detectarCarrera('FCQ\nCARRERA: INGENIERIA DE ALIMENTOS\nBioquímica General 01/12', carreras), 'ia');
  assert.equal(detectarCarrera('Horario general', carreras), null);
  assert.equal(isoATexto('2026-12-07'), '07/12/2026');
  assert.equal(textoAIso('7/12/2026'), '2026-12-07');
  assert.equal(textoAIso('31/02/2026'), null);
});

test('título sugerido', async () => {
  const { tituloSugerido } = await import('../horario-finales.ts');
  assert.equal(tituloSugerido(textoDePdfGeneral(fixture('finales-columnas.pdf'))), 'Anteproyecto de finales - diciembre 2026');
  assert.equal(tituloSugerido('Horario', new Date(2027, 6, 2)), 'Horario de finales - julio 2027');
});

test('largo del flujo en otro objeto con número de 2 dígitos', () => {
  const flujo = 'BT /F1 10 Tf 1 0 0 1 50 700 Tm (Microbiologia 07/12/2026) Tj ET';
  const pdf = ['%PDF-1.4\n', '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n', `4 0 obj\n<< /Length 12 0 R >>\nstream\n${flujo}\nendstream\nendobj\n`,
    `12 0 obj\n${flujo.length}\nendobj\n%%EOF`].join('');
  assert.equal(textoDePdfGeneral(new Uint8Array(Buffer.from(pdf, 'latin1'))), 'Microbiologia 07/12/2026');
});

test('dos materias en un renglón: cada fecha queda con la materia que la precede', () => {
  const materias = ['Química General', 'Matemática I'];
  const r = leerHorarioFinales('Química General 01/12/2026 08/12/2026 Matemática I 15/12/2026', materias, REF);
  assert.deepEqual(resumen(r), [
    'Química General|1|2026-12-01|null',
    'Química General|2|2026-12-08|null',
    'Matemática I|1|2026-12-15|null',
  ]);
  assert.deepEqual(r.sinUsar, []);
});

test('dos materias en un renglón: una fecha antes de la primera materia queda para revisar', () => {
  const materias = ['Química General', 'Matemática I'];
  const r = leerHorarioFinales('20/11/2026 Química General 01/12/2026 Matemática I 15/12/2026', materias, REF);
  assert.ok(resumen(r).includes('null|1|2026-11-20|null'));
  assert.ok(resumen(r).includes('Química General|1|2026-12-01|null'));
  assert.ok(resumen(r).includes('Matemática I|1|2026-12-15|null'));
  assert.equal(r.sinUsar.length, 1);
});

test('dos materias con una fecha compartida: el renglón queda para revisar', () => {
  const r = leerHorarioFinales('Química General y Matemática I 01/12/2026', ['Química General', 'Matemática I'], REF);
  assert.equal(r.sinUsar.length, 1);
});

/* ── La columna "Per." de la planilla de la FCQ ── */

const MALLA_IQ = ['Química General', 'Cálculo I', 'Geometría Analítica', 'Álgebra Lineal'];
const ENCABEZADO = 'HORARIO DE EXÁMENES FINALES SEGUNDO SEMESTRE 2026 - CARRERA INGENIERÍA QUÍMICA\nCod.   Asignatura   Carr./Plan   Niv.   Área   Tipo de Asignatura   Dpto.   Per.   Fecha   Hora   Pte. de Mesa';
const planilla = (filas: string[], pie = '') => [ENCABEZADO, ...filas, pie].join('\n');
const soloLlamados = (texto: string, materias = MALLA_IQ) => leerHorarioFinales(texto, materias, new Date(2026, 11, 30)).filas.map((f) => `${f.materia} ${f.llamado} ${f.fecha.slice(5)}`);

test('planilla con solo el 2.º y el 3.er llamado: vale lo que dice la columna "Per."', () => {
  assert.deepEqual(soloLlamados(planilla([
    'IQ001   Química General   IQ2018   1   IQ   SEMESTRE OPUESTO   Q   2   02-feb   13:00   ANA PEREZ',
    'IQ-01   Cálculo I   IQ2026   1   IQ   SEMESTRE OPUESTO   CE   2   29-ene   14:00   ANA PEREZ',
    'IQ001   Química General   IQ2018   1   IQ   SEMESTRE OPUESTO   Q   3   16-feb   09:00   ANA PEREZ',
    'IQ-01   Cálculo I   IQ2026   1   IQ   SEMESTRE OPUESTO   CE   3   12-feb   14:00   ANA PEREZ',
  ])), ['Química General 2 02-02', 'Cálculo I 2 01-29', 'Química General 3 02-16', 'Cálculo I 3 02-12']);
});

test('planilla con los tres llamados y la fecha completa (la de la filial)', () => {
  assert.deepEqual(soloLlamados(planilla([
    'TA-05   Álgebra Lineal   CTA2026   2   CTA   PLAN 2026   CE   1   4/12/2026   13:00   ANA PEREZ',
    'TA-05   Álgebra Lineal   CTA2026   2   CTA   PLAN 2026   CE   2   18/12/2026   13:00   ANA PEREZ',
    'TA-05   Álgebra Lineal   CTA2026   2   CTA   PLAN 2026   CE   3   12/2/2027   13:00   ANA PEREZ',
  ])), ['Álgebra Lineal 1 12-04', 'Álgebra Lineal 2 12-18', 'Álgebra Lineal 3 02-12']);
});

test('donde el OCR perdió el número: sale de los mismos días, de la misma materia o del resto', () => {
  assert.deepEqual(soloLlamados(planilla([
    'IQ001   Química General   IQ2018   1   IQ   SEMESTRE OPUESTO   Q   2   02-feb   13:00',
    'IQ002   Geometría Analítica   IQ2018   1   IQ   SEMESTRE OPUESTO   02-feb   08:00',
    'IQ001   Química General   IQ2018   1   IQ   SEMESTRE OPUESTO   18-feb   09:00',
    'IQ006   Álgebra Lineal   IQ2018   2   IQ   PLAN 2018   27-ene   08:00',
    'IQ006   Álgebra Lineal   IQ2018   2   IQ   PLAN 2018   10-feb   08:00',
  ])), ['Química General 2 02-02', 'Geometría Analítica 2 02-02', 'Química General 3 02-18', 'Álgebra Lineal 2 01-27', 'Álgebra Lineal 3 02-10']);
});

test('sin ningún número leído, alcanza con el pie de la hoja; y el nivel nunca pasa por llamado', () => {
  const filas = [
    'IQ001   Química General   IQ2018   3   02-feb   13:00',
    'IQ001   Química General   IQ2018   3   16-feb   09:00',
    'IQ003   Cálculo I   IQ2018   1   16-feb   14:00',
    'IQ003   Cálculo I   IQ2018   1   01-feb   14:00',
  ];
  assert.deepEqual(soloLlamados(planilla(filas, 'Horario de Exámenes Finales del 2º y 3º Período - Segundo Semestre   INGENIERÍA QUÍMICA   Página 1 de 7')), ['Química General 2 02-02', 'Química General 3 02-16', 'Cálculo I 3 02-16', 'Cálculo I 2 02-01']);
  // Sin el pie no hay de dónde sacarlo: sigue contando desde el primero.
  assert.deepEqual(soloLlamados(planilla(filas)), ['Química General 1 02-02', 'Química General 2 02-16', 'Cálculo I 2 02-16', 'Cálculo I 1 02-01']);
});

test('la planilla real de Ingeniería Química (2.º y 3.er llamado): cada fila con su llamado', () => {
  const real = readFileSync(new URL('./fixtures/formato-finales-iq-real.txt', import.meta.url), 'utf8').split('\n').slice(4).filter((l) => l.includes('|')).map((l) => l.replace(/^Optativa \d: /, '').split('|').map((c) => c.trim())); // el lector guarda la optativa por su nombre
  const MES: Record<string, string> = { '01': 'ene', '02': 'feb' };
  const materias = [...new Set(real.map((c) => c[0]))];
  const texto = (conNumero: (i: number) => boolean) => planilla(real.map(([m, ll, f, h, , plan, op], i) => `IQ0${10 + (i % 80)}   ${m}   IQ${plan.slice(0, 4)}   1   IQ   ${op === 'sí' ? 'SEMESTRE OPUESTO' : `PLAN ${plan.slice(0, 4)}`}   CE   ${conNumero(i) ? `${ll}   ` : ''}${f.slice(0, 2)}-${MES[f.slice(3, 5)]}   ${h}`));
  const esperado = new Set(real.map(([m, ll, f]) => `${m} ${ll} ${f.slice(3, 5)}-${f.slice(0, 2)}`));
  assert.deepEqual(new Set(soloLlamados(texto(() => true), materias)), esperado);
  // Con uno de cada tres números perdidos por el OCR.
  assert.deepEqual(new Set(soloLlamados(texto((i) => i % 3 !== 0), materias)), esperado);
});

test('la columna "Per." manda aunque el título o una nota nombren un llamado', () => {
  const filas = (per: boolean) => [['IQ001   Química General', 2, '02-feb'], ['IQ003   Cálculo I', 2, '29-ene'], ['IQ001   Química General', 3, '16-feb'], ['IQ003   Cálculo I', 3, '12-feb']]
    .map(([m, n, f]) => `${m}   IQ2018   1   IQ   SEMESTRE OPUESTO   CE   ${per ? `${n}   ` : ''}${f}   08:00`);
  const bien = ['Química General 2 02-02', 'Cálculo I 2 01-29', 'Química General 3 02-16', 'Cálculo I 3 02-12'];
  for (const t of ['RECALENDARIZACIÓN - SEGUNDO Y TERCER LLAMADO', '2do llamado y 3er llamado', 'Nota: el 3er llamado es el último']) {
    assert.deepEqual(soloLlamados(`${t}\n${planilla(filas(true))}`), bien, `arriba: ${t}`);
    assert.deepEqual(soloLlamados(planilla(filas(true), t)), bien, `abajo: ${t}`);
    assert.deepEqual(soloLlamados(`${t}\n${planilla(filas(false), 'Horario de Exámenes Finales del 2º y 3º Período')}`), bien, `solo con el pie: ${t}`);
  }
  // Sin nada leído en esa columna ni en el pie, las secciones por llamado siguen valiendo.
  const l = filas(false);
  assert.deepEqual(soloLlamados([ENCABEZADO, 'SEGUNDO LLAMADO', l[0], l[1], 'TERCER LLAMADO', l[2], l[3]].join('\n')), bien);
});
