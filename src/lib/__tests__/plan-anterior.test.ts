/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { olvidarPlanAnterior, planAnterior, recordarPlanAnterior } from '../plan-anterior.ts';

test('IDIOTA C: recuerda la carrera y el plan de antes de cambiarlos', () => {
  assert.equal(planAnterior(), null);
  recordarPlanAnterior('quimica', 'plan-2018');
  assert.deepEqual(planAnterior(), { carreraId: 'quimica', planId: 'plan-2018' });
  // Sin plan no hay a qué volver.
  recordarPlanAnterior('quimica', null);
  assert.equal(planAnterior(), null);
  recordarPlanAnterior('quimica', 'plan-2018');
  olvidarPlanAnterior();
  assert.equal(planAnterior(), null);
});
