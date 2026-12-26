/**
 * Genera src/lib/curie-palabras.ts: las palabras del español que existen y están a un error de tipeo de algo que Curie
 * conoce. Hay que volver a correrlo si cambia el LEXICO, `corregir` o los nombres de las materias, o el vocabulario de
 * curie-tecleo.ts.
 *
 *   python3 -m pip install wordfreq==3.1.1
 *   node scripts/curie-palabras.mjs
 *
 * Los datos de frecuencia son de wordfreq (ver TERCEROS.md).
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { corregir, errores, IDEAS, sinTildes, topeNombre } from '../src/lib/curie-entender.ts';
import { corregirPregunta } from '../src/lib/curie-tecleo.ts';
import { PALABRAS_REALES } from '../src/lib/curie-palabras.ts';

/** Frecuencia mínima (escala Zipf de wordfreq). Más bajo suma palabras raras y también errores de tipeo. */
const MINIMO = 2.5;
/** Errores de tipeo tan comunes que wordfreq los cuenta como palabras: se tienen que corregir. Revisadas a mano una por una. */
const SON_ERRORES = new Set('agora alquien bein conciente cuado cundo depues desarollo devo empeza empieze empiezen entoces entonce essa esso estoi firm guien hize jajaj jajja norm ocaciones pasao poque present program qual quando quen quier samana special teni tien tine tinen todxs vien'.split(' '));

const PYTHON = `
import json, re, wordfreq
print(json.dumps([[w, wordfreq.zipf_frequency(w, 'es')] for w in wordfreq.top_n_list('es', 300000) if re.fullmatch('[a-záéíóúüñ]{4,16}', w)]))
`;
const frecuencia = new Map();
for (const [w, f] of JSON.parse(execFileSync('python3', ['-c', PYTHON], { maxBuffer: 1 << 28 }).toString())) {
  const s = sinTildes(w);
  frecuencia.set(s, Math.max(frecuencia.get(s) ?? 0, f));
}

const carpeta = new URL('../supabase/datos-fcq/', import.meta.url);
const nombres = new Set();
for (const f of readdirSync(carpeta).filter((x) => /^[A-Z]+-20\d\d\.json$/.test(x))) {
  const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8'));
  for (const [, nombre] of [...p.materias, ...(p.optativas?.materias ?? [])]) for (const w of sinTildes(nombre).split(/[^a-z]+/)) if (w.length > 3) nombres.add(w);
}

// La lista anterior no puede influir en la nueva.
PALABRAS_REALES.clear();
const seParece = (w) => {
  const c = corregir(w);
  if (c && c !== w && !IDEAS.get(c).has('general')) return true;
  // Lo mismo para las preguntas de reglamento: "pasarme" no es "pásame" ni "copio", "copia".
  if (corregirPregunta(w).cambio) return true;
  const tope = topeNombre(w.length);
  return [...nombres].some((n) => w !== `${n}s` && w !== `${n}es` && !n.startsWith(w) && errores(w, n, tope) <= tope);
};
const elegidas = [...frecuencia].filter(([w, f]) => f >= MINIMO && !SON_ERRORES.has(w) && !IDEAS.has(w) && !nombres.has(w) && seParece(w)).map(([w]) => w).sort();

const renglones = [''];
for (const w of elegidas) {
  const ultimo = renglones[renglones.length - 1];
  if (ultimo.length + w.length + 1 > 220) renglones.push(w); else renglones[renglones.length - 1] = ultimo ? `${ultimo} ${w}` : w;
}
writeFileSync(new URL('../src/lib/curie-palabras.ts', import.meta.url), `/**
 * Palabras del español que están a un error de tipeo de una palabra que Curie conoce, o del nombre de una materia, y son
 * otra cosa: "quitaron" (quedaron), "meses" (mesas), "puntos". Una palabra que existe no se corrige.
 *
 * Generada por scripts/curie-palabras.mjs: no se edita a mano. Para sumar una palabra que Curie no tiene que corregir, usar
 * COMUNES en curie-entender.ts; para sacar un error de tipeo, SON_ERRORES en el script.
 *
 * Este archivo, a diferencia del resto del repositorio, está bajo CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
 * Es una selección modificada de los datos de wordfreq, de Robyn Speer (https://github.com/rspeer/wordfreq): se filtraron por
 * frecuencia y por parecido, y se les sacaron las tildes y la frecuencia. Créditos completos en TERCEROS.md.
 */
export const PALABRAS_REALES = new Set(\`
${renglones.join('\n')}
\`.trim().split(/\\s+/));
`);
console.log(`${elegidas.length} palabras`);
