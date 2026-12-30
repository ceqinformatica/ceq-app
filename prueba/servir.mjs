// Sirve la carpeta como Cloudflare Pages: los archivos, y para lo demás la página de inicio. Con los encabezados de _headers.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const [carpeta, puerto = '8080'] = process.argv.slice(2);
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json' };
const reglas = [];
if (existsSync(join(carpeta, '_headers'))) for (const l of readFileSync(join(carpeta, '_headers'), 'utf8').split('\n')) {
  if (/^\//.test(l)) reglas.push([l.trim(), []]);
  else if (l.trim()) reglas.at(-1)[1].push(l.trim().split(/:\s*(.*)/s).slice(0, 2));
}
createServer((q, r) => {
  const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  let f = join(carpeta, normalize(ruta));
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(carpeta, 'index.html');
  for (const [p, hs] of reglas) if (p.endsWith('*') ? ruta.startsWith(p.slice(0, -1)) : p === ruta) for (const [k, v] of hs) if (k !== 'Strict-Transport-Security') r.setHeader(k, v);
  r.setHeader('Content-Type', TIPOS[extname(f)] ?? 'application/octet-stream');
  r.end(readFileSync(f));
}).listen(Number(puerto), () => console.log('sirviendo', carpeta, puerto));
