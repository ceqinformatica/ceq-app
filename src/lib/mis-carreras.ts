/**
 * Varias carreras por estudiante (30/12/2026). Funciones puras.
 *
 * El perfil guarda la carrera que se ve AHORA (la activa): las pantallas siguen ese plan. Los avisos y recordatorios
 * llegan de todas las carreras de la lista (migración 20261231060000). La lista de carreras cargadas está en `carreras_estudiante`; cambiar de carrera es poner una de esa
 * lista como la activa. Las materias, notas y finales son de cada plan, así que no se mezclan ni se pierden.
 */
import { normalizarCi } from './carnet.ts';

export const TOPE_CARRERAS = 5;

export interface CarreraCargada {
  /** Fila de la lista; null si todavía no está (o la tabla no está disponible). */
  id: string | null;
  carreraId: string;
  planId: string;
  anio: number | null;
  carreraNombre: string;
  planNombre: string;
  activa: boolean;
}

interface FilaLista { id: string; carrera_id: string; plan_id: string; anio_ingreso: number | null; carreraNombre?: string; planNombre?: string }
interface PerfilMin { carrera_id: string | null; plan_id: string | null; anio_ingreso: number | null }

/**
 * La lista para mostrar: la activa primero y las demás en el orden en que se cargaron. Si el perfil tiene una
 * carrera que no está en la lista (cuenta de antes, o tabla sin aplicar), igual aparece.
 */
export function armarLista(perfil: PerfilMin | null | undefined, filas: FilaLista[] | null | undefined): CarreraCargada[] {
  const activo = perfil?.plan_id ?? null;
  const vistos = new Set<string>();
  const salida: CarreraCargada[] = [];
  const agregar = (f: FilaLista | null, carreraId: string, planId: string, anio: number | null, activa: boolean) => {
    if (vistos.has(planId)) return;
    vistos.add(planId);
    salida.push({ id: f?.id ?? null, carreraId, planId, anio, carreraNombre: f?.carreraNombre ?? '', planNombre: f?.planNombre ?? '', activa });
  };
  const propia = activo ? (filas ?? []).find((f) => f.plan_id === activo) ?? null : null;
  if (perfil?.plan_id && perfil.carrera_id) agregar(propia, perfil.carrera_id, perfil.plan_id, perfil.anio_ingreso ?? propia?.anio_ingreso ?? null, true);
  for (const f of filas ?? []) agregar(f, f.carrera_id, f.plan_id, f.anio_ingreso, false);
  return salida;
}

/** Los nombres que no llegaron con la fila (la activa sin fila) se completan con lo que se sabe. */
export function conNombres(lista: CarreraCargada[], carreras: { id: string; nombre: string }[], planes: { id: string; nombre: string }[]): CarreraCargada[] {
  return lista.map((c) => ({
    ...c,
    carreraNombre: c.carreraNombre || carreras.find((x) => x.id === c.carreraId)?.nombre || 'Carrera',
    planNombre: c.planNombre || planes.find((x) => x.id === c.planId)?.nombre || 'Plan',
  }));
}

export const yaCargada = (lista: CarreraCargada[], planId: string | null | undefined) => !!planId && lista.some((c) => c.planId === planId);

/** Pantallas que muestran lo publicado para la carrera a la vista: las abre una notificación de una carrera. */
const RUTAS_DE_LA_CARRERA = ['/finales-fechas', '/agenda'];
export const rutaSigueLaCarrera = (ruta: string) => RUTAS_DE_LA_CARRERA.includes(ruta);

/** A cuál de tus carreras hay que pasar para ver algo de `carreraId`. Null si ya es la que ves o si no la tenés. */
export function carreraParaAbrir(lista: CarreraCargada[], carreraId: string): CarreraCargada | null {
  if (lista.some((c) => c.activa && c.carreraId === carreraId)) return null;
  return lista.find((c) => c.carreraId === carreraId) ?? null;
}

export const puedeAgregar = (lista: CarreraCargada[]) => lista.length < TOPE_CARRERAS;

/** "Ana María Pérez Gómez" -> nombre "Ana María", apellido "Pérez Gómez" (la persona lo corrige si hace falta). */
export function separarNombre(completo: string | null | undefined): { nombre: string; apellido: string } {
  const partes = (completo ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length <= 1) return { nombre: partes[0] ?? '', apellido: '' };
  const corte = Math.ceil(partes.length / 2);
  return { nombre: partes.slice(0, corte).join(' '), apellido: partes.slice(corte).join(' ') };
}

export const unirNombre = (nombre: string, apellido: string) => `${nombre.trim()} ${apellido.trim()}`.replace(/\s+/g, ' ').trim();

/** Primera parte del registro. La cédula es opcional: vacía no molesta, pero si se escribe tiene que ser válida. */
export function problemaDatosPersonales(d: { nombre: string; apellido: string; ci: string }): string | null {
  if (d.nombre.trim().length < 2) return 'Escribí tu nombre.';
  if (d.apellido.trim().length < 2) return 'Escribí tu apellido.';
  const ci = normalizarCi(d.ci);
  if (ci && (ci.length < 4 || ci.length > 12)) return 'La cédula tiene que tener entre 4 y 12 caracteres, o dejala vacía.';
  return null;
}

export const anioIngresoValido = (anio: string, hoy = new Date().getFullYear()) => !anio || (Number(anio) >= 1990 && Number(anio) <= hoy);
