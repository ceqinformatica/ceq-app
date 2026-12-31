/// <reference types="node" />
/**
 * Formato propio para cargar horarios (formato-horarios.ts) y comparación con
 * el PDF (comparar-pdf.ts). Los fixtures formato-*.txt son transcripciones de
 * las planillas de la FCQ que ya están en ocr-*-fcq.json; los formato-*-real.txt,
 * de las publicadas en qui.una.py el 30/12/2026, leídas del PDF hoja por hoja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  carreraDelFormato, carreraEscrita, leerFormatoClases, leerFormatoFinales, leerPeriodo, paraMirarClases, paraMirarFinales, pedidoParaIA, plantilla, renumerar, resumenLectura,
  revisarClases, revisarFinales, sugerirMateria, tituloDelFormato, avisoAntesDe, type ContextoFormato, type DatosFinal, type RenglonLeido,
} from '../formato-horarios.ts';
import { clasesDelPdf, compararClases, compararFinales, filaQueFalta, finalesDelPdf } from '../comparar-pdf.ts';
import { patrones, type FichaMateria } from '../horario-finales.ts';
import { filasDeOcr, textoDeFilas } from '../ocr/documento.ts';

const lee = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');
const malla = (n: string): FichaMateria[] => {
  const d = JSON.parse(readFileSync(new URL(`../../../supabase/datos-fcq/${n}.json`, import.meta.url), 'utf8'));
  return [
    ...d.materias.map((m: unknown[], i: number) => ({ nombre: m[1] as string, plan: d.anio as number, orden: i + 1, nivel: m[0] as number })),
    ...(d.optativas?.materias ?? []).map((m: unknown[]) => ({ nombre: m[1] as string, plan: d.anio as number, orden: null, nivel: null })),
  ];
};
const FICHAS = [...malla('IQ-2018'), ...malla('IQ-2026')];
const CARRERAS = [{ id: 'iq', nombre: 'Ingeniería Química', sigla: 'IQ' }, { id: 'b', nombre: 'Bioquímica', sigla: 'B' }];
const CTX: ContextoFormato = { fichas: FICHAS, planesCarrera: [2018, 2026], planes: [], carreraId: 'iq', carreras: CARRERAS, hoy: new Date(2026, 10, 20) };
const CAB_F = 'PORTAL FCQ - FINALES - V1\nCarrera: Ingeniería Química\nPeríodo: Segundo semestre 2026\nmateria | llamado | fecha | hora | aula | planes | opuesto\n';
const CAB_C = 'PORTAL FCQ - CLASES - V1\nCarrera: IQ\nPlan: 2018\nmateria | nivel | sección | día | desde | hasta | tipo | aula\n';
const finales = (filas: string, ctx: Partial<ContextoFormato> = {}) => leerFormatoFinales(`${CAB_F}${filas}\nFIN`, { ...CTX, ...ctx });
const clases = (filas: string, ctx: Partial<ContextoFormato> = {}) => leerFormatoClases(`${CAB_C}${filas}\nFIN`, { ...CTX, planes: [2018], ...ctx });
const comoFilas = (l: RenglonLeido<DatosFinal>[]) => l.map((f, i) => ({ clave: `f${i}`, materia: f.datos.materia, llamado: f.datos.llamado ?? 1, auto: f.datos.llamado == null, fecha: f.datos.fecha!, hora: f.datos.hora, planes: f.datos.planes, opuesto: f.datos.opuesto }));

test('finales: la planilla real de Ingeniería Química, como la contesta una IA', () => {
  const L = leerFormatoFinales(lee('formato-finales-iq.txt'), CTX);
  assert.equal(L.error, null);
  assert.equal(L.total, 25);
  assert.equal(L.cortado, false);
  assert.deepEqual(L.sinUsar, []);
  assert.deepEqual(L.nombres, []);
  // La única hora que no se lee queda para revisar, con todo lo demás leído.
  assert.equal(L.pendientes.length, 1);
  assert.deepEqual(L.pendientes[0].motivos, ['No se lee la hora.']);
  assert.deepEqual(L.pendientes[0].datos, { materia: 'Cálculo I', llamado: null, fecha: '2026-12-11', hora: null, aula: null, planes: [2018], opuesto: true });
  // La misma mesa en los dos planes es una sola fila: 4 materias × 3 llamados + Álgebra.
  assert.equal(L.filas.length, 13);
  const filas = renumerar(comoFilas(L.filas));
  const de = (m: string) => filas.filter((f) => f.materia === m).map((f) => `${f.llamado} ${f.fecha} ${f.planes}`).sort();
  assert.deepEqual(de('Química General'), ['1 2026-11-25 2018,2026', '2 2026-12-09 2018,2026', '3 2027-02-03 2018,2026']);
  assert.deepEqual(de('Cálculo I'), ['1 2026-11-27 2018,2026', '2 2026-12-11 2026', '3 2027-02-05 2018,2026']);
  assert.deepEqual(revisarFinales(filas, { fichas: FICHAS, periodo: L.periodo }), []);
  assert.match(resumenLectura('finales', L), /^Leímos 25 renglones: 13 fechas para cargar y 1 para revisar\. Pusimos el año del 2\.º semestre 2026\.$/);
});

test('clases: la planilla real del 2.º nivel', () => {
  const L = leerFormatoClases(lee('formato-clases-iq.txt'), { ...CTX, planes: [2018] });
  assert.equal(L.error, null);
  assert.equal(L.filas.length, 11);
  assert.equal(L.plan, 2018);
  assert.deepEqual(L.pendientes.map((p) => p.motivos), [['No se lee a qué hora empieza.']]);
  assert.deepEqual(L.pendientes[0].datos, { materia: 'Cálculo II', nivel: 2, seccion: null, dia: 5, inicio: null, fin: '15:00', tipo: 'teoria', aula: null });
  // Lo cargado coincide con el PDF; con un día corrido, lo marca.
  const doc = clasesDelPdf(filasDeOcr(JSON.parse(lee('ocr-horario-fcq.json'))), { fichas: FICHAS, plan: 2018 });
  const filas = L.filas.map((f) => ({ clave: `r${f.renglon}`, materia: f.datos.materia, dia_semana: f.datos.dia!, hora_inicio: f.datos.inicio!, hora_fin: f.datos.fin! }));
  const bien = compararClases(filas, doc);
  assert.deepEqual([bien.estado, bien.iguales, bien.distintas.size, bien.faltan.map((f) => `${f.materia} ${f.dia}`)], ['ok', 11, 0, ['Cálculo II 5']]);
  const corrido = compararClases(filas.map((f) => (f.materia === 'Seminario II' ? { ...f, dia_semana: 2 } : f)), doc);
  assert.match([...corrido.distintas.values()].join(), /Seminario II: cargada el martes de 11:00 a 12:00, y en el PDF figura lunes de 11:00 a 12:00/);
  assert.deepEqual(L.filas[0].datos, { materia: 'Física I', nivel: 2, seccion: null, dia: 2, inicio: '10:00', fin: '12:00', tipo: 'rp', aula: null });
});

test('el PDF tiene la última palabra: lo cargado coincide con lo que el lector saca de la misma planilla', () => {
  const L = leerFormatoFinales(lee('formato-finales-iq.txt'), CTX);
  const pdf = finalesDelPdf(textoDeFilas(filasDeOcr(JSON.parse(lee('ocr-finales-fcq.json')), { tablas: true })), { fichas: FICHAS, hoy: CTX.hoy });
  const filas = comoFilas(L.filas);
  const bien = compararFinales(filas, pdf);
  assert.equal(bien.estado, 'ok');
  assert.deepEqual([...bien.distintas], []);
  assert.deepEqual(bien.faltan.filter((f) => f.materia !== 'Cálculo I'), []);
  // Una fecha mal copiada, una hora mal copiada y una fila salteada.
  const mal = filas.filter((f) => f.fecha !== '2027-02-11').map((f) => (f.fecha === '2026-12-09' ? { ...f, fecha: '2026-12-10' } : f.fecha === '2026-12-14' ? { ...f, hora: '08:00' } : f));
  const r = compararFinales(mal, pdf);
  const motivos = [...r.distintas.values()];
  assert.ok(motivos.some((m) => /Química General: cargado el 10\/12\/2026, y en el PDF figura el/.test(m)), motivos.join('\n'));
  assert.ok(motivos.some((m) => /Computación.*cargado a las 08:00, y en el PDF figura a las 14:00/.test(m)), motivos.join('\n'));
  assert.ok(r.faltan.some((f) => f.materia === 'Geometría Analítica' && f.fecha === '2027-02-11'));
  assert.ok(r.faltan.some((f) => f.materia === 'Química General' && f.fecha === '2026-12-09'));
  // El PDF de otro horario no acusa fila por fila.
  const otro = compararFinales(filas.map((f) => ({ ...f, fecha: f.fecha.replace('2026', '2024').replace('2027', '2025') })), pdf);
  assert.equal(otro.estado, 'otro');
  assert.equal(otro.distintas.size, 0);
  assert.equal(compararFinales(filas, finalesDelPdf('Universidad Nacional de Asunción', { fichas: FICHAS })).estado, 'no');
});

test('comparar clases con el PDF: distinta, que falta y bloques unidos', () => {
  const doc = ['Física I   Lunes   07:00 a 09:00   Aula 5', 'Álgebra Lineal   Martes   10:00 a 12:00', 'Cálculo II   Jueves   08:00 a 10:00', 'Química Inorgánica   Viernes   13:00 a 16:00'].map((t, i) => ({ pagina: 0, y: i * 30, celdas: t.split(/\s{3,}/).map((x, j) => ({ texto: x, x0: j * 200, x1: j * 200 + 150 })) }));
  const c = (clave: string, materia: string, dia_semana: number, hora_inicio: string, hora_fin: string) => ({ clave, materia, dia_semana, hora_inicio, hora_fin });
  const r = compararClases([c('a', 'Física I', 1, '07:00', '08:00'), c('b', 'Física I', 1, '08:00', '09:00'), c('c', 'Álgebra Lineal', 2, '10:00', '13:00'), c('d', 'Cálculo II', 4, '08:00', '10:00')], clasesDelPdf(doc as never, { fichas: FICHAS, plan: 2018 }));
  assert.equal(r.estado, 'ok');
  assert.deepEqual([...r.distintas], [['c', 'Álgebra Lineal: cargada el martes de 10:00 a 13:00, y en el PDF figura martes de 10:00 a 12:00.']]);
  assert.deepEqual(r.faltan.map((f) => f.materia), ['Química Inorgánica']);
});

test('tolera lo que agregan las IA: tabla, negritas, citas, viñetas, comillas y texto alrededor', () => {
  const filas = [
    '**Resultado** de la transcripción',
    '**PORTAL FCQ - FINALES - V1**',
    '**Carrera:** Ingeniería Química',
    '| Materia | Llamado | Fecha | Hora | Aula | Planes | Opuesto |',
    '|:---|---|:---:|---|---|---|---|',
    '| **Química General** | 1.er llamado | 25/11/2026 | 14:00 hs. | Aula 12 | 2018, 2026 | Sí |',
    '| “Cálculo I” | 1 | 2026-11-27 | 14.00 | — | Plan 2018 | no |【4:0†horario.pdf】',
    '> | Física I | 2º | 9-dic-2026 | 2:00 p. m. | | todos | |',
    '- Álgebra Lineal | 2 | 10 de diciembre de 2026 | 14h30 | Lab_3 | IQ2018 | no [cite: 1]',
    '| Física II | 1 | mié 02/12/2026 | 8 | - | 2018 | no |<br>',
    'FIN',
    'Avisame si necesitás algo más.',
  ].join('\n');
  const L = leerFormatoFinales(filas, CTX);
  assert.equal(L.error, null);
  assert.deepEqual(L.pendientes.map((p) => [p.texto, p.motivos]), []);
  assert.deepEqual(L.filas.map((f) => Object.values(f.datos).map(String).join(';')), [
    'Química General;1;2026-11-25;14:00;Aula 12;2018,2026;true',
    'Cálculo I;1;2026-11-27;14:00;null;2018;false',
    'Física I;2;2026-12-09;14:00;null;;false',
    'Álgebra Lineal;2;2026-12-10;14:30;Lab_3;2018;false',
    'Física II;1;2026-12-02;08:00;null;2018;false',
  ]);
});

test('planilla pegada desde Excel (tabuladores) o CSV, con las columnas en otro orden', () => {
  const tab = 'Fecha\tMateria\tHora\tLlamado\tPlanes\n25/11/2026\tQuímica General\t14:00\t1\t2018, 2026\n';
  const csv = 'materia;llamado;fecha;hora\nQuímica General;1;25/11/2026;14:00\n';
  const coma = 'materia,llamado,fecha,hora,aula,planes\n"Química General",1,25/11/2026,14:00,,"2018, 2026"\n';
  for (const t of [tab, csv, coma]) {
    const L = leerFormatoFinales(t, CTX);
    assert.equal(L.filas.length, 1, t);
    assert.equal(L.filas[0].datos.fecha, '2026-11-25');
    assert.equal(L.filas[0].datos.hora, '14:00');
  }
  assert.deepEqual(leerFormatoFinales(coma, CTX).filas[0].datos.planes, [2018, 2026]);
});

test('lo que no se entiende queda para revisar, con su renglón y su motivo', () => {
  const motivo = (fila: string) => finales(fila).pendientes[0]?.motivos.join(' ');
  assert.match(motivo('Física I | 1 | 31/11/2026 | 14:00 | - | 2018 | no'), /"31\/11\/2026" no existe/);
  assert.match(motivo('Física I | 1 | 30/02/2027 | 14:00 | - | 2018 | no'), /no existe/);
  assert.match(motivo('Física I | 1 | 11/25/2026 | 14:00 | - | 2018 | no'), /no existe/);
  assert.match(motivo('Física I | 1 | a confirmar | 14:00 | - | 2018 | no'), /No entendimos la fecha/);
  assert.match(motivo('Física I | 1 | - | 14:00 | - | 2018 | no'), /Falta la fecha/);
  assert.match(motivo('Física I | 1 | martes 25/11/2026 | 14:00 | - | 2018 | no'), /Dice martes, pero el 25\/11\/2026 es miércoles/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 1?:00 | - | 2018 | no'), /No se lee la hora/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 25:00 | - | 2018 | no'), /No entendimos la hora/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 02:00 | - | 2018 | no'), /02:00 no parece/);
  assert.match(motivo('Física I | 7 | 25/11/2026 | 14:00 | - | 2018 | no'), /No entendimos el llamado "7"/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 14:00 | - | IQ | no'), /No entendimos el plan/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 14:00 | - | 2018 | tal vez'), /va sí o no/);
  assert.match(motivo('? | 1 | 25/11/2026 | 14:00 | - | 2018 | no'), /No se lee la materia/);
  assert.match(motivo('Física I | 25/11/2026 | 14:00'), /No entendimos el llamado/);
  assert.match(motivo(`Física I | 1 | 25/11/2026 | 14:00 | ${'x'.repeat(61)} | 2018 | no`), /aula es muy largo/);
  assert.match(motivo('Física I | 1 | 25/11/2026 | 14:00 | - | 2018 | no | sobra'), /Trae 8 datos y van 7/);
  const L = finales('Física I | 1 | 25/11/2026 | 14:00 | - | 2018 | no\nFísica II | 1 | ? | 14:00 | - | 2018 | no');
  assert.equal(L.pendientes[0].renglon, 6);
  assert.equal(L.pendientes[0].datos.materia, 'Física II');
  assert.equal(L.pendientes[0].datos.hora, '14:00');
});

test('clases: horas al revés, día que no es, varios días en un renglón y tipos', () => {
  const motivo = (fila: string) => clases(fila).pendientes[0]?.motivos.join(' ');
  assert.match(motivo('Física I | 2 | - | lunes | 10:00 | 08:00 | teoría | -'), /al revés/);
  assert.match(motivo('Física I | 2 | - | feriado | 08:00 | 10:00 | teoría | -'), /No entendimos el día/);
  assert.match(motivo('Física I | 2 | - | lunes | 08:00 | - | teoría | -'), /Falta a qué hora termina/);
  assert.match(motivo('Física I | veinte | - | lunes | 08:00 | 10:00 | teoría | -'), /No entendimos el nivel/);
  assert.match(motivo('Física I | 2 | - | lunes | 08:00 | 10:00 | seminario | -'), /No entendimos el tipo/);
  const L = clases('Física I | 2.º nivel | Sección A | LUN y MIÉ | 7:30 | 9:30 | T | Aula 5\nCálculo II | II | única | sábado | 07:30 | 09:30 | (RP) |\nÁlgebra Lineal | 2 | b | Viernes | 07:30 | 09:30 | Práctica de laboratorio | Lab. 2');
  assert.deepEqual(L.pendientes, []);
  assert.deepEqual(L.filas.map((f) => Object.values(f.datos).map(String).join(';')), [
    'Física I;2;A;1;07:30;09:30;teoria;Aula 5',
    'Física I;2;A;3;07:30;09:30;teoria;Aula 5',
    'Cálculo II;2;Única;6;07:30;09:30;rp;null',
    'Álgebra Lineal;2;B;5;07:30;09:30;laboratorio;Lab. 2',
  ]);
});

test('materias: reconoce tildes, abreviaturas, números y códigos; lo dudoso lo pregunta una vez por nombre', () => {
  const L = finales(['QUIMICA GENERAL', 'Calculo 1', 'Qca. Analítica II', 'IQ-07 Ecuaciones Diferenciales', 'Optativa 1: Portugués'].map((m) => `${m} | 1 | 25/11/2026 | 14:00 | - | 2018 | no`).join('\n'));
  assert.deepEqual(L.filas.map((f) => f.datos.materia), ['Química General', 'Cálculo I', 'Química Analítica II', 'Ecuaciones Diferenciales', 'Portugués']);
  const D = finales('Termodinamca I | 1 | 25/11/2026 | 14:00 | - | 2018 | no\nTermodinamca I | 2 | 10/12/2026 | 14:00 | - | 2018 | no\nFísica | 1 | 26/11/2026 | 14:00 | - | 2018 | no\nAstronomía | 1 | 27/11/2026 | 14:00 | - | 2018 | no');
  assert.equal(D.filas.length, 0);
  assert.deepEqual(D.nombres.map((n) => [n.escrito, n.sugerida, n.filas.length]), [['Termodinamca I', 'Termodinámica I', 2], ['Física', null, 1], ['Astronomía', null, 1]]);
  const lista = patrones(FICHAS.map((f) => f.nombre));
  // Con otro número no se ofrece nada: sería otra materia.
  assert.equal(sugerirMateria('Física IV', lista), null);
  assert.equal(sugerirMateria('Quimica Organca', lista), 'Química Orgánica');
});

test('planes: solo los que se cargan, y lo que queda afuera se cuenta', () => {
  const filas = 'Física I | 1 | 25/11/2026 | 14:00 | - | 2008 | no\nFísica I | 1 | 26/11/2026 | 14:00 | - | 2008, 2018 | no\nFísica I | 1 | 27/11/2026 | 14:00 | - | 2026 | no';
  const L = finales(filas);
  assert.deepEqual(L.filas.map((f) => f.datos.planes), [[2018], [2026]]);
  assert.deepEqual([...L.otrosPlanes], [[2008, 1]]);
  assert.match(resumenLectura('finales', L), /1 es del Plan 2008 y no se carga\./);
  assert.deepEqual([...finales(filas, { planes: [2018] }).otrosPlanes], [[2008, 1], [2026, 1]]);
  // Clases: cada bloque dice su plan.
  const dos = `${CAB_C}Física I | 2 | - | lunes | 08:00 | 10:00 | teoría | -\nFIN\n${CAB_C.replace('2018', '2026')}Cálculo II | 2 | - | lunes | 08:00 | 10:00 | teoría | -\nFIN`;
  const C = leerFormatoClases(dos, { ...CTX, planes: [2018] });
  assert.deepEqual(C.filas.map((f) => f.datos.materia), ['Física I']);
  assert.deepEqual([...C.otrosPlanes], [[2026, 1]]);
});

test('repetidos, cortado, en partes y renglones que no son filas', () => {
  const f = 'Física I | 1 | 25/11/2026 | 14:00 | - | 2018 | no';
  const L = finales(`${f}\nSEGUNDO NIVEL\n${f}\n${f}`);
  assert.equal(L.filas.length, 1);
  assert.equal(L.repetidos, 2);
  assert.deepEqual(L.sinUsar.map((x) => x.texto), ['SEGUNDO NIVEL']);
  assert.equal(L.total, 3);
  assert.equal(leerFormatoFinales(`${CAB_F}${f}`, CTX).cortado, true);
  assert.equal(leerFormatoFinales(`${CAB_F}${f}\nCONTINÚA`, CTX).cortado, true);
  const partes = leerFormatoFinales(`${CAB_F}${f}\nCONTINÚA\n${CAB_F}${f.replace('Física I ', 'Física II ')}\nFIN`, CTX);
  assert.equal(partes.cortado, false);
  assert.equal(partes.filas.length, 2);
});

test('lo pegado no sirve: dice qué hacer', () => {
  const e = (t: string, ctx: Partial<ContextoFormato> = {}) => leerFormatoFinales(t, { ...CTX, ...ctx }).error ?? '';
  assert.match(e(''), /No hay nada/);
  assert.match(e('Hola, ¿cómo estás?'), /No encontramos el formato/);
  assert.match(e(lee('formato-clases-iq.txt')), /es un horario de clases/);
  assert.match(leerFormatoClases(lee('formato-finales-iq.txt'), CTX).error ?? '', /son fechas de finales/);
  assert.match(e(CAB_F.replace('V1', 'V2')), /versión más nueva/);
  assert.match(e(`${CAB_F}FIN`), /ninguna fila/);
  assert.match(e(lee('formato-finales-iq.txt'), { carreraId: 'b' }), /El texto es de Ingeniería Química y elegiste Bioquímica/);
  assert.match(e('x'.repeat(400_001)), /demasiado largo/);
  const pedido = pedidoParaIA('finales', { carrera: 'Ingeniería Química', fichas: FICHAS, planes: [2018, 2026] });
  assert.match(e(pedido), /Eso es el pedido, no la respuesta/);
  // Toda la charla copiada: el pedido no cuenta.
  assert.equal(leerFormatoFinales(`${pedido}\n\n${lee('formato-finales-iq.txt')}`, CTX).total, 25);
  assert.match(e(plantilla('finales', { carrera: 'Ingeniería Química' })), /ninguna fila/);
});

test('el pedido y la plantilla: formato, materias de los planes elegidos y nada con punto centrado', () => {
  const p = pedidoParaIA('clases', { carrera: 'Ingeniería Química', fichas: FICHAS, planes: [2018] });
  assert.match(p, /Transcribí solo las hojas del Plan 2018, de todos los niveles\./);
  assert.match(p, /Nivel 2: Física I; Álgebra Lineal; Química Inorgánica; Cálculo II; Seminario II/);
  assert.doesNotMatch(p, /Plan 2026/);
  for (const t of ['finales', 'clases'] as const) for (const x of [pedidoParaIA(t, { carrera: 'X', fichas: FICHAS, planes: [2018, 2026] }), plantilla(t, { carrera: 'X' })]) assert.doesNotMatch(x, /[·•]/);
  // La plantilla completada se lee.
  const m = plantilla('clases', { carrera: 'Ingeniería Química', plan: 2018 }).replace('\n\nFIN', '\nFísica I | 2 | - | lunes | 08:00 | 10:00\nFIN');
  assert.equal(leerFormatoClases(m, { ...CTX, planes: [2018] }).filas.length, 1);
});

test('la IA deja la indicación del período sin completar o repite el ejemplo', () => {
  const L = leerFormatoFinales(CAB_F.replace('Segundo semestre 2026', '(como figura en el documento, por ejemplo: Segundo semestre 2026)') + 'Materia de ejemplo | 1 | 25/11/2026 | 14:00 | Aula 12 | 2018 | no\nFísica I | 1 | 25/11/2026 | 14:00 | - | 2018 | no\nFIN', CTX);
  assert.equal(L.periodo, null);
  assert.equal(L.total, 1);
});

test('período, título y carrera del encabezado', () => {
  assert.deepEqual(leerPeriodo('SEGUNDO SEMESTRE 2026'), { semestre: 2, anio: 2026 });
  assert.deepEqual(leerPeriodo('2do. Semestre - Año 2026'), { semestre: 2, anio: 2026 });
  assert.deepEqual(leerPeriodo('1.er período académico 2027'), { semestre: 1, anio: 2027 });
  assert.deepEqual(leerPeriodo('Diciembre 2026 / Febrero 2027'), { semestre: 2, anio: 2026 });
  assert.deepEqual(leerPeriodo('Febrero 2027'), { semestre: 2, anio: 2026 });
  assert.equal(leerPeriodo('2026'), null);
  assert.equal(tituloDelFormato('finales', { semestre: 2, anio: 2026 }), 'Horario de finales - 2.º semestre 2026');
  assert.equal(carreraEscrita('Hola\n**Carrera:** Ingeniería Química\n'), 'Ingeniería Química');
  assert.equal(carreraDelFormato('ingenieria quimica', CARRERAS), 'iq');
  assert.equal(carreraDelFormato('IQ', CARRERAS), 'iq');
  assert.equal(carreraDelFormato('Química', CARRERAS), null);
});

test('rarezas: domingo, dos fechas, orden, año y plan; no inventa en lo normal', () => {
  const f = (clave: string, materia: string, llamado: number, fecha: string, extra = {}) => ({ clave, materia, llamado, fecha, hora: '14:00', planes: [2018], opuesto: false, ...extra });
  const de = (l: ReturnType<typeof f>[]) => revisarFinales(l, { fichas: FICHAS, periodo: { semestre: 2, anio: 2026 } }).map((r) => `${r.fila}: ${r.motivo}`);
  assert.deepEqual(de([f('a', 'Física I', 1, '2026-11-25'), f('b', 'Física I', 2, '2026-12-10'), f('c', 'Física I', 3, '2027-02-10')]), []);
  assert.deepEqual(de([f('a', 'Física I', 1, '2026-11-29')]), ['a: Física I: el 29/11/2026 es domingo.']);
  assert.match(de([f('a', 'Física I', 1, '2026-11-25'), f('b', 'Física I', 1, '2026-11-26')])[0], /^b: .*dos fechas para el 1\.er llamado: 25\/11\/2026 y 26\/11\/2026/);
  // Cada plan con su fecha, o normal y opuesto, no es un error.
  assert.deepEqual(de([f('a', 'Física I', 1, '2026-11-25'), f('b', 'Física I', 1, '2026-11-26', { planes: [2026] })]), []);
  assert.deepEqual(de([f('a', 'Física I', 1, '2026-11-25'), f('b', 'Física I', 1, '2026-11-26', { opuesto: true })]), []);
  assert.match(de([f('a', 'Física I', 2, '2026-11-25'), f('b', 'Física I', 1, '2026-12-10')])[0], /es después del 2\.º llamado/);
  assert.match(de([f('a', 'Física I', 3, '2026-02-10')])[0], /no cae en los finales del 2\.º semestre 2026/);
  assert.match(de([f('a', 'Reactores Químicos', 1, '2026-11-25')])[0], /no está en el Plan 2018/);
});

test('rarezas de clases y lo que no aparece', () => {
  const c = (clave: string, materia: string, dia_semana: number, hora_inicio: string, hora_fin: string, extra = {}) => ({ clave, materia, nivel: 2, seccion: null, dia_semana, hora_inicio, hora_fin, ...extra });
  assert.deepEqual(revisarClases([c('a', 'Física I', 1, '08:00', '10:00'), c('b', 'Física I', 1, '10:00', '12:00')]), []);
  assert.deepEqual(revisarClases([c('a', 'Física I', 1, '08:00', '10:00'), c('b', 'Física I', 1, '09:00', '12:00'), c('d', 'Cálculo II', 2, '07:00', '17:00')]).map((r) => r.fila), ['b', 'd']);
  // Dos secciones a la misma hora son normales.
  assert.deepEqual(revisarClases([c('a', 'Física I', 1, '08:00', '10:00', { seccion: 'A' }), c('b', 'Física I', 1, '08:00', '10:00', { seccion: 'B' })]), []);
  const m = paraMirarClases([c('a', 'Física I', 1, '08:00', '10:00'), c('b', 'Cálculo II', 1, '09:00', '11:00')], FICHAS, 2018);
  assert.match(m[0], /se pisan: Física I y Cálculo II, lunes/);
  assert.match(m[1], /^En 2\.º nivel no aparecen: Álgebra Lineal, Química Inorgánica, Seminario II\.$/);
  const L = leerFormatoFinales(lee('formato-finales-iq.txt'), CTX);
  const f = paraMirarFinales(renumerar(comoFilas(L.filas)).filter((x) => x.fecha !== '2027-02-03'), FICHAS, [2018]);
  assert.match(f[0], /La mayoría tiene 3 llamados\. Tienen menos: Química General \(2\)/);
  assert.match(f[1], /Del Plan 2018 no aparecen \d+ materias: /);
});

test('renumerar: una fecha que faltaba corre a las demás, y lo escrito a mano no se toca', () => {
  const f = (fecha: string, llamado: number, auto: boolean) => ({ materia: 'Física I', fecha, llamado, auto });
  assert.deepEqual(renumerar([f('2026-12-10', 1, true), f('2027-02-10', 2, true), f('2026-11-25', 1, true)]).map((x) => x.llamado), [2, 3, 1]);
  assert.deepEqual(renumerar([f('2026-12-10', 3, false)]).map((x) => x.llamado), [3]);
});

/* ───────────── Planillas publicadas en qui.una.py (30/12/2026) ───────────── */

test('finales: la planilla publicada entera, fila por fila, con el llamado de la columna "Per."', () => {
  const texto = lee('formato-finales-iq-real.txt');
  const L = leerFormatoFinales(texto, CTX);
  assert.equal(L.error, null);
  assert.equal(L.total, 168);
  assert.deepEqual([...L.otrosPlanes], [[2008, 50]]);
  assert.deepEqual([L.pendientes.length, L.nombres.length, L.sinUsar.length, L.repetidos, L.avisos.length], [0, 0, 0, 0, 0]);
  // Cada renglón de los planes 2018 y 2026 está en una fila, con todos sus datos.
  const filas = texto.split('\n').filter((r) => /\| 20(18|26) \|/.test(r));
  assert.equal(filas.length, 118);
  for (const r of filas) {
    const [materia, llamado, fecha, hora, , plan, opuesto] = r.split(' | ');
    const [d, m] = fecha.split('/');
    const f = L.filas.filter((x) => x.datos.materia === materia && x.datos.fecha === `2027-${m}-${d}` && x.datos.planes.includes(Number(plan)));
    assert.equal(f.length, 1, r);
    assert.deepEqual([f[0].datos.llamado, f[0].datos.hora, f[0].datos.opuesto], [Number(llamado), hora, opuesto === 'sí'], r);
  }
  // 16 mesas valen para los dos planes.
  assert.equal(L.filas.length, 102);
  // Es solo del 2.º y 3.er llamado: ninguno pasa a ser el 1.º.
  assert.deepEqual([...new Set(renumerar(comoFilas(L.filas)).map((f) => f.llamado))].sort(), [2, 3]);
  assert.deepEqual(revisarFinales(comoFilas(L.filas), { fichas: FICHAS, periodo: L.periodo }), []);
});

test('clases: la planilla publicada de Nutrición, con sus optativas', () => {
  const N = [...malla('N-2018')];
  const texto = lee('formato-clases-n-real.txt');
  const L = leerFormatoClases(texto, { ...CTX, fichas: N, planes: [2018], carreraId: 'n', carreras: [...CARRERAS, { id: 'n', nombre: 'Nutrición', sigla: 'N' }] });
  assert.equal(L.error, null);
  assert.deepEqual([L.total, L.filas.length, L.pendientes.length, L.sinUsar.length], [47, 42, 0, 0]);
  // La única que la malla escribe distinto se pregunta una vez.
  assert.deepEqual(L.nombres.map((n) => [n.escrito, n.sugerida, n.filas.length]), [['Práctica Profesional Área Clínica - Hospitalaria', 'Práctica Profesional Área Nutrición Clínica-Hospitalaria', 5]]);
  assert.ok(['Sistema de Intercambio', 'Nutrición del Adulto Mayor', 'Redacción Científica'].every((m) => L.filas.some((f) => f.datos.materia === m)));
  const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes'];
  const leidas = [...L.filas, ...L.nombres[0].filas].map(({ datos: d }) => `${d.nivel} | - | ${DIAS[d.dia!]} | ${d.inicio} | ${d.fin} | ${d.tipo === 'teoria' ? 'teoría' : '-'} | -`).sort();
  assert.deepEqual(leidas, texto.split('\n').filter((r) => /\| \d+ \| - \|/.test(r)).map((r) => r.slice(r.indexOf('|') + 2)).sort());
});

test('la planilla copiada tal cual, con sus propios títulos', () => {
  const L = leerFormatoFinales(`Carrera: Ingeniería Química
| Cod. | Asignaturas | Carr./Plan | Niv. | Área | Tipo de Asignatura | Dpto. | Per. | Fecha | Hora | Interventor |
|---|---|---|---|---|---|---|---|---|---|---|
| IQ001 | Química General | IQ2018 | 1 | IQ | SEMESTRE OPUESTO | Q | 2 | 02-feb | 13:00 | X |
| IQ-06 | Álgebra Lineal | IQ2026 | 2 | IQ | PLAN 2026 | CE | 3 | 15-feb | 08:00 | X |
| 856 | Bioquímica | IQ2008-10 | 4 | IQ | SEMESTRE OPUESTO | CB | 2 | 01-feb | 13:00 | X |
| IQ070 | Inglés Técnico I | IQ2018 | 12 | IQ | OPTATIVAS | EC | 2 | 02-feb | 14:00 | X |`, CTX);
  assert.deepEqual(L.filas.map(({ datos: d }) => [d.materia, d.llamado, d.fecha, d.hora, d.planes, d.opuesto]), [
    ['Química General', 2, '2027-02-02', '13:00', [2018], true],
    ['Álgebra Lineal', 3, '2027-02-15', '08:00', [2026], false],
    ['Inglés Técnico I', 2, '2027-02-02', '14:00', [2018], false],
  ]);
  assert.deepEqual([...L.otrosPlanes], [[2008, 1]]);
});

/* ───────────── Auditoría del 30/12 ───────────── */

test('varias fechas en una celda: ninguna se pierde ni se carga sola (H1)', () => {
  const con = (fecha: string) => finales(`Física I | - | ${fecha} | 14:00 | - | 2018 | no`);
  for (const [celda, fechas] of [
    ['25/11/2026, 09/12/2026, 03/02/2027', ['2026-11-25', '2026-12-09', '2027-02-03']],
    ['25/11 y 27/11', ['2026-11-25', '2026-11-27']],
    ['25/11/2026 / 09/12/2026', ['2026-11-25', '2026-12-09']],
    ['25/11/2026; 09/12/2026', ['2026-11-25', '2026-12-09']],
    ['25 de noviembre y 9 de diciembre', ['2026-11-25', '2026-12-09']],
    ['25/11/2026 (2018) 27/11/2026 (2026)', [null]],
    ['25 y 27/11/2026', [null]],
    ['25/11/2026 09/12/2026', [null]],
  ] as [string, (string | null)[]][]) {
    const L = con(celda);
    assert.equal(L.filas.length, 0, celda);
    assert.deepEqual(L.pendientes.map((p) => p.datos.fecha), fechas, celda);
    assert.ok(L.pendientes.every((p) => /más de una fecha/.test(p.motivos.join(' '))), celda);
  }
  // Lo que acompaña a una sola fecha no molesta.
  for (const celda of ['miércoles 25/11/2026', '25/11/2026 14:00', '25/11/2026 14 hs', 'mié 25 de noviembre de 2026', '25-nov', '2026-11-25', '25/11/26']) assert.equal(con(celda).filas[0]?.datos.fecha, '2026-11-25', celda);
});

test('el plan abreviado no se pierde: "2018/26" (H1)', () => {
  const con = (plan: string) => finales(`Cálculo I | 1 | 25/11/2026 | 14:00 | - | ${plan} | no`);
  for (const p of ['2018/26', '2018 y 26', '2018-26']) assert.match(con(p).pendientes[0]?.motivos.join(' ') ?? '', /No entendimos el plan/, p);
  assert.deepEqual(con('2018, 2026').filas[0].datos.planes, [2018, 2026]);
  // Así escribe la facultad el plan 2008: no es un segundo plan.
  assert.deepEqual([...con('IQ2008-10').otrosPlanes], [[2008, 1]]);
});

test('avisos que quedan a la vista: cortado, CONTINÚA y otra carrera', () => {
  const fila = 'Cálculo I | 1 | 25/11/2026 | 14:00 | - | 2018 | no';
  assert.deepEqual(finales(fila).avisos, []);
  for (const fin of ['', '\nCONTINÚA', '\nCONTINUA']) {
    const L = leerFormatoFinales(CAB_F + fila + fin, CTX);
    assert.equal(L.cortado, true);
    assert.match(L.avisos[0], /Puede faltar una parte/);
  }
  const otra = leerFormatoFinales(`${CAB_F.replace('Ingeniería Química', 'Lic. en Nutrición')}${fila}\nFIN`, CTX);
  assert.deepEqual([otra.error, otra.avisos], [null, ['El texto dice "Lic. en Nutrición" y estás cargando Ingeniería Química.']]);
});

test('filas antes de saber las columnas: se cuentan entre lo que no se usó', () => {
  const L = leerFormatoFinales('Cálculo I | 1 | 25/11/2026 | 14:00 | - | 2018\nFísica I | 1 | 26/11/2026 | 14:00 | - | 2018 | no\nFIN', CTX);
  assert.deepEqual([L.filas.length, L.sinUsar.map((x) => x.texto)], [1, ['Cálculo I | 1 | 25/11/2026 | 14:00 | - | 2018']]);
});

test('lo que la IA dice que no ve no se publica como aula', () => {
  for (const aula of ['borroso', '[no visible]', 'no se distingue']) assert.deepEqual(finales(`Cálculo I | 1 | 25/11/2026 | 14:00 | ${aula} | 2018 | no`).pendientes[0]?.motivos, ['No se lee el aula.'], aula);
});

test('una materia con otra palabra no se ofrece como la de la malla', () => {
  const l = patrones(['Química Inorgánica', 'Nutrición del Adulto', 'Cálculo I']);
  assert.equal(sugerirMateria('Química Inorgánica Avanzada', l), null);
  assert.equal(sugerirMateria('Nutrición del Adulto Mayor', l), null);
  assert.equal(sugerirMateria('Quimica Inorganca', l), 'Química Inorgánica');
});

test('un llamado escrito no se renumera aunque otro de la materia sea automático', () => {
  const f = (fecha: string, llamado: number, auto: boolean) => ({ materia: 'Física I', fecha, llamado, auto });
  assert.deepEqual(renumerar([f('2027-02-04', 2, false), f('2027-02-18', 1, true)]).map((x) => x.llamado), [2, 2]);
  assert.deepEqual(renumerar([f('2027-02-04', 3, false), f('2027-02-18', 1, true)])[0].llamado, 3);
});

test('guardar un horario publicado con renglones sin resolver pide el segundo toque; un borrador no', () => {
  const h = { que: 'fechas' as const, publicado: true, sinCompletar: 2, hayPdf: true };
  assert.equal(avisoAntesDe('guardar', h), 'Falta resolver 2: los estudiantes no van a ver esas fechas, aunque hoy las vean. Los llamados pueden quedar mal numerados. Tocá de nuevo para guardar igual.');
  assert.equal(avisoAntesDe('guardar', { ...h, que: 'clases' }), 'Falta resolver 2: los estudiantes no van a ver esas clases, aunque hoy las vean. Tocá de nuevo para guardar igual.');
  assert.equal(avisoAntesDe('guardar', { ...h, publicado: false }), null, 'borrador');
  assert.equal(avisoAntesDe('guardar', { ...h, sinCompletar: 0, hayPdf: false }), null, 'nada sin resolver');
  assert.equal(avisoAntesDe('ocultar', h), null);
  assert.match(avisoAntesDe('publicar', { ...h, publicado: false })!, /Falta resolver 2: no se publican.*publicar igual/);
  assert.match(avisoAntesDe('publicar', { ...h, publicado: false, sinCompletar: 0, hayPdf: false })!, /^Falta el PDF original/);
  assert.equal(avisoAntesDe('publicar', { ...h, publicado: false, sinCompletar: 0 }), null);
});

test('un nombre a medias de la malla se pregunta aparte de las optativas', () => {
  const L = leerFormatoFinales(`PORTAL FCQ - FINALES - V1
Carrera: Ingeniería Química
Período: Segundo semestre 2026
materia | llamado | fecha | hora | aula | planes | opuesto
Física | 1 | 25/11/2026 | 08:00 | - | 2018 | no
Termodinámica | 1 | 26/11/2026 | 08:00 | - | 2018 | no
Fotografía Aérea | 1 | 27/11/2026 | 08:00 | - | 2018 | no
FIN`, CTX);
  assert.deepEqual(L.nombres.map((n) => [n.escrito, n.sugerida, n.incompleto]), [['Física', null, true], ['Termodinámica', null, true], ['Fotografía Aérea', null, false]]);
});

test('una fecha con punto al final se lee igual', () => {
  const fechaDe = (f: string) => leerFormatoFinales(`PORTAL FCQ - FINALES - V1
Carrera: Ingeniería Química
Período: Segundo semestre 2026
materia | llamado | fecha | hora | aula | planes | opuesto
Química General | 1 | ${f} | 08:00 | - | 2018 | no
FIN`, CTX).filas[0]?.datos.fecha;
  for (const f of ['25/11/2026.', '25/11/2026 .', '25/11/2026,', '25/11.', '25 de nov.']) assert.equal(fechaDe(f), '2026-11-25', f);
});

test('agregar la fila que falta guarda el llamado que dice el PDF, no el de contar fechas', () => {
  const pdf = (per: boolean) => finalesDelPdf(`HORARIO DE EXÁMENES FINALES SEGUNDO SEMESTRE 2026 - INGENIERÍA QUÍMICA
Cod.   Asignatura   Carr./Plan   Niv.   Área   Tipo   Dpto.   Per.   Fecha   Hora
${[['IQ001   Química General', 2, '02-feb'], ['IQ001   Química General', 3, '16-feb'], ['IQ003   Cálculo I', 2, '29-ene'], ['IQ003   Cálculo I', 3, '12-feb'], ['IQ002   Geometría Analítica', 2, '04-feb'], ['IQ002   Geometría Analítica', 3, '18-feb']].map(([m, n, f]) => `${m}   IQ2018   1   IQ   SEMESTRE OPUESTO   CE   ${per ? `${n}   ` : ''}${f}   08:00`).join('\n')}`, { fichas: FICHAS, hoy: CTX.hoy });
  // Carga todo menos lo que falta y toca "Agregar" en cada una, como la pantalla.
  const agregar = (faltan: (f: { materia: string | null; fecha: string }) => boolean, per = true) => {
    const doc = pdf(per);
    const cargadas = doc.filter((f) => !faltan(f)).map((f, i) => ({ clave: `r${i}`, materia: f.materia, llamado: f.llamado, auto: false, fecha: f.fecha, hora: f.hora, planes: f.planes }));
    const c = compararFinales(cargadas, doc);
    return c.faltan.map((x) => renumerar([...cargadas, { clave: 'n', ...filaQueFalta(x) }]).at(-1)!).map((f) => `${f.materia} ${f.llamado} ${f.fecha}`);
  };
  assert.deepEqual(agregar((f) => f.fecha === '2027-02-16'), ['Química General 3 2027-02-16'], 'con el 2.º escrito, el 3.º');
  assert.deepEqual(agregar((f) => f.fecha === '2027-02-02'), ['Química General 2 2027-02-02'], 'con el 3.º escrito, el 2.º');
  assert.deepEqual(agregar((f) => f.materia === 'Química General'), ['Química General 2 2027-02-02', 'Química General 3 2027-02-16'], 'la materia entera');
  // Si el PDF no lo dice, lo sigue numerando la app.
  assert.ok(pdf(false).every((f) => !f.llamadoEscrito));
  assert.deepEqual(agregar((f) => f.fecha === '2027-02-16', false), ['Química General 2 2027-02-16']);
});
