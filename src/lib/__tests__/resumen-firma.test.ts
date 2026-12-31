/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarFirma, promedioFirma, type Evaluacion } from '../firma.ts';
import { ASISTENCIA_SUPUESTA, ASISTENCIA_VACIA, asistenciaDePorcentaje, asistenciaEnUnaLinea, marcarCumplida } from '../firma-carga.ts';
import { cuandoRinde } from '../elegir-finales.ts';
import { aplicarRecuperatorio, aplicarRegularizacion } from '../reglamento-fcq.ts';
import { resumenDeFirma } from '../resumen-firma.ts';
import { lecturaDeFirma, lecturaEnTexto } from '../lectura-firma.ts';

const REGLA = { minimoTeoria: 50, minimoLaboratorio: 60, minimoAsistencia: 60, minimoAsistenciaLab: 100, modoLaboratorio: 'separado' as const };
const ASIS = { clasesDictadas: 1, clasesAsistidas: 1, clasesTotales: 0 };
const ev = (componente: 'teoria' | 'laboratorio', p: number | null): Evaluacion => ({ nombre: 'x', componente, ponderacion: 50, porcentaje: p, rendida: p != null });
const ver = (evaluaciones: Evaluacion[], o: { lab?: boolean; asistencia?: typeof ASIS; recuperado?: boolean; soloLaboratorio?: boolean; faltos?: number } = {}) => {
  const r = evaluarFirma({ regla: REGLA, tieneLaboratorio: !!o.lab, evaluaciones, asistencia: o.asistencia ?? ASIS, asistenciaLab: ASIS, recuperado: o.recuperado, soloLaboratorio: o.soloLaboratorio });
  const x = resumenDeFirma(r, { alcanza: r.firma, recuperado: o.recuperado, completa: evaluaciones.every((e) => e.rendida), faltos: o.faltos });
  return { ...x, titulo: x.titulo.replace(/\u00a0/g, ' '), detalle: x.detalle?.replace(/\u00a0/g, ' ') ?? null };
};

test('dice cuánto falta y cuánto hay que sacar en lo que queda', () => {
  const x = ver([ev('teoria', 38), ev('teoria', null)]);
  assert.equal(x.titulo, 'Te falta 12 % para la firma');
  assert.equal(x.detalle, 'Llegás si sacás 62 % o más en lo que te queda.');
  assert.deepEqual(x.barras, [{ nombre: null, vas: 38, necesitas: 50 }]);
});

test('nunca redondea a favor: con 49,96 no dice que vas 50', () => {
  const x = ver([ev('teoria', 49.96), ev('teoria', null)]);
  assert.equal(x.barras[0].vas, 49.9);
  assert.equal(x.titulo, 'Te falta 0,1 % para la firma');
});

test('con laboratorio, cada parte con su mínimo', () => {
  const falta = ver([ev('teoria', 40), ev('teoria', null), ev('laboratorio', 70)], { lab: true });
  assert.equal(falta.titulo, 'Te falta 10 % en teoría para la firma');
  assert.deepEqual(falta.barras.map((b) => [b.nombre, b.vas, b.necesitas]), [['Teoría', 40, 50], ['Laboratorio', 70, 60]]);
  assert.equal(ver([ev('teoria', 80), ev('teoria', 70)], { lab: true }).titulo, 'Te falta cargar el laboratorio');
  assert.equal(ver([], { lab: true }).detalle, 'Para la firma necesitás 50 % en teoría y 60 % en laboratorio.');
  assert.equal(ver([ev('laboratorio', null)], { lab: true, soloLaboratorio: true }).detalle, 'Para la firma necesitás 60 %.');
});

test('sin notas, con todo aprobado, sin salida y sin asistencia', () => {
  assert.equal(ver([ev('teoria', null), ev('teoria', null)]).titulo, 'Todavía no cargaste parciales');
  assert.equal(ver([ev('teoria', 60), ev('teoria', 60)]).titulo, 'Ya llegás a la firma');
  assert.equal(ver([ev('teoria', 60), ev('teoria', null)]).titulo, 'Tus parciales van bien para la firma');
  assert.equal(ver([ev('teoria', 30), ev('teoria', 40)]).titulo, 'Con estos parciales todavía no llegás a la firma');
  assert.equal(ver([ev('teoria', 60), ev('teoria', 60)], { asistencia: { clasesDictadas: 10, clasesAsistidas: 2, clasesTotales: 0 } }).titulo, 'Te falta asistencia para la firma');
});

test('con el Recu usado no se le pide a la teoría sola un mínimo que ya no tiene', () => {
  const x = ver([ev('teoria', 40), ev('teoria', 42)], { recuperado: true });
  assert.equal(x.titulo, 'Con estos parciales todavía no llegás a la firma');
  assert.deepEqual(x.barras, []);
});

test('la asistencia en una línea: marcada, contada, en porcentaje o sin cargar', () => {
  const a = (clases_dictadas: number, clases_asistidas: number, origen: string | null, clases_totales: number | null = 0) => ({ clases_dictadas, clases_asistidas, clases_totales, origen });
  assert.equal(asistenciaEnUnaLinea(null), null);
  assert.equal(asistenciaEnUnaLinea({ ...ASISTENCIA_SUPUESTA }), null);
  assert.equal(asistenciaEnUnaLinea(marcarCumplida({ ...ASISTENCIA_VACIA })), 'cumplida');
  assert.equal(asistenciaEnUnaLinea(a(12, 10, 'contada')), 'fuiste a 10 de 12');
  assert.equal(asistenciaEnUnaLinea(asistenciaDePorcentaje(85.5)), '85,5\u00a0%');
});

test('la fecha de un final en la ficha', () => {
  assert.equal(cuandoRinde({ fecha: '2027-02-02', hora: '13:00:00', aula: null }), 'Mar 2 de febrero, 13:00');
  assert.equal(cuandoRinde({ fecha: '2027-02-06', hora: null, aula: 'Aula 7' }), 'Sáb 6 de febrero, sin hora - Aula 7');
});

test('con el mínimo asegurado pero una nota sin cargar, dice qué falta para guardarla', () => {
  for (const [notas, o] of [[[80, 80, null], {}], [[100, null], {}], [[80, 80, null], { lab: true }]] as const) {
    const x = ver([...notas.map((n) => ev('teoria', n)), ...('lab' in o ? [ev('laboratorio', 70)] : [])], o);
    assert.equal(x.titulo, 'Tus parciales ya alcanzan para la firma');
    assert.equal(x.detalle, 'Para guardarla, cargá lo que falta.');
  }
  assert.equal(ver([ev('teoria', 80), ev('teoria', 80), ev('teoria', null)], { faltos: 1 }).detalle, 'Para guardarla, cargá tu Regu por el parcial al que faltaste.');
  assert.equal(ver([ev('teoria', 80), ev('teoria', null), ev('teoria', null)], { faltos: 2 }).titulo, 'Con dos ausencias no llegás a la firma');
});

test('siempre que dice que llegás, el promedio para guardarla existe; si no, hay un detalle', () => {
  const notas = [null, 10, 40, 60, 100];
  for (const a of notas) for (const b of notas) for (const c of notas) {
    const evs = [a, b, c].map((n) => ev('teoria', n));
    const r = evaluarFirma({ regla: REGLA, tieneLaboratorio: false, evaluaciones: evs, asistencia: ASIS });
    const x = ver(evs);
    if (x.titulo === 'Ya llegás a la firma') assert.notEqual(promedioFirma(r), null, `${a} ${b} ${c}`);
    else if (r.firma) assert.ok(x.detalle, `${a} ${b} ${c}`);
  }
});

type Asis = { clasesDictadas: number; clasesAsistidas: number; clasesTotales: number | null };
type EvF = Evaluacion & { falto?: boolean };
/** La lectura que usan la ficha, la lista de Firma, Parciales e Inicio, con la Regu y el Recu aplicados como al cargar las notas. */
function ficha(evs: EvF[], o: { lab?: boolean; opuesto?: boolean; asistencia?: Asis; asistenciaLab?: Asis; estado?: 'cursando' | 'pendiente' } = {}) {
  const rec = aplicarRecuperatorio(aplicarRegularizacion(evs).evaluaciones, REGLA.minimoTeoria);
  const l = lecturaDeFirma({
    regla: REGLA, cargadas: evs, evaluaciones: rec.evaluaciones.map((e) => ({ ...e, ponderacion: 1 })), asistencia: o.asistencia ?? null, asistenciaLab: o.asistenciaLab ?? null,
    recuperado: rec.recuperado, soloLaboratorio: false, tieneLaboratorio: !!o.lab, estado: o.estado ?? 'cursando', semestreOpuesto: o.opuesto, faltasLab: o.asistenciaLab ? o.asistenciaLab.clasesDictadas - o.asistenciaLab.clasesAsistidas : null,
  });
  return { ...l, firma: l.alcanza, titulo: l.resumen.titulo, detalle: l.resumen.detalle?.replace(/\u00a0/g, ' ') ?? null, texto: lecturaEnTexto(l).replace(/\u00a0/g, ' ') };
}
const T = (n: number | null | 'falto', nombre = 'Parcial'): EvF => ({ ...ev('teoria', typeof n === 'number' ? n : null), nombre, falto: n === 'falto' });
const RECU = T(100, 'Recuperatorio');
const YA_NO = /ya no llegás/;
const con = (evs: EvF[], x: number) => evs.map((e) => (e.rendida || e.falto ? e : { ...e, rendida: true, porcentaje: e.componente === 'teoria' ? x : 100 }));

test('20, 20 y el tercero por rendir: dice cuánto sacar para ir al Recu, y con eso y el Recu firma', () => {
  const x = ficha([T(20), T(20), T(null)]);
  assert.equal(x.titulo, 'Con los parciales solos no llegás a la firma');
  assert.equal(x.detalle, 'Podés ir al Recu si sacás 50 % o más en lo que te queda de teoría.');
  const seg = ficha([T(20), T(20), T(50)]).situacion;
  assert.equal(seg.tipo === 'queda' && seg.por, 'recu');
  assert.equal(ficha([T(20), T(20), T(50), T(80, 'Recuperatorio')]).firma, true);
  assert.equal(ficha([T(0), T(0), T(null)]).paraElRecu, 90);
  assert.equal(ficha([T(0), T(0), T(90), RECU]).firma, true);
});

test('cuando el Recu tampoco la salva, dice que ya no llegás', () => {
  const sin = (x: ReturnType<typeof ficha>) => {
    assert.equal(x.titulo, 'Con tus parciales ya no llegás a la firma');
    assert.equal(x.detalle, 'Ni con 100 % en lo que te queda alcanzás el mínimo.');
  };
  sin(ficha([T(20), T(20), T(null)], { opuesto: true })); // en el semestre opuesto no hay Recu (Art. 23)
  sin(ficha([T(0), T(0), T(0), T(null)])); // ni con 100 llega a 30
  sin(ficha([T(10), T(10), T(15), T(15), T(null)])); // llega a 30, pero ni con 100 en el Recu queda en 50
  sin(ficha([T(20), T(20), T('falto')])); // la Regu ocupa el lugar del parcial: 46,7
  sin(ficha([T(20), T(20), T(null), ev('laboratorio', 30)], { lab: true })); // laboratorio perdido
});

test('recorriendo notas: "ya no llegás" solo sale si no hay forma, y el número que dice abre el Recu', () => {
  const notas = [null, 0, 10, 20, 33.3, 45, 60, 100, 'falto'] as const;
  const grupos: (number | null | 'falto')[][] = [];
  for (const a of notas) for (const b of notas) {
    grupos.push([a, b]);
    for (const c of notas) { grupos.push([a, b, c]); for (const d of [null, 0, 20, 45] as const) grupos.push([a, b, c, d], [a, b, c, d, null]); }
  }
  let dichos = 0;
  let recus = 0;
  for (const g of grupos) for (const lab of [undefined, null, 40, 70]) for (const opuesto of [false, true]) {
    const evs = [...g.map((n) => T(n)), ...(lab === undefined ? [] : [ev('laboratorio', lab)])];
    const o = { lab: lab !== undefined, opuesto };
    const x = ficha(evs, o);
    const caso = `${g.join(', ')} lab ${lab} opuesto ${opuesto}`;
    const faltos = g.filter((n) => n === 'falto').length;
    if (faltos >= 2) continue;
    const todo = con(evs, 100);
    // Lo mejor que puede pasar: 100 en todo, solo, con la Regu o con el Recu.
    const puede = ficha(todo, o).firma || (faltos === 1 && ficha([...todo, T(100, 'Regularización')], o).firma) || (!opuesto && faltos === 0 && ficha([...todo, RECU], o).firma);
    if (YA_NO.test(x.titulo)) { dichos++; assert.equal(puede, false, caso); }
    if (x.paraElRecu != null) {
      recus++;
      assert.ok(puede && !opuesto, caso);
      const alSacar = (n: number) => ficha(con(evs, n), o).situacion;
      const si = alSacar(x.paraElRecu);
      assert.ok(si.tipo === 'queda' && si.por === 'recu', `${caso}: con ${x.paraElRecu} no ofrece el Recu`);
      if (x.paraElRecu > 0) { const no = alSacar(x.paraElRecu - 1); assert.ok(!(no.tipo === 'queda' && no.por === 'recu'), `${caso}: alcanzaba con menos`); }
    }
  }
  assert.ok(dichos > 100 && recus > 100, `${dichos} ${recus}`);
});

test('con dos ausencias siempre ofrece volver a cursar, aunque los rendidos aseguren el mínimo', () => {
  const notas = [null, 0, 30, 60, 90, 100];
  for (const a of notas) for (const b of notas) for (const lab of [undefined, null, 40, 100]) for (const estado of ['cursando', 'pendiente'] as const) {
    const evs = [T(a), T(b), T('falto'), T('falto'), ...(lab === undefined ? [] : [ev('laboratorio', lab)])];
    const x = ficha(evs, { lab: lab !== undefined, estado });
    const caso = `${a}, ${b}, dos ausencias, lab ${lab}, ${estado}`;
    assert.ok(x.situacion.tipo === 'perdida' && /Art\. 40/.test(x.situacion.motivo), caso);
    assert.equal(x.titulo, 'Con dos ausencias no llegás a la firma', caso);
    assert.match(x.detalle!, /Art\. 40/);
  }
  assert.equal(ficha([T(100), T(100), T('falto'), T('falto')]).firma, true); // el caso del auditor: el mínimo ya estaba asegurado
});

test('la lista de Firma dice lo mismo que la ficha: dos ausencias y el Recu por delante', () => {
  const dos = ficha([T(100), T(100), T('falto'), T('falto')]);
  assert.deepEqual([dos.llega, dos.semaforo], [false, 'rojo']);
  assert.equal(dos.texto, 'Con dos ausencias no llegás a la firma. La Regu sirve para un solo parcial (Art. 40).');
  const recu = ficha([T(20), T(20), T(null)]);
  assert.deepEqual([recu.llega, recu.semaforo], [false, 'amarillo']); // en riesgo, no perdida
  assert.equal(recu.texto, 'Con los parciales solos no llegás a la firma. Podés ir al Recu si sacás 50 % o más en lo que te queda de teoría.');
  assert.equal(ficha([T(20), T(20), T(50)]).semaforo, 'amarillo');
  assert.equal(ficha([T(20), T(20), T(null)], { opuesto: true }).semaforo, 'rojo');
  const ya = ficha([T(20), T(45)]);
  assert.deepEqual([ya.semaforo, ya.texto], ['amarillo', 'Con estos parciales todavía no llegás a la firma. Podés ir al Recu.']);
});

const IDEAL: Asis = { clasesDictadas: 10, clasesAsistidas: 10, clasesTotales: 20 };
const PASADA: Asis = { clasesDictadas: 20, clasesAsistidas: 5, clasesTotales: 22 };
const BAJA: Asis = { clasesDictadas: 10, clasesAsistidas: 4, clasesTotales: null };

test('sin ninguna nota no dice "Vas bien", con o sin asistencia y con o sin laboratorio', () => {
  for (const lab of [false, true]) for (const asistencia of [undefined, IDEAL]) for (const asistenciaLab of [undefined, IDEAL]) {
    const x = ficha([T(null), T(null), ...(lab ? [ev('laboratorio', null)] : [])], { lab, asistencia, asistenciaLab });
    assert.equal(x.semaforo, 'sin_datos');
    assert.match(x.texto, /^Todavía no cargaste parciales/);
  }
  assert.equal(ficha([T(60), T(null)]).semaforo, 'verde');
  assert.equal(ficha([T(null), T(null)], { asistencia: PASADA }).semaforo, 'rojo');
});

test('sin la asistencia cargada no afirma que cumple todo', () => {
  const supuesta = 'Tus parciales alcanzan. Damos por cumplida la asistencia mínima.';
  assert.equal(ficha([T(70), T(70)]).texto, supuesta);
  assert.match(ficha([T(70), T(70)], { asistencia: IDEAL }).texto, /^Hoy cumplís todo/);
  const lab = [T(70), T(70), ev('laboratorio', 80)];
  assert.equal(ficha(lab, { lab: true, asistencia: IDEAL }).texto, supuesta); // falta la de laboratorio
  assert.match(ficha(lab, { lab: true, asistencia: IDEAL, asistenciaLab: IDEAL }).texto, /^Hoy cumplís todo/);
});

test('con un parcial al que faltó todavía no llega, aunque el mínimo esté asegurado', () => {
  const x = ficha([T(80), T(80), T('falto')]);
  assert.deepEqual([x.llega, x.alcanza, x.semaforo], [false, true, 'verde']);
  assert.equal(x.texto, 'Tus parciales ya alcanzan para la firma. Para guardarla, cargá tu Regu por el parcial al que faltaste.');
  assert.equal(ficha([T(80), T(80), T('falto'), T(70, 'Regularización')]).llega, true);
});

test('con las faltas pasadas dice que es por las faltas, no por las notas', () => {
  for (const evs of [[T(70), T(null)], [T(70), T(70)], [T(null), T(null)], [T(20), T(20), T(null)], [T(80), T(80), T('falto')]]) {
    const x = ficha(evs, { asistencia: PASADA });
    assert.equal(x.texto, 'Con tus faltas ya no llegás a la firma. Superaste el límite de faltas a teoría.');
    assert.deepEqual([x.semaforo, x.llega, x.situacion.tipo], ['rojo', false, 'perdida']);
  }
  const dosPracticas = ficha([T(70), T(null), ev('laboratorio', 80)], { lab: true, asistencia: IDEAL, asistenciaLab: { clasesDictadas: 5, clasesAsistidas: 3, clasesTotales: 5 } });
  assert.equal(dosPracticas.texto, 'Con tus faltas ya no llegás a la firma. Superaste el límite de faltas a laboratorio.');
  // Baja pero sin saber cuántas clases quedan: todavía puede subir, y se dice.
  assert.match(ficha([T(70), T(null)], { asistencia: BAJA }).texto, /Además, la asistencia que pusiste está debajo del mínimo\.$/);
});

test('recorriendo notas y asistencia: el color, el texto y si llega nunca se contradicen', () => {
  const notas = [null, 0, 20, 45, 60, 100, 'falto'] as const;
  for (const a of notas) for (const b of notas) for (const c of notas) for (const lab of [undefined, null, 40, 70]) for (const opuesto of [false, true]) for (const asistencia of [undefined, IDEAL, BAJA, PASADA]) {
    const l = ficha([T(a), T(b), T(c), ...(lab === undefined ? [] : [ev('laboratorio', lab)])], { lab: lab !== undefined, opuesto, asistencia });
    const caso = `${a}, ${b}, ${c}, lab ${lab}, opuesto ${opuesto}, asistencia ${asistencia?.clasesAsistidas}: ${l.semaforo}, ${l.texto}`;
    const cargadas = [a, b, c, lab].filter((n) => typeof n === 'number').length;
    assert.equal(l.llega, /^Hoy cumplís|^Tus parciales alcanzan\./.test(l.texto), caso);
    if (l.llega) assert.ok(l.semaforo === 'verde' && l.completa, caso);
    if (l.semaforo === 'verde') assert.ok(cargadas > 0, caso);
    if (/^Hoy cumplís/.test(l.texto)) assert.ok(!l.asistenciaSupuesta, caso);
    if (/ya no llegás|dos ausencias/.test(l.texto)) assert.equal(l.semaforo, 'rojo', caso);
    if (l.situacion.tipo === 'perdida') assert.ok(!l.llega && l.semaforo === 'rojo', caso);
    if (l.semaforo === 'verde' && !l.llega) assert.doesNotMatch(l.texto, /no llegás/, caso);
    // En rojo, el texto siempre da un motivo.
    if (l.semaforo === 'rojo') assert.match(l.texto, /no llegás|Te falta|debajo del mínimo/, caso);
    if (asistencia === PASADA && [a, b, c].filter((n) => n === 'falto').length < 2) assert.match(l.texto, /^Con tus faltas/, caso);
  }
});

test('las cuatro pantallas leen la firma con la misma función', () => {
  for (const f of ['(tabs)/firma.tsx', '(tabs)/index.tsx', 'firma/[id].tsx', 'materia/[id].tsx']) {
    const codigo = readFileSync(new URL(`../../app/${f}`, import.meta.url), 'utf8');
    assert.match(codigo, /\bleerFirma\(/, f);
    assert.doesNotMatch(codigo, /\b(situacionDeFirma|resumenDeFirma|semaforoVisible|soloFaltaLaboratorio|firmaConNotas)\(/, f);
  }
});
