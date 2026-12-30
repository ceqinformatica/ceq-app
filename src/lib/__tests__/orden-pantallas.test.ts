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

test('la ficha: apuntes arriba de todo, después el selector de dos partes', () => {
  const f = leer('app/materia/[id].tsx');
  assert.ok(f.indexOf('<ApuntesMateria ') > 0 && f.indexOf('<ApuntesMateria ') < f.indexOf("<Segmentado<'firma' | 'final'>"));
  assert.match(f, /texto: 'Parciales y firma' \}, \{ valor: 'final', texto: 'Final' \}/);
  assert.equal(f.match(/<ApuntesMateria /g)?.length, 1);
  // "Parciales y firma" se esconde y no se desmonta: lo que estaba a medio cargar sigue ahí.
  assert.match(f, /<View style=\{enFinal \? \{ display: 'none' \} : null\}>/);
});

test('la ficha: cada formulario se abre desde un solo lugar y nada se perdió', () => {
  const f = leer('app/materia/[id].tsx') + leer('components/finales.tsx') + leer('components/apuntes-materia.tsx');
  for (const x of ['texto="Agregar evaluación"', 'Regu (regularización)', 'Recu (recuperatorio)', 'Cambiar mi Recu a Regu', 'Volver a cursar', 'Guardar firma (', 'Actualizar firma (', 'Deshacer cambios', 'Ya tengo la firma', 'Prerrequisitos y qué te habilita', 'Te habilita para',
    'Para aprobar con 2', 'Ver las otras notas', 'Ya sé mi porcentaje de firma', 'Tus intentos', 'Registrar un final', 'Solo sé mi nota final', 'Historial', 'Ver todos', 'Agregar apunte o enlace', 'Editar ${a.titulo}']) assert.ok(f.includes(x), x);
  assert.equal(leer('app/materia/[id].tsx').match(/texto="Agregar evaluación"/g)?.length, 1);
  assert.doesNotMatch(f, /Cargá todas tus notas\$/);
});
