/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta: string) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');

test('Perfil: cada tema en su lugar, con las carreras primero y eliminar la cuenta al final', () => {
  const p = leer('app/perfil.tsx');
  const orden = ['<MisCarreras ', '<Seccion>CEQ<', '<Seccion>Administración<', '<Seccion>Notificaciones<', "<Seccion>{textoApp('perfil.seguridad')}<", '<Seccion>Apariencia<', '<Seccion>Ayuda y contacto<', '<Seccion>Privacidad y cuenta<', 'titulo="Cerrar sesión"', 'texto="Eliminar mi cuenta"'];
  const lugares = orden.map((x) => p.indexOf(x));
  assert.ok(lugares.every((x) => x > 0), orden.filter((_, i) => lugares[i] < 0).join());
  assert.deepEqual(lugares, [...lugares].sort((a, b) => a - b));
  // Un solo estilo de títulos, y la carrera no se dice dos veces.
  assert.doesNotMatch(p, /<Seccion (icono|estilo)|Situación académica/);
});

test('Perfil: no se pierde ninguna opción, tampoco si las carreras no cargan', () => {
  const p = leer('app/perfil.tsx') + leer('components/MisCarreras.tsx');
  for (const x of ['Agregar otra carrera', 'Cambiar carrera o plan', 'Mi progreso académico', 'Consultar vigencia de un carnet', 'Panel del CEQ', 'Avisos del CEQ', 'Recordatorios de mi agenda', 'Desbloqueo biométrico', 'PIN de la app', 'Cambiar PIN', 'Cambiar contraseña',
    'Modo oscuro', 'Usar el modo del celular', 'Recorrido de bienvenida', 'Glosario de términos', 'Escribir al CEQ', 'Política de privacidad', 'Términos y condiciones', 'Cerrar sesión', 'Eliminar mi cuenta', 'No pudimos cargar tus carreras']) assert.ok(p.includes(x), x);
  // Antes desaparecía sin decir nada.
  assert.doesNotMatch(leer('components/MisCarreras.tsx').split('export function SelectorCarrera')[0], /return null;\n\n  const pasar/);
});

test('"Cambiar carrera o plan" ofrece sumar otra en vez de reemplazar la de ahora', () => {
  assert.match(leer('app/cambiar-plan.tsx'), /onAgregarOtra=\{disponible && lista && puedeAgregar\(lista\) \?/);
  assert.match(leer('components/elegir-plan.tsx'), /cambio && onAgregarOtra &&/);
});
