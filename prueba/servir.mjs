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
const ESPIA = process.argv[4] === 'espia';
const GUION = `let antes='';const mirar=(m)=>{const v=visualViewport,r=document.getElementById('root').getBoundingClientRect(),c=document.activeElement.getBoundingClientRect();const x=[m,navigator.standalone?'app':'safari','inner '+innerHeight,'vv '+Math.round(v.height)+' off '+Math.round(v.offsetTop)+' page '+Math.round(v.pageTop),'scroll '+Math.round(scrollY),'root '+Math.round(r.top)+'-'+Math.round(r.bottom),document.activeElement.tagName+' '+Math.round(c.top)+'-'+Math.round(c.bottom)].join(' | ');if(x.slice(m.length)!==antes){antes=x.slice(m.length);fetch('/espia?'+encodeURIComponent(x))}};setInterval(()=>mirar('reloj'),500);`;
createServer((q, r) => {
  if (ESPIA && q.url.startsWith('/espia.js')) { r.setHeader('Content-Type', 'text/javascript'); return r.end(GUION); }
  if (ESPIA && q.url.startsWith('/espia?')) { console.log('ESPIA', new Date().toISOString().slice(14, 23), decodeURIComponent(q.url.slice(7))); return r.end(''); }
  if (ESPIA && /ico|touch|manifest/.test(q.url)) console.log('ESPIA ícono', q.url, (q.headers['user-agent'] ?? '').slice(0, 60));
  const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  let f = join(carpeta, normalize(ruta));
  // Como Cloudflare: lo que está en node_modules no se sube, y contesta la página de inicio.
  if ((reglas.length && ruta.includes('/node_modules/')) || !existsSync(f) || statSync(f).isDirectory()) f = join(carpeta, 'index.html');
  for (const [p, hs] of reglas) if (p.endsWith('*') ? ruta.startsWith(p.slice(0, -1)) : p === ruta) for (const [k, v] of hs) if (k !== 'Strict-Transport-Security') r.setHeader(k, v);
  r.setHeader('Content-Type', TIPOS[extname(f)] ?? 'application/octet-stream');
  r.end(ESPIA && f.endsWith('index.html') ? readFileSync(f, 'utf8').replace('</body>', '<script src="/espia.js"></script></body>') : readFileSync(f));
}).listen(Number(puerto), () => console.log('sirviendo', carpeta, puerto));
