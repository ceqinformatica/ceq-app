/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hayCambioDePlan, planDeLaCarrera, planPorDefecto } from '../plan-elegido.ts';

const planes = [
  { id: 'iq-2018', carrera_id: 'iq', vigente: false },
  { id: 'iq-2026', carrera_id: 'iq', vigente: true },
];

test('Al elegir carrera se marca el plan actual si es de esa carrera; si no, el vigente o el único', () => {
  assert.equal(planPorDefecto(planes, 'iq-2018'), 'iq-2018');
  assert.equal(planPorDefecto(planes, 'otro'), 'iq-2026');
  assert.equal(planPorDefecto(planes, null), 'iq-2026');
  assert.equal(planPorDefecto([{ id: 'u', carrera_id: 'x' }], null), 'u');
  assert.equal(planPorDefecto([{ id: 'a', carrera_id: 'x' }, { id: 'b', carrera_id: 'x' }], null), null);
});

test('El plan tiene que ser de la carrera elegida', () => {
  assert.equal(planDeLaCarrera(planes, 'iq', 'iq-2018'), true);
  assert.equal(planDeLaCarrera(planes, 'nutri', 'iq-2018'), false);
  assert.equal(planDeLaCarrera(null, 'iq', 'iq-2018'), false);
});

test('Cambiar de plan: Guardar solo con otro plan válido (el actual sigue hasta guardar)', () => {
  assert.equal(hayCambioDePlan('iq-2018', planes, 'iq', 'iq-2018'), false);
  assert.equal(hayCambioDePlan('iq-2018', planes, 'iq', 'iq-2026'), true);
  assert.equal(hayCambioDePlan('iq-2018', planes, 'iq', null), false);
});
