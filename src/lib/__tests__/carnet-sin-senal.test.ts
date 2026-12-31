/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mas = readFileSync(new URL('../../app/(tabs)/ceq.tsx', import.meta.url), 'utf8');

test('Más: sin señal se llega igual al carnet guardado en el celular', () => {
  // La primera vez en Más se usa el que guardó la pantalla del carnet (misma clave que carnet.tsx).
  assert.match(mas, /cache: 'ceq-carnet',[\s\S]{0,200}respaldo: async[\s\S]{0,120}leerCache<[^\n]+>\('carnet'\)/);
  assert.match(readFileSync(new URL('../../app/carnet.tsx', import.meta.url), 'utf8'), /usarDatos\(\(\) => cargarSocio\([^\n]+cache: 'carnet'/);
  // Y el botón del QR solo falta cuando se sabe que no tiene carnet.
  assert.match(mas, /\(!carnet\.datos \|\| carnet\.datos\.socio\) && <Boton variante="suave" texto="Mostrar mi código QR"[^\n]+abrirPantalla\('\/carnet'\)/);
});

test('Más: el acceso repetido de Carnet no vuelve', () => {
  assert.doesNotMatch(mas, /<Acceso [^\n]*Carnet/);
});
