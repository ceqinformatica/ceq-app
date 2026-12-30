import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { alMedirDespliegue, alTerminarDespliegue, alTocarDespliegue, despliegueInicial, type Despliegue, type PasoDespliegue } from '../despliegue.ts';

/** Un celular Android: avisa la medida solo si cambió desde la última vez, y a lo escondido no lo mide. */
function celular(montado: boolean, altoReal: () => number) {
  let e: Despliegue = despliegueInicial(false, false);
  let paso = 0;
  let alto = 0;
  let avisado: number | null = null;
  const aplicar = (r: PasoDespliegue) => {
    e = r.e;
    if (r.alto !== undefined) alto = r.alto;
    if (r.correr !== undefined) { paso = r.correr; e = alTerminarDespliegue(e); }
  };
  const dibujar = () => {
    if (e.fase === 'cerrado') { if (!montado) avisado = null; return; }
    if (avisado !== altoReal()) { avisado = altoReal(); aplicar(alMedirDespliegue(e, avisado)); }
  };
  return {
    tocar: (abierto: boolean) => { aplicar(alTocarDespliegue(e, abierto, montado, false)); dibujar(); dibujar(); },
    seVe: () => (e.fase === 'abierto' ? altoReal() : e.fase === 'cerrado' ? 0 : paso * alto),
  };
}

for (const montado of [true, false]) {
  test(`abrir, cerrar y volver a abrir, varias veces (${montado ? 'escondido sin desmontar, como Asistencia' : 'desmontado al cerrar'})`, () => {
    let alto = 180;
    const c = celular(montado, () => alto);
    for (let i = 0; i < 4; i++) {
      c.tocar(true);
      assert.equal(c.seVe(), alto, `vuelta ${i + 1}: no se abrió`);
      c.tocar(false);
      assert.equal(c.seVe(), 0, `vuelta ${i + 1}: no se cerró`);
      if (i === 1) alto = 240; // cambió lo de adentro mientras estaba cerrado
    }
  });
}

test('se cierra antes de saber cuánto mide: queda cerrado y después abre', () => {
  let r = alTocarDespliegue(despliegueInicial(false, false), true, false, false);
  assert.equal(r.correr, undefined);
  r = alTocarDespliegue(r.e, false, false, false);
  assert.equal(r.correr, 0);
  assert.equal(alMedirDespliegue(r.e, 90).correr, undefined, 'una medida que llega tarde no lo abre');
  assert.equal(alTerminarDespliegue(r.e).fase, 'cerrado');
});

test('con "Reducir movimiento" abre y cierra en el momento', () => {
  const abierto = alTocarDespliegue(despliegueInicial(false, false), true, true, true);
  assert.deepEqual([abierto.e.fase, abierto.correr], ['abierto', undefined]);
  assert.equal(alTocarDespliegue(abierto.e, false, true, true).e.fase, 'cerrado');
});

test('Despliega decide con estas cuentas, y Curie baja cuando el chat elegido ya está puesto', () => {
  const cambio = readFileSync('src/components/cambio.tsx', 'utf8');
  for (const f of ['alTocarDespliegue(', 'alMedirDespliegue(', 'alTerminarDespliegue(']) assert.ok(cambio.includes(f), f);
  assert.match(readFileSync('src/app/asistente.tsx', 'utf8'), /alPoner=\{/);
});
