/**
 * Mide en cuántas preguntas de estudiantes la búsqueda real (asistente_buscar) trae el texto que las contesta, tal como se
 * escribieron y como las manda la app (curie-tecleo.ts). Solo lee.
 *
 *   PGHOST=... PGPORT=... PGUSER=... node scripts/medir-curie.mjs src/lib/__tests__/curie-preguntas.txt
 *   (o curie-preguntas-mal.txt)
 *
 * Necesita una base LOCAL con las migraciones y, cargado como documento del asistente, el texto completo del Régimen Académico:
 * el repo trae solo el resumen, así que sin eso las preguntas de "Art." no se pueden medir. Nunca contra producción.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { corregirPregunta, prepararConsulta } from '../src/lib/curie-tecleo.ts';

if (/supabase\.(co|com)/.test(process.env.PGHOST ?? '')) throw new Error('Solo contra una base local.');
const preguntas = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  // El texto esperado puede llevar "|" entre paréntesis: "Art. (49|50) |cuanto dura la firma".
  const fin = l.startsWith('(') || /^Art\. \(/.test(l) ? l.indexOf('|', l.indexOf(')')) : l.indexOf('|');
  return { espera: new RegExp(l.slice(0, fin).replace(/\./g, '\\.').replace(/^(Art.*)$/, '$1(?!\\d)')), texto: l.slice(fin + 1).split('|')[0] };
});
const comillas = (s) => `'${s.replace(/'/g, "''")}'`;
const filas = preguntas.flatMap(({ texto }, i) => [texto, prepararConsulta(texto, texto).consulta].map((p, k) => `(${i},${k},${comillas(p)})`));
const sql = `select json_agg(t) from (select v.i, v.k, s.o, s.doc_titulo || ' ' || regexp_replace(s.doc_texto, '\\s+', ' ', 'g') as x
  from (values ${filas.join(',')}) v(i, k, p) cross join lateral public.asistente_buscar(v.p, 6) with ordinality s(doc_titulo, doc_url, doc_texto, o) order by 1, 2, 3) t`;
const salida = JSON.parse(execFileSync('psql', ['-tA'], { input: sql, maxBuffer: 1 << 28 }).toString()) ?? [];
const puesto = (i, k) => salida.filter((r) => r.i === i && r.k === k).findIndex((r) => preguntas[i].espera.test(r.x)) + 1;
const antes = preguntas.map((_, i) => puesto(i, 0)), ahora = preguntas.map((_, i) => puesto(i, 1));
console.log(`${preguntas.length} preguntas. Tal como se escribieron: ${antes.filter(Boolean).length}. Como las manda la app: ${ahora.filter(Boolean).length}.`);
preguntas.forEach((p, i) => { if (!ahora[i]) console.log(`${antes[i] ? 'SE PERDIÓ' : 'no llega'}: ${p.espera.source} | ${p.texto} | ${corregirPregunta(p.texto).texto}`); });
