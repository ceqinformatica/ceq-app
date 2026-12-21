/**
 * Materias del plan 2018 que la auditoría del 4/12/2026 dejó por revisar con la
 * Secretaría o la cátedra: el plan 2018 y el 2026 no coinciden en tener práctica.
 * Fuente: supabase/datos-fcq/AUDITORIA.md. Sin dependencias, se prueba con node --test.
 */
export interface MateriaARevisar {
  sigla: string; nombre: string; plan2018: string; plan2026: string;
  /** Va primero: la diferencia entre los planes es enorme (verificación del CEQ, 18/12). */
  prioridad?: string;
}

export const MATERIAS_A_REVISAR: readonly MateriaARevisar[] = [
  { sigla: 'F', nombre: 'Radiofarmacia', plan2018: '2 T+RP / 2 Lab.', plan2026: '3 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'F', nombre: 'Farmacoeconomía', plan2018: '2 T+RP / 2 Lab.', plan2026: '3 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'F', nombre: 'Gerenciamiento de Plantas Farmacéuticas', plan2018: '2 T+RP / 2 Lab.', plan2026: '3 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'B', nombre: 'Bioinformática', plan2018: '2 T+RP / 2 Lab.', plan2026: '3 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'B', nombre: 'Banco de Sangre y Hemovigilancia', plan2018: '2 T+RP / 2 Lab.', plan2026: '2 T / 1 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Computación y Algoritmia para Ingeniería', plan2018: '3 T+RP / 3 Lab.', plan2026: '2 T / 3 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Bioquímica', plan2018: '2 T+RP / 2 Lab.', plan2026: '2 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Diseño Técnico', plan2018: '0 T+RP / 3 Lab.', plan2026: '2 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Operaciones Unitarias III', plan2018: '3 T+RP / 3 Lab.', plan2026: '3 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Instrumentación y Control de Procesos', plan2018: '4 T+RP / 1 Lab.', plan2026: '2 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'IQ', nombre: 'Simulación y Optimización de Procesos', plan2018: '3 T+RP / 3 Lab.', plan2026: '2 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'QI', nombre: 'Gestión y Control de Procesos', plan2018: '4 T+RP / 0 Lab.', plan2026: '2 T / 0 RP / 2 P' },
  { sigla: 'QI', nombre: 'Gestión de Calidad', plan2018: '4 T+RP / 0 Lab.', plan2026: '2 T / 0 RP / 2 P' },
  { sigla: 'QI', nombre: 'Química Analítica Aplicada al Peritaje', plan2018: '3 T+RP / 0 Lab.', plan2026: '2 T / 0 RP / 2 P (carga distinta)' },
  { sigla: 'CTA', nombre: 'Gestión de Calidad', plan2018: '4 T+RP / 0 Lab.', plan2026: '2 T / 0 RP / 2 P' },
  { sigla: 'CTA', nombre: 'Introducción a la Ingeniería de Alimentos', plan2018: '4 T+RP / 2 Lab.', plan2026: '2 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'CTA', nombre: 'Envases y Embalajes', plan2018: '3 T+RP / 0 Lab.', plan2026: '2 T / 0 RP / 1 P' },
  { sigla: 'N', nombre: 'Alimentación y Cultura', plan2018: '2 T+RP / 2 Lab.', plan2026: '2 T / 0 RP / 0 P (carga distinta)' },
  { sigla: 'N', nombre: 'Metodología de la Investigación II', plan2018: '3 T+RP / 2 Lab.', plan2026: '2 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'N', nombre: 'Trabajo de Grado', plan2018: '3 T+RP / 25 Lab.', plan2026: '2 T / 0 RP / 0 P (carga distinta)', prioridad: '25 horas de laboratorio en 2018 y ninguna en 2026' },
  { sigla: 'IA', nombre: 'Computación y Algoritmia para Ingeniería', plan2018: '3 T+RP / 3 Lab.', plan2026: '2 T / 3 RP / 0 P (carga distinta)' },
  { sigla: 'IA', nombre: 'Instrumentación y Control de Procesos', plan2018: '4 T+RP / 1 Lab.', plan2026: '2 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'IA', nombre: 'Procesos en la Industria Alimentaria II', plan2018: '6 T+RP / 1 Lab.', plan2026: '4 T / 2 RP / 0 P (carga distinta)' },
  { sigla: 'IA', nombre: 'Tecnología Cervecera', plan2018: '2 T+RP / 2 Lab.', plan2026: '3 T / 0 RP / 0 P (carga distinta)' },
];

/** Sin tildes, mayúsculas ni espacios de más, para comparar nombres. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** ¿Esta materia de esa carrera está en la lista de revisión? */
export function aRevisar(sigla: string | null | undefined, nombre: string): MateriaARevisar | undefined {
  const n = normalizar(nombre);
  const s = (sigla ?? '').toUpperCase();
  return MATERIAS_A_REVISAR.find((m) => m.sigla === s && normalizar(m.nombre) === n);
}

/** Marca de "revisada" que comparten los admins (tabla revision_materias), con la validación de la Secretaría aparte. */
export interface MarcaRevision {
  materiaId: string; porId: string | null; porNombre: string | null; en: string;
  /** La Secretaría o la cátedra confirmó cómo es de verdad (null: todavía no). */
  validada?: { porId: string | null; porNombre: string | null; en: string } | null;
}

/**
 * Las marcas que un admin tenía guardadas solo en su celular (antes de que se
 * compartieran) y que hay que subir: las de materias que siguen en la lista y
 * que ningún otro admin marcó ya.
 */
export function marcasLocalesParaSubir(locales: unknown, remotas: Set<string>, visibles: Set<string>): string[] {
  if (!Array.isArray(locales)) return [];
  return [...new Set(locales.filter((id): id is string => typeof id === 'string'))].filter((id) => visibles.has(id) && !remotas.has(id));
}

/** "Revisada por vos el 18/12", "Revisada por Ana el 18/12" o "Revisada el 18/12" si no se sabe quién. */
export function textoRevisada(m: Pick<MarcaRevision, 'porId' | 'porNombre' | 'en'>, yo: string | null | undefined): string {
  const d = new Date(m.en);
  const fecha = Number.isNaN(d.getTime()) ? '' : ` el ${d.getDate()}/${d.getMonth() + 1}`;
  const quien = m.porId && yo && m.porId === yo ? ' por vos' : m.porNombre?.trim() ? ` por ${m.porNombre.trim()}` : '';
  return `Revisada${quien}${fecha}`;
}

/** "Confirmada con la Secretaría (lo anotó Ana el 18/12)" o "(lo anotaste vos el 18/12)". */
export function textoValidada(v: NonNullable<MarcaRevision['validada']>, yo: string | null | undefined): string {
  const d = new Date(v.en);
  const fecha = Number.isNaN(d.getTime()) ? '' : ` el ${d.getDate()}/${d.getMonth() + 1}`;
  const vos = Boolean(v.porId && yo && v.porId === yo);
  const nombre = v.porNombre?.trim() || '';
  const quien = vos ? 'lo anotaste vos' : nombre ? `lo anotó ${nombre}` : fecha ? 'anotada' : '';
  return `Confirmada con la Secretaría${quien ? ` (${quien}${fecha})` : ''}`;
}

/**
 * Orden de la lista: primero las carreras con una materia prioritaria y,
 * dentro de cada carrera, la prioritaria primero. El resto queda como venía.
 */
export function ordenarParaRevisar<T extends { carrera: string; revisar: MateriaARevisar }>(items: readonly T[]): { carrera: string; items: T[] }[] {
  const carreras = [...new Set(items.map((i) => i.carrera))];
  const conPrioridad = (c: string) => items.some((i) => i.carrera === c && i.revisar.prioridad);
  const orden = [...carreras.filter(conPrioridad), ...carreras.filter((c) => !conPrioridad(c))];
  return orden.map((carrera) => {
    const deEsta = items.filter((i) => i.carrera === carrera);
    return { carrera, items: [...deEsta.filter((i) => i.revisar.prioridad), ...deEsta.filter((i) => !i.revisar.prioridad)] };
  });
}
