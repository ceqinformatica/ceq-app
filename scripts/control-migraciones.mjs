// Añade a cada migración la "guarda" que impide volver a correr una migración vieja
// cuando ya se aplicaron otras más nuevas (re-correrla pisaría funciones nuevas con
// su versión antigua). Idempotente: se puede correr de nuevo sin duplicar nada.
//   node scripts/control-migraciones.mjs          -> escribe las guardas que falten
//   node scripts/control-migraciones.mjs --revisar -> solo lista las que faltan (sale con 1)
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');
export const CONTROL = '20261211010000_control_migraciones';
const MARCA = '-- control-migracion';

const funciones = (sql) => [...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(public\.\w+)/gi)].map((m) => m[1].toLowerCase());

export function analizar() {
  const archivos = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const definiciones = new Map();
  const textos = new Map();
  for (const f of archivos) {
    const sql = readFileSync(join(dir, f), 'utf8');
    textos.set(f, sql);
    for (const fn of new Set(funciones(sql))) definiciones.set(fn, [...(definiciones.get(fn) ?? []), f]);
  }
  const repetidas = new Map([...definiciones].filter(([, fs]) => fs.length > 1));
  // Todas llevan la guarda, no solo las que repiten funciones: las políticas y las
  // restricciones también se redefinen entre archivos (re-correr ajustes_seguridad
  // devolvía "ver socios" a es_validador y abría el padrón). En una base nueva la
  // guarda no hace nada, porque la tabla de control todavía no existe.
  const protegidas = new Set(archivos);
  return { archivos, textos, repetidas, protegidas };
}

const guarda = (nombre) => `${MARCA}: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '${nombre}';
    if hay then
      raise exception 'La migración ${nombre} es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;
`;
const registro = (nombre) => `${MARCA}: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '${nombre}';
  end if;
end $control$;
`;

export function conGuarda(nombre, sql) {
  if (sql.includes(MARCA)) return sql;
  return `${guarda(nombre)}\n${sql.replace(/\s*$/, '\n')}\n${registro(nombre)}`;
}

/**
 * Problema de un nombre para una migración nueva (null si sirve): tiene que
 * tener el formato AAAAMMDDhhmmss_nombre y ser posterior a todas las que ya
 * existen. Así un script nunca reescribe una migración vieja (que la guarda no
 * deja volver a correr) y sus cambios sí llegan a la base.
 */
export function problemaNombreNuevo(nombre, existentes = readdirSync(dir).filter((f) => f.endsWith('.sql'))) {
  if (!/^\d{14}_[a-z0-9_]+$/.test(nombre ?? '')) return 'El nombre tiene que ser AAAAMMDDhhmmss_descripcion (ej.: 20270110120000_tramites_2027).';
  if (existentes.includes(`${nombre}.sql`)) return `Ya existe ${nombre}.sql: las migraciones aplicadas no se reescriben.`;
  const ultima = existentes.map((f) => f.replace('.sql', '')).sort().at(-1);
  // Se comparan los 14 dígitos: el mismo momento con otro nombre ("_tramites_2027"
  // después de "_recordatorios") también duplicaría el timestamp (NC-2).
  if (ultima && nombre.slice(0, 14) <= ultima.slice(0, 14)) return `Tiene que ser posterior a la última (${ultima}).`;
  return null;
}

/** Escribe una migración nueva, con la guarda, y devuelve su ruta. */
export function escribirMigracionNueva(nombre, sql) {
  const problema = problemaNombreNuevo(nombre);
  if (problema) throw new Error(problema);
  const ruta = join(dir, `${nombre}.sql`);
  if (existsSync(ruta)) throw new Error(`Ya existe ${nombre}.sql`);
  writeFileSync(ruta, conGuarda(nombre, sql));
  return ruta;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { textos, protegidas } = analizar();
  const faltan = [];
  for (const f of [...protegidas].sort()) {
    const sql = textos.get(f);
    if (sql.includes(MARCA)) continue;
    faltan.push(f);
    if (!process.argv.includes('--revisar')) writeFileSync(join(dir, f), conGuarda(f.replace('.sql', ''), sql));
  }
  console.log(faltan.length ? `${process.argv.includes('--revisar') ? 'Faltan' : 'Se protegieron'} ${faltan.length}: ${faltan.join(', ')}` : 'Todas las migraciones con funciones repetidas tienen su guarda.');
  if (faltan.length && process.argv.includes('--revisar')) process.exit(1);
}
