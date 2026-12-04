import test from 'node:test';
import assert from 'node:assert/strict';
import { aNumero, formularioDeMateria, idsQueHacenCiclo, resumenHoras, validarCarrera, validarMateria, validarPlan, validarRegla } from '../catalogo-admin.ts';
import type { MateriaDb } from '../tipos-db.ts';

const base = formularioDeMateria(null);

test('aNumero acepta coma y rechaza basura', () => {
  assert.equal(aNumero('2,5'), 2.5);
  assert.equal(aNumero(''), null);
  assert.equal(aNumero('abc'), null);
});

test('validarMateria calcula la carga total y respeta las horas extra', () => {
  const r = validarMateria({ ...base, nombre: ' Termodinámica II ', semestre: '6', horasT: '3', horasRP: '2', horasLab: '', horasExtra: '', tieneLab: false }, 'p1');
  assert.ok('materia' in r);
  if ('materia' in r) {
    assert.equal(r.materia.nombre, 'Termodinámica II');
    assert.equal(r.materia.horas, 75);
    assert.equal(r.materia.tiene_laboratorio, false);
    assert.equal(r.materia.horas_lab, null);
  }
  const t = validarMateria({ ...base, nombre: 'Pasantía', semestre: '9', horasExtra: '400' }, 'p1');
  assert.ok('materia' in t && t.materia.horas === 400);
});

test('validarMateria rechaza datos inválidos', () => {
  assert.ok('error' in validarMateria({ ...base, nombre: '' }, 'p'));
  assert.ok('error' in validarMateria({ ...base, nombre: 'X', semestre: '0' }, 'p'));
  assert.ok('error' in validarMateria({ ...base, nombre: 'X', semestre: '21' }, 'p'));
  assert.ok('error' in validarMateria({ ...base, nombre: 'X', horasT: '2,5' }, 'p'));
  assert.ok('error' in validarMateria({ ...base, nombre: 'X', creditos: 'mucho' }, 'p'));
});

test('el formulario de una materia recupera las horas extra', () => {
  const m = { id: 'a', plan_id: 'p', codigo: null, nombre: 'Tesis', semestre: 9, horas: 430, creditos: null, tiene_laboratorio: false, grupo_optativa_id: null, orden: 1, horas_teoria: 2, horas_rp: 0, horas_lab: 0 } as MateriaDb;
  assert.equal(formularioDeMateria(m).horasExtra, '400');
});

test('validarRegla: mínimos entre 0 y 100, lab solo si hace falta', () => {
  const f = { minimoTeoria: '50', minimoLab: '', minimoAsistencia: '60', minimoAsistenciaLab: '100', modo: 'separado' as const, pesoLab: '', pesoLabPromedio: '', notas: '' };
  assert.ok('regla' in validarRegla(f, false));
  assert.ok('error' in validarRegla(f, true));
  assert.ok('error' in validarRegla({ ...f, minimoTeoria: '150' }, false));
  assert.ok('error' in validarRegla({ ...f, minimoTeoria: '' }, false));
  assert.ok('error' in validarRegla({ ...f, modo: 'combinado', minimoLab: '60' }, true));
  assert.ok('regla' in validarRegla({ ...f, modo: 'combinado', minimoLab: '', pesoLab: '30' }, true));
});

test('idsQueHacenCiclo marca a quienes dependen de la materia', () => {
  const pre = [{ materia_id: 'B', requiere_id: 'A' }, { materia_id: 'C', requiere_id: 'B' }, { materia_id: 'D', requiere_id: 'X' }];
  assert.deepEqual([...idsQueHacenCiclo('A', pre)].sort(), ['B', 'C']);
  assert.equal(idsQueHacenCiclo(null, pre).size, 0);
});

test('resumenHoras y validaciones de carrera y plan', () => {
  assert.equal(resumenHoras({ horas_teoria: 3, horas_rp: 2, horas_lab: 0, horas: 75 }), '3 T · 2 RP');
  assert.equal(resumenHoras({ horas_teoria: null, horas_rp: null, horas_lab: null, horas: null }), 'Sin horas cargadas');
  assert.ok('error' in validarCarrera({ nombre: 'X', sigla: '', semestres: '25', activa: true }));
  const c = validarCarrera({ nombre: ' Farmacia ', sigla: 'f', semestres: '11', activa: true });
  assert.ok('carrera' in c && c.carrera.sigla === 'F');
  assert.ok('error' in validarPlan({ nombre: 'Plan', anio: '26', vigente: true, unidad: 'materias' }));
  assert.ok('plan' in validarPlan({ nombre: 'Plan 2026', anio: '2026', vigente: true, unidad: 'materias' }));
});
