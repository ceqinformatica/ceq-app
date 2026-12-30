/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { avisoSinPunto, conTituloSinPunto, sinPuntoCentrado, tramiteSinPunto } from '../separadores.ts';

const RAIZ = join(import.meta.dirname, '..', '..', '..');
const CARPETAS = ['src', 'supabase/functions', 'supabase/plantillas-correo'];

/** Punto centrado, viñeta y sus parecidos, también escritos como código. */
const PUNTO = /[·•‧∙⋅・●▪◦]|\\u\{?(?:00b7|b7|2022|2027|2219|22c5|30fb|25cf|25aa|25e6)\b|\\xb7|&(?:middot|centerdot|bull|#183|#8226|#xb7|#x2022);|(?:fromCharCode|fromCodePoint)\((?:183|8226|0xb7|0x2022)\)/i;

/** Lo único que puede llevarlo, renglón por renglón. Ninguno separa textos nuestros. */
const EXCEPCIONES: { archivo: string; renglon: RegExp; motivo: string }[] = [
  { archivo: 'src/lib/recuperacion.ts', renglon: /•••/, motivo: 'tapan las letras del correo, no separan' },
  { archivo: 'src/lib/recuperacion.ts', renglon: /'•'\.repeat\(/, motivo: 'tapan las letras del correo, no separan' },
  { archivo: 'src/lib/tramites.ts', renglon: /\(\?:\[-•\*\]\|/, motivo: 'reconoce la viñeta de una lista pegada y la saca' },
  { archivo: 'supabase/functions/preguntar-reglamento/validar.ts', renglon: /\[-•\*\]|\[\\s\\-•\*/, motivo: 'reconoce la viñeta en lo que escribe la IA' },
  { archivo: 'src/lib/separadores.ts', renglon: /\[·•\]|"Horario de clases · /, motivo: 'saca el punto de lo guardado de antes' },
];

/**
 * PENDIENTES DE OTRA RAMA: los cambian claude/avisos-horario-oficial, claude/elegir-finales y
 * claude/formato-horarios, que ya sacan ahí el punto. Al unir todo, dejar esta lista vacía.
 */
const PENDIENTES_DE_OTRA_RAMA = [
  'src/components/clases-oficiales.tsx',
  'src/app/finales-fechas.tsx',
  'src/components/aviso-finales.tsx',
  'src/app/admin/horario-finales.tsx',
  'src/app/admin/horario-clases.tsx',
];

const archivos = CARPETAS.flatMap((c) =>
  readdirSync(join(RAIZ, c), { recursive: true, encoding: 'utf8' })
    .map((f) => `${c}/${f.replaceAll('\\', '/')}`)
    .filter((f) => /\.(tsx?|jsx?|json|html)$/.test(f) && !f.includes('/__tests__/')),
);
const renglones = (f: string) => readFileSync(join(RAIZ, f), 'utf8').split('\n');

test('ningún texto de la app ni de los correos usa el punto centrado o la viñeta', () => {
  assert.ok(archivos.length > 200, `se revisaron solo ${archivos.length} archivos`);
  const malos = archivos
    .filter((f) => !PENDIENTES_DE_OTRA_RAMA.includes(f))
    .flatMap((f) => renglones(f)
      .map((texto, i) => ({ texto, donde: `${f}:${i + 1}` }))
      .filter(({ texto }) => PUNTO.test(texto) && !EXCEPCIONES.some((e) => e.archivo === f && e.renglon.test(texto)))
      .map(({ texto, donde }) => `${donde}: ${texto.trim().slice(0, 120)}`));
  assert.deepEqual(malos, [], 'Separá con guion, coma o dos renglones');
});

test('cada excepción del punto centrado sigue haciendo falta', () => {
  for (const e of EXCEPCIONES) assert.ok(renglones(e.archivo).some((l) => PUNTO.test(l) && e.renglon.test(l)), `sobra: ${e.archivo} (${e.motivo})`);
});

test('lo guardado de antes se muestra sin el punto', () => {
  assert.equal(sinPuntoCentrado('Horario de clases · 1.er periodo 2027'), 'Horario de clases - 1.er periodo 2027');
  assert.equal(sinPuntoCentrado('Horario de clases - 1.er periodo 2027'), 'Horario de clases - 1.er periodo 2027');
  assert.equal(sinPuntoCentrado('Llevá:\n\n• Carnet\n  • Cédula\n\nEn la sede'), 'Llevá:\n\n- Carnet\n- Cédula\n\nEn la sede');
  assert.equal(sinPuntoCentrado('Una cuenta: 3·4 = 12'), 'Una cuenta: 3·4 = 12');
  assert.deepEqual(conTituloSinPunto({ id: 'x', titulo: 'Horario de finales · julio 2027' }), { id: 'x', titulo: 'Horario de finales - julio 2027' });
  assert.deepEqual(avisoSinPunto({ cuerpo: '• Uno\n• Dos' }), { cuerpo: '- Uno\n- Dos' });
  assert.deepEqual(
    tramiteSinPunto({ contacto: 'secgen@qui.una.py · (021) 729 0030', plazo: null, donde: 'Secretaría\nPlanta baja', costo: null }),
    { contacto: 'secgen@qui.una.py, (021) 729 0030', plazo: null, donde: 'Secretaría\nPlanta baja', costo: null },
  );
});
