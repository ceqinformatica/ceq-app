/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { cuentaAbierta, fijarCuentaAbierta, type Cuenta } from '../cuenta-abierta.ts';
import { esEscrituraDeArchivo, RPC_QUE_GUARDAN, RPC_SIN_CAMBIOS_VISIBLES } from '../escrituras.ts';
import { clienteDe, crearFetchDeLaApp } from '../pedidos.ts';
import { cuentaDelToken, motivoParaNoGuardar, sesionDelToken } from '../red-sesion.ts';

const token = (uid: string) => `x.${Buffer.from(JSON.stringify({ sub: uid, nombre: 'Peña' })).toString('base64url')}.x`;

/** La biblioteca de verdad, con la red de mentira: `salieron` es lo que llegó al servidor, y con qué cuenta. */
function armar() {
  const salieron: string[] = [];
  let demora = Promise.resolve();
  const red = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    assert.equal(h.get('x-ceq-cuenta'), null, 'la marca no sale del celular');
    salieron.push(`${cuentaDelToken(h.get('Authorization'))}: ${init?.method} ${new URL(String(entrada)).pathname.replace(/^\/(rest|storage)\/v1\//, '')}`);
    await demora;
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const cliente = createClient('https://x.supabase.co', 'publica', {
    accessToken: async () => token(cuentaAbierta().uid ?? 'nadie'),
    global: { fetch: crearFetchDeLaApp({ red, clavePublica: 'publica', haySesion: () => cuentaAbierta().uid !== null }) },
  });
  return { salieron, cliente, con: (c: Cuenta) => clienteDe(cliente, c), demorar: (p: Promise<void>) => { demora = p; } };
}

test('lo que quedaba por guardar al cambiar de cuenta no se guarda en la nueva', async () => {
  const { salieron, con, demorar } = armar();
  fijarCuentaAbierta('A');
  const miCuenta = cuentaAbierta();
  let soltar = () => {};
  demorar(new Promise((r) => { soltar = r; }));
  // Como "guardar la firma" con la asistencia sin marcar: dos funciones, una después de la otra.
  const guardarFirma = async () => {
    const uno = await con(miCuenta).rpc('guardar_asistencia', {});
    const dos = await con(miCuenta).from('materias_estudiante').upsert({ estado: 'firmada' });
    return [uno.error, dos.error];
  };
  const enCamino = guardarFirma();
  await new Promise((r) => setTimeout(r, 5));
  fijarCuentaAbierta(null);
  fijarCuentaAbierta('B');
  soltar();
  const [uno, dos] = await enCamino;
  assert.equal(uno, null, 'lo que ya había salido contesta como siempre');
  assert.match(dos!.message, /Se cambió de cuenta/);
  assert.deepEqual(salieron, ['A: POST rpc/guardar_asistencia']);
});

test('cada forma de guardar pasa por la barrera: insertar, cambiar, borrar, funciones y archivos', async () => {
  const { salieron, cliente, con } = armar();
  fijarCuentaAbierta('A');
  const deA = cuentaAbierta();
  const guardar = (c: ReturnType<typeof con> | typeof cliente) => [
    c.from('horario').insert({ a: 1 }), c.from('horario').update({ a: 1 }).eq('id', 1), c.from('horario').upsert({ a: 1 }), c.from('horario').delete().eq('id', 1),
    c.rpc('guardar_final', {}), c.storage.from('carnets').upload('a/b.jpg', new ArrayBuffer(1)), c.storage.from('carnets').remove(['a/b.jpg']),
  ];
  const errores = async (l: ReturnType<typeof guardar>) => (await Promise.all(l)).map((r) => r.error?.message ?? null);
  assert.deepEqual(await errores(guardar(con(deA))), Array(7).fill(null));
  assert.equal(salieron.length, 7);
  assert.ok(salieron.every((x) => x.startsWith('A: ')));
  // Con otra cuenta abierta, o sin decir de quién es, no sale ninguno.
  fijarCuentaAbierta('B');
  for (const e of await errores(guardar(con(deA)))) assert.match(e!, /Se cambió de cuenta/);
  for (const e of await errores(guardar(cliente))) assert.match(e!, /no dice de qué cuenta/);
  assert.equal(salieron.length, 7);
  // Leer sigue igual.
  assert.equal((await cliente.from('avisos').select('*')).error, null);
  assert.equal((await con(cuentaAbierta()).from('eventos').select('*')).error, null);
});

test('la sesión del token: la misma al renovarla, otra al confirmar la contraseña', () => {
  const con = (d: object) => `x.${Buffer.from(JSON.stringify(d)).toString('base64url')}.y`;
  assert.equal(sesionDelToken(con({ sub: 'A', session_id: 's1', exp: 1 })), 's1');
  assert.equal(sesionDelToken(con({ sub: 'A', session_id: 's1', exp: 2 })), 's1');
  assert.equal(sesionDelToken(con({ sub: 'Ñandú', session_id: 's2' })), 's2');
  for (const malo of [null, undefined, '', 'ilegible', con({ sub: 'A' })]) assert.equal(sesionDelToken(malo), null);
});

test('la barrera mira la cuenta abierta y también el token con el que sale', () => {
  assert.equal(motivoParaNoGuardar('A', 'A', `Bearer ${token('A')}`), null);
  assert.equal(motivoParaNoGuardar('A', 'A', 'Bearer ilegible'), null);
  assert.match(motivoParaNoGuardar('A', 'B', `Bearer ${token('B')}`)!, /Se cambió/);
  // La sesión ya es otra y la app todavía no se enteró.
  assert.match(motivoParaNoGuardar('A', 'A', `Bearer ${token('B')}`)!, /Se cambió/);
  assert.match(motivoParaNoGuardar(null, 'A', `Bearer ${token('A')}`)!, /no dice/);
  const o = 'https://x.supabase.co/storage/v1/object';
  assert.equal(esEscrituraDeArchivo(`${o}/carnets/a.jpg`, 'POST'), true);
  assert.equal(esEscrituraDeArchivo(`${o}/carnets`, 'DELETE'), true);
  for (const lee of ['sign/carnets/a.jpg', 'list/carnets']) assert.equal(esEscrituraDeArchivo(`${o}/${lee}`, 'POST'), false);
  assert.equal(esEscrituraDeArchivo(`${o}/carnets/a.jpg`, 'GET'), false);
});

/** Lo que un archivo hace con Supabase sin pasar por `conCuenta`, o con una cuenta que no es la del principio. */
function fueraDeLaBarrera(archivo: string, codigo: string): string[] {
  const c = codigo.replace(/\/\*[^]*?\*\/|(?<=^|[\s;{}(,])\/\/.*$/gm, '');
  const mal: string[] = [];
  const ver = (re: RegExp, bien: (m: RegExpMatchArray) => boolean) => {
    for (const m of c.matchAll(re)) if (!bien(m)) mal.push(`${archivo}: ${c.slice(m.index, m.index + 90).replace(/\s+/g, ' ')}`);
  };
  if (!/^src\/lib\/(supabase|pedidos)\.ts$/.test(archivo)) {
    // `supabase` solo lee: sesión, select, funciones que no guardan, listas y enlaces de archivos. Nada más, ni pasarlo a otro.
    ver(/(?<![\w.'"/@-]|typeof )supabase\b(?!\s*[,}][^\n]*from ')(?!\s*\}?\s*from ')/g, (m) => {
      const sigue = c.slice(m.index);
      const rpc = /^supabase\s*\.rpc\(\s*'(\w+)'/.exec(sigue);
      if (rpc) return RPC_SIN_CAMBIOS_VISIBLES.has(rpc[1]) && !RPC_QUE_GUARDAN.has(rpc[1]);
      return /^supabase\s*\.auth\b/.test(sigue)
        || /^supabase\s*\.from\(\s*[^()]+\)\s*\.select\(/.test(sigue)
        || /^supabase\s*\.storage\s*\.from\([^()]+\)\s*\.(list|createSignedUrls?|getPublicUrl|download)\(/.test(sigue)
        || /^supabase\s*\.functions\s*\.invoke\('preguntar-reglamento'/.test(sigue);
    });
    ver(/\bcreateClient\b|\/rest\/v1\/|\bclienteDe\b/g, () => /^src\/lib\/(red-sesion|escrituras)\.ts$/.test(archivo));
  }
  // La cuenta llega de afuera (las funciones) o de `useCuenta` (las pantallas): nunca se la vuelve a tomar en el medio.
  if (archivo !== 'src/lib/supabase.ts') ver(/\bconCuenta\((?!\))/g, (m) => c.startsWith('conCuenta(miCuenta)', m.index));
  ver(/\bmiCuenta\s*=(?!=|>)/g, (m) => /^miCuenta = useCuenta\(\);/.test(c.slice(m.index)));
  ver(/\bcuentaAbierta\b/g, () => ['src/lib/cuenta-abierta.ts', 'src/lib/pedidos.ts', 'src/components/useCuenta.ts', 'src/lib/auth.ts'].includes(archivo));
  ver(/\{\s*uid:[^,}]*\}\s*(as|satisfies) Cuenta\b/g, () => false);
  return mal;
}

test('no hay ningún guardado en la app que no pase por la barrera', () => {
  const archivos = (readdirSync('src', { recursive: true }) as string[]).map((a) => `src/${a.replaceAll('\\', '/')}`)
    .filter((a) => /\.tsx?$/.test(a) && !a.includes('__tests__'));
  assert.ok(archivos.length > 200);
  assert.deepEqual(archivos.flatMap((a) => fueraDeLaBarrera(a, readFileSync(a, 'utf8'))), []);
  // En `auth.ts`, una sola vez: cerrar la sesión que abrió por error un enlace de otra cuenta.
  assert.equal(readFileSync('src/lib/auth.ts', 'utf8').match(/cuentaAbierta\(\)/g)?.length, 1);
});

test('la prueba de arriba encuentra las distintas formas de saltearse la barrera', () => {
  for (const malo of [
    "await supabase.from('horario').insert(x);",
    "await supabase\n    .from('horario')\n    .delete().eq('id', id);",
    "const tabla = supabase.from('horario');",
    "await supabase.rpc('guardar_final', {});",
    "await supabase.rpc('una_funcion_nueva', {});",
    "await supabase.rpc(nombre, {});",
    "await supabase.storage.from(BUCKET).remove([a]);",
    'agregarExamenes(supabase, filas);',
    'const { from } = supabase;',
    'await conCuenta(cuentaAbierta()).from(t).insert(x);',
    'const miCuenta = cuentaAbierta();',
    'await conCuenta({ uid }).from(t).insert(x);',
    "const otro = createClient(url, clave);",
  ]) assert.ok(fueraDeLaBarrera('src/datos/x.ts', malo).length, malo);
  for (const bueno of [
    "import { conCuenta, supabase } from '../lib/supabase';",
    "import { supabase } from '../lib/supabase';",
    "const { data } = await supabase.from('avisos').select('*');",
    "await supabase.rpc('listar_estudiantes');",
    "await conCuenta(miCuenta).from('horario').insert(x);",
    '  const miCuenta = useCuenta();',
    "// supabase.from('x').insert",
  ]) assert.deepEqual(fueraDeLaBarrera('src/datos/x.ts', bueno), [], bueno);
});
