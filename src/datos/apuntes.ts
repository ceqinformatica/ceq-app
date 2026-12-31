/**
 * Apuntes y enlaces que guarda cada estudiante en sus materias. La base solo deja leer y escribir los propios.
 * Se cargan todos juntos (son pocos y cortos): así, sin internet, están los de todas las materias.
 */
import { conCuenta, supabase } from '../lib/supabase';
import { faltaLaTabla, type DatosApunte } from '../lib/apuntes';
import { lanzar } from '../lib/errores';
import type { ApunteDb } from '../lib/tipos-db';
import { db, esperar, idDemo, MODO_DEMO, UID_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';
import { guardarCache, leerCache, leerCacheYa, sellar } from './cache';

/** `disponible` en false: la base todavía no tiene la tabla y la sección no se muestra. */
export type MisApuntes = { disponible: boolean; lista: ApunteDb[] };

export async function cargarApuntes(): Promise<MisApuntes> {
  if (MODO_DEMO) {
    await esperar(150);
    return { disponible: true, lista: [...db.apuntes] };
  }
  const { data, error } = await supabase.from('apuntes_materia').select('*').order('created_at').order('id').limit(500);
  if (faltaLaTabla(error)) return { disponible: false, lista: [] };
  lanzar(error);
  return { disponible: true, lista: data ?? [] };
}

/** Los deja leídos antes de entrar a una materia, para que no aparezcan tarde y corran lo de abajo. Si no se puede, se leen al entrar. */
export async function adelantarApuntes(): Promise<void> {
  if (leerCacheYa('apuntes') || (await leerCache('apuntes'))) return;
  const sello = sellar();
  const leidos = await cargarApuntes().catch(() => null);
  if (leidos && !leerCacheYa('apuntes')) await guardarCache('apuntes', leidos, sello);
}

/**
 * Agrega uno (con el id que arma la pantalla) o cambia el que ya existe. Devuelve cómo quedó. Al agregar, si se cortó
 * la conexión y se reintenta, el mismo id hace que no se repita.
 */
export async function guardarApunte(miCuenta: Cuenta, id: string, materiaId: string, datos: DatosApunte, nuevo: boolean): Promise<ApunteDb> {
  const { titulo, url, texto } = datos;
  if (MODO_DEMO) {
    await esperar(150);
    const ahora = new Date().toISOString();
    if (nuevo) db.apuntes.push({ ...datos, id: idDemo(), usuario_id: UID_DEMO, materia_id: materiaId, created_at: ahora, updated_at: ahora });
    else db.apuntes = db.apuntes.map((a) => (a.id === id ? { ...a, titulo, url, texto, updated_at: ahora } : a));
    return nuevo ? db.apuntes.at(-1)! : db.apuntes.find((a) => a.id === id)!;
  }
  if (nuevo) {
    const { data, error } = await conCuenta(miCuenta).from('apuntes_materia').insert({ id, materia_id: materiaId, ...datos }).select('*');
    // El primer intento había llegado: se deja como lo escribió ahora.
    if (error?.code !== '23505') {
      lanzar(error);
      return data![0];
    }
  }
  const { data, error } = await conCuenta(miCuenta).from('apuntes_materia').update({ titulo, url, texto }).eq('id', id).select('*');
  lanzar(error);
  if (!data?.length) throw new Error('Este apunte ya no existe. Cerrá y volvé a abrir la materia.');
  return data[0];
}

export async function borrarApunte(miCuenta: Cuenta, id: string): Promise<void> {
  if (MODO_DEMO) {
    db.apuntes = db.apuntes.filter((a) => a.id !== id);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('apuntes_materia').delete().eq('id', id);
  lanzar(error);
}
