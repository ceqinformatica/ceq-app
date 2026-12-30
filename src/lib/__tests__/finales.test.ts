/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esSemestreOpuesto, numeroSemestre, semestreDeLaMateria, tituloSemestre, intentosDe, llamadosUsados, nombreLlamado, nombreSemestre, notaAprobada, notaDelLlamado, periodoDe, promedios, recuReguDespuesDeFinal, tituloResultado, type IntentoFinal } from '../finales.ts';
import { calificacionFinal } from '../reglamento-fcq.ts';
import type { EstadoEstudiante } from '../progreso.ts';

const materias = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('1 en el primer llamado y 5 en el segundo', () => {
  const intentos: IntentoFinal[] = [
    { materiaId: 'a', nota: 1, llamado: 1, periodo: '2025-1' },
    { materiaId: 'a', nota: 5, llamado: 2, periodo: '2025-1' },
    { materiaId: 'b', nota: 3, llamado: 1, periodo: '2025-1' },
  ];
  assert.equal(notaAprobada('a', intentos), 5);
  assert.deepEqual(intentosDe('a', intentos).map((i) => i.nota), [1, 5]);
  const p = promedios(materias, new Map(), intentos);
  assert.equal(p.sinAplazos, 4); // (5 + 3) / 2
  assert.equal(p.conAplazos, 3); // (1 + 5 + 3) / 3
  assert.equal(p.aplazos, 1);
});

test('diagrama: materias que hay que recursar por tres aplazos', async () => {
  const { materiasParaRecursar } = await import('../finales.ts');
  const f = (materia_id: string, nota: number, llamado: number | null = 1, cursada_anterior = false) => ({ materia_id, nota, tipo: 'final', llamado, cursada_anterior });
  const finales = [
    f('geo', 1, 1), f('geo', 1, 2), f('geo', 1, 3),
    f('fis', 1, 1), f('fis', 1, 2), f('fis', 4, 3),
    f('qui', 1, 1, true), f('qui', 1, 2, true), f('qui', 1, 3, true),
    f('bio', 1, null), f('bio', 1, 1), f('bio', 1, 2),
  ];
  assert.deepEqual([...materiasParaRecursar(finales, () => 'pendiente')], ['geo']);
  // Aprobada (por ejemplo con una nota cargada aparte): ya no.
  assert.deepEqual([...materiasParaRecursar(finales, (id) => (id === 'geo' ? 'aprobada' : 'pendiente'))], []);
});

test('materias aprobadas en bloque sin intentos cuentan su nota una vez', () => {
  const estados = new Map<string, EstadoEstudiante>([
    ['c', { estado: 'aprobada', notaFinal: 4 }],
    ['b', { estado: 'aprobada', notaFinal: null }],
  ]);
  const p = promedios(materias, estados, [{ materiaId: 'a', nota: 1 }]);
  assert.equal(p.sinAplazos, 4);
  assert.equal(p.conAplazos, 2.5); // (1 + 4) / 2
});

test('sin notas no hay promedio', () => {
  assert.deepEqual(promedios(materias, new Map(), []), { sinAplazos: null, conAplazos: null, aplazos: 0 });
});

test('periodo académico de una fecha', () => {
  // Febrero es el 3.er período de finales del 2.º semestre anterior (Art. 52): recién en marzo empieza el 1.er semestre.
  assert.equal(periodoDe(new Date(2026, 1, 10)), '2025-2');
  assert.equal(periodoDe(new Date(2027, 1, 1)), '2026-2');
  assert.equal(periodoDe(new Date(2027, 1, 28)), '2026-2');
  assert.equal(periodoDe(new Date(2027, 2, 2)), '2027-1');
  assert.equal(periodoDe(new Date(Date.UTC(2027, 2, 1, 2, 30))), '2026-2');
  assert.equal(periodoDe(new Date(2026, 6, 31)), '2026-1');
  assert.equal(periodoDe(new Date(2026, 10, 22)), '2026-2');
  assert.equal(periodoDe(new Date(2027, 0, 15)), '2026-2');
  // En hora de Paraguay, como la base: el 31/7 a las 23:30 de Asunción sigue siendo el 1.er periodo.
  assert.equal(periodoDe(new Date(Date.UTC(2026, 7, 1, 2, 30))), '2026-1');
  assert.equal(periodoDe(new Date(Date.UTC(2026, 7, 1, 3, 30))), '2026-2');
});

test('nota de cada llamado: 40 % firma + 60 % final, o nota directa', () => {
  // Firma 70 %, final 90 % → 0,4·70 + 0,6·90 = 82 → 4.
  assert.equal(notaDelLlamado(70, 90, null, calificacionFinal), 4);
  // Final por debajo de 60 %: aplazo.
  assert.equal(notaDelLlamado(95, 55, null, calificacionFinal), 1);
  // Sin firma guardada: vale la nota que cargó.
  assert.equal(notaDelLlamado(null, 90, 3, calificacionFinal), 3);
  // Llamado vacío.
  assert.equal(notaDelLlamado(70, null, null, calificacionFinal), null);
});

test('ejemplos de Josie: llamados vacíos no cuentan, los aplazos sí', () => {
  const materias = [{ id: 'a' }, { id: 'b' }];
  const intentos = [
    { materiaId: 'a', llamado: 2, nota: 5 },
    { materiaId: 'b', llamado: 1, nota: 1 },
    { materiaId: 'b', llamado: 3, nota: 2 },
  ];
  const p = promedios(materias, new Map(), intentos);
  assert.equal(p.sinAplazos, 3.5); // (5 + 2) / 2
  assert.equal(p.conAplazos, 2.67); // (5 + 1 + 2) / 3
  assert.equal(p.aplazos, 1);
});

test('pendiente gasta un final; ausente no', () => {
  const fs = [
    { llamado: 1, tipo: 'pendiente' },
    { llamado: 2, tipo: 'ausente' },
    { llamado: 3, tipo: 'final' },
  ];
  assert.equal(llamadosUsados(fs), 2);
});

test('la Regu después de un final pendiente está fuera de orden; después de un ausente no', () => {
  assert.ok(recuReguDespuesDeFinal([
    { periodo: '2026-1', llamado: 1, tipo: 'pendiente' },
    { periodo: '2026-1', llamado: 2, tipo: 'regularizacion' },
  ]));
  assert.equal(recuReguDespuesDeFinal([
    { periodo: '2026-1', llamado: 1, tipo: 'ausente' },
    { periodo: '2026-1', llamado: 2, tipo: 'regularizacion' },
  ]), null);
});

test('nombres de semestre, llamado y resultado', () => {
  assert.equal(nombreSemestre('2026-2'), 'Segundo semestre de 2026');
  assert.equal(nombreLlamado(1), 'Primer llamado');
  assert.equal(tituloResultado({ tipo: 'final', nota: 1 }), 'Aplazo (nota 1)');
  assert.equal(tituloResultado({ tipo: 'final', nota: 4 }), 'Aprobada (nota 4)');
  assert.equal(tituloResultado({ tipo: 'pendiente', nota: null }), 'Resultado pendiente');
  assert.equal(tituloResultado({ tipo: 'regularizacion', nota: null }), 'Regu (Regularización)');
});

test('semestre normal u opuesto según el nivel de la materia', () => {
  assert.equal(semestreDeLaMateria(1), 1);
  assert.equal(semestreDeLaMateria(2), 2);
  assert.equal(semestreDeLaMateria(9), 1);
  assert.equal(semestreDeLaMateria(0), null);
  assert.equal(semestreDeLaMateria(null), null);
  // Materia de nivel 1: el 1.er semestre es el normal y el 2.º el opuesto.
  assert.equal(esSemestreOpuesto(1, '2026-1'), false);
  assert.equal(esSemestreOpuesto(1, '2026-2'), true);
  // Materia de nivel 2: al revés.
  assert.equal(esSemestreOpuesto(2, '2026-2'), false);
  assert.equal(esSemestreOpuesto(2, '2026-1'), true);
  assert.equal(esSemestreOpuesto(undefined, '2026-1'), null);
  assert.equal(esSemestreOpuesto(2, null), null);
});

test('títulos de semestre explícitos', () => {
  assert.equal(tituloSemestre('2026-2', false), 'Semestre normal 2026');
  assert.equal(tituloSemestre('2026-1', true), 'Semestre opuesto 2026');
  assert.equal(tituloSemestre('2026-1', null), 'Semestre 2026');
  assert.equal(numeroSemestre('2026-1'), '1.er semestre');
  assert.equal(numeroSemestre('2026-2'), '2.º semestre');
});

test('periodoDelOpuesto: el primer semestre distinto al de la materia', async () => {
  const { periodoDelOpuesto } = await import('../finales.ts');
  // Materia del 2.º semestre (nivel par): estando en el 2.º, el opuesto es el 1.º del año siguiente.
  assert.equal(periodoDelOpuesto(4, '2026-2'), '2027-1');
  assert.equal(periodoDelOpuesto(4, '2026-1'), '2026-1');
  // Materia del 1.er semestre (nivel impar).
  assert.equal(periodoDelOpuesto(3, '2026-1'), '2026-2');
  assert.equal(periodoDelOpuesto(3, '2026-2'), '2026-2');
  assert.equal(periodoDelOpuesto(null, '2026-2'), '2026-2');
});

test('M17: "otro semestre" no vuelve a abrir el semestre lleno', async () => {
  const { otroPeriodoConLugar } = await import('../finales.ts');
  const f = (periodo: string, llamado: number) => ({ periodo, llamado });
  const lleno = [f('2026-2', 1), f('2026-2', 2), f('2026-2', 3)];
  assert.equal(otroPeriodoConLugar(['2026-2', '2026-1', '2025-2'], '2026-2', lleno), '2026-1');
  // El anterior también lleno: el siguiente con lugar.
  assert.equal(otroPeriodoConLugar(['2026-2', '2026-1', '2025-2'], '2026-2', [...lleno, f('2026-1', 1), f('2026-1', 2), f('2026-1', 3)]), '2025-2');
  assert.equal(otroPeriodoConLugar(['2026-2'], '2026-2', lleno), null);
});

test('"otro semestre": la hoja dice cuál eligió la app (sexta revisión)', async () => {
  const { textoSemestreElegido } = await import('../finales.ts');
  assert.equal(
    textoSemestreElegido('2026-1', '2026-2'),
    'Lo pusimos en el primer semestre de 2026, porque el segundo semestre de 2026 ya tiene sus llamados ocupados. Si no es ese, tocá el semestre para cambiarlo.',
  );
});
