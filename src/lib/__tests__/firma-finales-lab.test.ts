/// <reference types="node" />
/** Las cinco fallas de las auditorías del 26/12/2026: febrero, final importado, volver a cursar y laboratorio. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esSemestreOpuesto, periodoDe, periodoDelOpuesto, puedeSerDeAntes, vigenciaPorConfirmar } from '../finales.ts';
import { evaluarAsistencia, evaluarFirma, semaforoVisible, soloFaltaLaboratorio } from '../firma.ts';
import { ASISTENCIA_CUMPLIDA, asistenciaDePorcentaje, asistenciaParaCalculo, faltasContadas, calcularFirmaConNotas } from '../firma-carga.ts';
import { aplicarRecuperatorio, aplicarRegularizacion, REGLA_FCQ } from '../reglamento-fcq.ts';
import { situacionDeFirma } from '../volver-a-cursar.ts';
import type { EstadoMateria } from '../progreso.ts';

/* ---------------------------------------------------------------- febrero */

test('un final de febrero de 2027 es del 2.º semestre de 2026', () => {
  const feb = periodoDe(new Date('2027-02-05T12:00:00'));
  assert.equal(feb, '2026-2');
  assert.equal(esSemestreOpuesto(2, feb), false); // nivel par: es su semestre normal
  assert.equal(periodoDelOpuesto(1, feb), '2026-2'); // en el opuesto de una de nivel impar, no propone uno que no empezó
  assert.equal(periodoDe(new Date('2025-02-12T12:00:00')), '2024-2'); // importados de otros años
});

test('aplazo en diciembre y otro en febrero son un solo periodo: no pide revisar la vigencia', () => {
  const f = (fecha: string) => ({ nota: 1, tipo: 'final', periodo: periodoDe(new Date(`${fecha}T12:00:00`)) });
  assert.equal(vigenciaPorConfirmar([f('2026-12-10'), f('2027-02-05')], '2027-2'), null);
  assert.deepEqual(vigenciaPorConfirmar([f('2026-12-10'), f('2027-07-05')], '2027-2'), { periodos: ['2026-2', '2027-1'] });
});

/* ------------------------------------------------------- final importado */

test('solo un aplazo importado sin ubicar puede ser de una cursada anterior', () => {
  const f = { origen: 'extracto', llamado: null, nota: 1 };
  assert.equal(puedeSerDeAntes(f), true);
  for (const nota of [2, 3, 4, 5]) assert.equal(puedeSerDeAntes({ ...f, nota }), false);
  assert.equal(puedeSerDeAntes({ ...f, origen: 'manual' }), false);
  assert.equal(puedeSerDeAntes({ ...f, llamado: 2 }), false);
  assert.equal(puedeSerDeAntes({ ...f, nota: null }), false);
  assert.equal(puedeSerDeAntes(null), false);
});

/* ----------------------------------------------------------- laboratorio */

type Ev = { nombre: string; componente: 'teoria' | 'laboratorio'; ponderacion: number; porcentaje: number | null; rendida: boolean; falto?: boolean };
const P = (n: number | null | 'falto', nombre = 'Parcial'): Ev => ({ nombre, componente: 'teoria', ponderacion: 1, porcentaje: typeof n === 'number' ? n : null, rendida: typeof n === 'number', falto: n === 'falto' });
const L = (n: number | null): Ev => ({ nombre: 'Laboratorio', componente: 'laboratorio', ponderacion: 1, porcentaje: n, rendida: n != null });
const Recu = (n: number) => P(n, 'Recuperatorio');
const Regu = (n: number) => P(n, 'Regularización');
const asis = (d: number, a: number, t: number | null = null) => ({ clasesDictadas: d, clasesAsistidas: a, clasesTotales: t });

test('sin ninguna falta al laboratorio va bien; con una, no llega', () => {
  assert.equal(evaluarAsistencia(asis(5, 5), 100).semaforo, 'verde');
  assert.equal(evaluarAsistencia(asis(5, 5, 5), 100).semaforo, 'verde');
  assert.equal(evaluarAsistencia(asis(3, 3, 5), 100).semaforo, 'verde');
  assert.equal(evaluarAsistencia(asistenciaParaCalculo(ASISTENCIA_CUMPLIDA), 100).semaforo, 'verde');
  assert.equal(evaluarAsistencia(asis(5, 4, 5), 100).semaforo, 'rojo');
  assert.equal(evaluarAsistencia(asis(5, 4), 100).semaforo, 'rojo');
  // Teoría: con faltas sigue avisando cuando queda poco margen.
  assert.equal(evaluarAsistencia(asis(10, 7, 10), 60).semaforo, 'amarillo');
});

const firma = (evaluaciones: Ev[], asistenciaLab = asis(5, 5), asistencia = asis(10, 10)) =>
  evaluarFirma({ regla: REGLA_FCQ, tieneLaboratorio: true, evaluaciones, asistencia, asistenciaLab });

test('el caso de la auditoría: 90 en el parcial, 95 en laboratorio y 5 de 5 va bien', () => {
  assert.equal(semaforoVisible(firma([P(90), P(null), L(95)])), 'verde');
});

test('si solo falta la nota de laboratorio no asusta: falta el dato', () => {
  const r = firma([P(95), P(95)]);
  assert.equal(r.firma, false);
  assert.equal(soloFaltaLaboratorio(r), true);
  assert.equal(semaforoVisible(r), 'sin_datos');
  // Con un parcial por rendir y buenas notas, va bien.
  const medio = firma([P(90), P(null)]);
  assert.equal(soloFaltaLaboratorio(medio), false);
  assert.equal(semaforoVisible(medio), 'verde');
  // Lo que va mal se sigue viendo aunque falte el laboratorio.
  assert.equal(semaforoVisible(firma([P(20), P(25)])), 'rojo');
  assert.equal(semaforoVisible(firma([P(95), P(95)], asis(5, 4))), 'rojo');
  assert.equal(semaforoVisible(firma([P(52), P(null)])), 'amarillo');
  // Sin nada cargado, sin datos.
  assert.equal(semaforoVisible(evaluarFirma({ regla: REGLA_FCQ, tieneLaboratorio: true, evaluaciones: [P(null), P(null)] })), 'sin_datos');
});

test('laboratorio combinado o materia solo de laboratorio: también dice que falta el laboratorio', () => {
  const regla = { ...REGLA_FCQ, modoLaboratorio: 'combinado' as const, pesoLaboratorio: 30 };
  const r = evaluarFirma({ regla, tieneLaboratorio: true, evaluaciones: [P(90), P(90)], asistencia: asis(10, 10), asistenciaLab: asis(5, 5) });
  assert.equal(soloFaltaLaboratorio(r), true);
  assert.equal(semaforoVisible(r), 'sin_datos');
  const solo = evaluarFirma({ regla: REGLA_FCQ, tieneLaboratorio: true, soloLaboratorio: true, evaluaciones: [], asistenciaLab: asis(5, 5) });
  assert.equal(soloFaltaLaboratorio(solo), true);
  assert.equal(semaforoVisible(solo), 'sin_datos');
});

/* ------------------------------------------------------- volver a cursar */

/** Como la ficha: aplica Regu y Recu, y calcula la firma con la asistencia vacía dada por cumplida. */
function situacion(evs: Ev[], o: { lab?: boolean; estado?: EstadoMateria; asistencia?: ReturnType<typeof asis>; asistenciaLab?: ReturnType<typeof asis>; faltasLab?: number | null; semestreOpuesto?: boolean } = {}) {
  const rec = aplicarRecuperatorio(aplicarRegularizacion(evs).evaluaciones);
  const { r } = calcularFirmaConNotas({
    regla: REGLA_FCQ, evaluacionesDb: evs, evaluaciones: rec.evaluaciones.map((e) => ({ ...e, ponderacion: 1 })),
    asistencia: o.asistencia ?? null, asistenciaLab: o.asistenciaLab ?? null, recuperado: rec.recuperado, soloLaboratorio: false, tieneLaboratorio: o.lab ?? false,
  });
  return situacionDeFirma({ estado: o.estado ?? 'cursando', resultado: r, evaluaciones: evs, faltasLab: o.faltasLab !== undefined ? o.faltasLab : o.asistenciaLab ? o.asistenciaLab.clasesDictadas - o.asistenciaLab.clasesAsistidas : null, semestreOpuesto: o.semestreOpuesto });
}

const queda = (...a: Parameters<typeof situacion>) => {
  const s = situacion(...a);
  return s.tipo === 'queda' ? s.por : s.tipo;
};

test('volver a cursar: aparece cuando la firma ya es imposible', () => {
  const s = situacion([P(20), P(25)]);
  assert.equal(s.tipo, 'perdida');
  assert.match(s.tipo === 'perdida' ? s.motivo : '', /no alcanzan los parciales/);
  assert.equal(s.tipo === 'perdida' && s.sinOpuesto, null);
  assert.equal(situacion([P(20), P(25)], { estado: 'pendiente' }).tipo, 'perdida');
  // Recu rendido y desaprobado; en el opuesto no hay Recu; Regu que no alcanzó.
  assert.equal(situacion([P(40), P(45), Recu(30)]).tipo, 'perdida');
  assert.equal(situacion([P(40), P(45)], { semestreOpuesto: true }).tipo, 'perdida');
  assert.equal(situacion([P(40), P('falto'), Regu(20)]).tipo, 'perdida');
  // Doble ausencia (Art. 40), aunque quede otro parcial.
  assert.match(JSON.stringify(situacion([P('falto'), P('falto')])), /Art\. 40/);
  assert.equal(situacion([P(90), P('falto'), P('falto')]).tipo, 'perdida');
  assert.equal(situacion([P(null), P('falto'), P('falto')]).tipo, 'perdida');
});

test('volver a cursar: no aparece mientras puede llegar, ni con firma o aprobada', () => {
  assert.equal(situacion([]).tipo, 'sigue');
  assert.equal(situacion([P(null), P(null)]).tipo, 'sigue');
  assert.equal(situacion([P(10), P(null)]).tipo, 'sigue');
  assert.equal(situacion([P(60), P(70)]).tipo, 'sigue');
  assert.equal(situacion([P(60), P(70)], { lab: true }).tipo, 'sigue'); // falta cargar el laboratorio
  for (const estado of ['firmada', 'aprobada'] as const) assert.equal(situacion([P(20), P(25)], { estado }).tipo, 'sigue');
});

test('volver a cursar: con Regu o Recu por rendir se ofrece aparte', () => {
  assert.equal(queda([P(40), P(45)]), 'recu');
  assert.equal(queda([P(40), P(45)], { lab: true }), 'recu'); // el laboratorio sin cargar no lo descarta
  assert.equal(queda([P(60), P('falto')]), 'regu');
  assert.equal(queda([P(60), P('falto'), L(80)], { lab: true }), 'regu');
});

test('volver a cursar: laboratorio desaprobado o asistencia baja', () => {
  const lab = situacion([P(70), P(70), L(40)], { lab: true });
  assert.ok(lab.tipo === 'perdida' && lab.laboratorioDeNuevo && lab.sinOpuesto?.includes('Art. 7 c'));
  // Teoría para Recu pero laboratorio desaprobado: el Recu no lo arregla.
  assert.equal(situacion([P(40), P(45), L(40)], { lab: true }).tipo, 'perdida');
  const buenLab = situacion([P(20), P(25), L(80)], { lab: true });
  assert.ok(buenLab.tipo === 'perdida' && !buenLab.laboratorioDeNuevo && buenLab.sinOpuesto == null);
  assert.equal(situacion([P(70), P(null)], { asistencia: asis(20, 5) }).tipo, 'sigue');
  assert.equal(situacion([P(70), P(null)], { asistencia: asis(20, 5, 30) }).tipo, 'perdida'); // ya no llega aunque no falte más
});

test('volver a cursar: con asistencia baja pero clases por delante no dice que perdió la firma', () => {
  // 10 de 20 con 30 en total: puede llegar a 20 de 30 (66 %) y faltar 2 más.
  assert.equal(situacion([P(70), P(70)], { asistencia: asis(20, 10, 30) }).tipo, 'sigue');
  assert.equal(queda([P(40), P(45)], { asistencia: asis(20, 10, 30) }), 'recu'); // y no pierde el Recu
  assert.equal(situacion([P(70), P(70)], { asistencia: asis(20, 8, 30) }).tipo, 'sigue'); // justo: no puede faltar más
  assert.equal(situacion([P(70), P(70)], { asistencia: asis(20, 7, 30) }).tipo, 'perdida');
  assert.equal(situacion([P(70), P(70)], { asistencia: asis(20, 5, 20) }).tipo, 'perdida'); // terminaron las clases
  // Sin el total no se sabe: lo ofrece sin afirmarlo.
  const duda = situacion([P(70), P(70)], { asistencia: asis(20, 5) });
  assert.ok(duda.tipo === 'queda' && duda.por === 'asistencia' && duda.sinOpuesto != null && !/ya no llegás/.test(duda.texto));
  assert.equal(queda([P(40), P(45)], { asistencia: asis(20, 5) }), 'recu');
});

test('volver a cursar: nunca da por perdida la asistencia a quien todavía puede llegar', () => {
  for (let total = 1; total <= 16; total++) for (let dictadas = 1; dictadas <= total; dictadas++) for (let fue = 0; fue <= dictadas; fue++) {
    const puede = (fue + total - dictadas) * 100 >= 60 * total;
    assert.equal(situacion([P(70), P(70)], { asistencia: asis(dictadas, fue, total) }).tipo, puede ? 'sigue' : 'perdida', `${fue} de ${dictadas}, total ${total}`);
  }
});

test('volver a cursar: la Regu no arregla un laboratorio perdido', () => {
  const s = situacion([P(60), P('falto'), L(40)], { lab: true });
  assert.ok(s.tipo === 'perdida' && s.laboratorioDeNuevo && s.sinOpuesto != null && /no alcanza el laboratorio/.test(s.motivo));
  assert.equal(situacion([P(60), P('falto'), L(80)], { lab: true, asistenciaLab: asis(5, 3) }).tipo, 'perdida');
});

test('volver a cursar: una práctica se puede regularizar (Art. 31), dos no', () => {
  const una = situacion([P(70), P(70), L(80)], { lab: true, asistenciaLab: asis(5, 4) });
  assert.ok(una.tipo === 'queda' && una.por === 'practica' && una.laboratorioDeNuevo && una.sinOpuesto != null);
  const dos = situacion([P(70), P(70), L(80)], { lab: true, asistenciaLab: asis(5, 3) });
  assert.ok(dos.tipo === 'perdida' && dos.laboratorioDeNuevo && !dos.motivo.includes('regularizar'));
  // Escrita como porcentaje no se sabe cuántas prácticas son: no lo afirma.
  const pct = asistenciaDePorcentaje(80);
  assert.equal(faltasContadas(pct), null);
  assert.equal(faltasContadas({ clases_dictadas: 5, clases_asistidas: 3, clases_totales: null, origen: 'contada' }), 2);
  assert.equal(faltasContadas(null), null);
  assert.equal(queda([P(70), P(70), L(80)], { lab: true, asistenciaLab: asis(1000, 800, 0), faltasLab: null }), 'practica');
});

test('volver a cursar: con el Recu aprobado, si el promedio general no llega a 50, también', () => {
  // 30 y 30 con Recu 60 → teoría 45; con laboratorio 60 da 52,5 y firma.
  assert.equal(situacion([P(30), P(30), Recu(60), L(60)], { lab: true }).tipo, 'sigue');
  const sinLab = situacion([P(30), P(30), Recu(60)]);
  assert.ok(sinLab.tipo === 'perdida' && /no alcanza el promedio general/.test(sinLab.motivo));
  // Con el promedio bien y la asistencia todavía posible, no.
  assert.equal(situacion([P(40), P(45), Recu(70)], { asistencia: asis(20, 10, 30) }).tipo, 'sigue');
});

test('volver a cursar: nunca se ofrece como perdida una firma que todavía se puede guardar', () => {
  const notas = [0, 20, 29, 30, 40, 49, 50, 60, 100];
  for (const a of notas) for (const b of notas) for (const l of [null, 40, 59, 60, 100]) {
    const evs = [P(a), P(b), ...(l == null ? [] : [L(l)])];
    const s = situacion(evs, { lab: true });
    const prom = (a + b) / 2;
    const esperado = l != null && l < 60 ? 'perdida' : prom >= 50 ? 'sigue' : prom >= 30 ? 'queda' : 'perdida';
    assert.equal(s.tipo, esperado, `${a} ${b} lab ${l}`);
  }
});
