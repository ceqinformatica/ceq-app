/**
 * Cálculos del horario semanal: minutos, choques entre clases y cómo
 * acomodar los bloques en la grilla de la semana.
 */

export interface ClaseHora {
  id: string;
  dia_semana: number; // 1 = lunes … 7 = domingo
  hora_inicio: string; // "07:30" o "07:30:00"
  hora_fin: string;
}

/** "07:30" o "07:30:00" → 450. */
export function minutos(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** 450 → "07:30". */
export function textoMinutos(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** "HH:MM" del selector → "HH:MM:00" para la base, o null si no es una hora. */
export function horaParaBase(t: string): string | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)(?::00)?$/.exec(t.trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}:00` : null;
}

/** Dos clases chocan si son el mismo día y sus horarios se pisan (tocarse en el borde no cuenta). */
export function chocan(a: ClaseHora, b: ClaseHora): boolean {
  return a.dia_semana === b.dia_semana
    && minutos(a.hora_inicio) < minutos(b.hora_fin)
    && minutos(b.hora_inicio) < minutos(a.hora_fin);
}

/** Clases de la lista que chocan con la nueva (sin contarse a sí misma si es una edición). */
export function choquesCon<T extends ClaseHora>(nueva: ClaseHora, clases: T[]): T[] {
  return clases.filter((c) => c.id !== nueva.id && chocan(nueva, c));
}

/**
 * Rango de horas que muestra la grilla: de la hora en punto anterior a la
 * primera clase a la hora en punto siguiente a la última. Sin clases, 7 a 13.
 */
export function rangoSemana(clases: ClaseHora[]): { desde: number; hasta: number } {
  if (clases.length === 0) return { desde: 7 * 60, hasta: 13 * 60 };
  const desde = Math.floor(Math.min(...clases.map((c) => minutos(c.hora_inicio))) / 60) * 60;
  const hasta = Math.ceil(Math.max(...clases.map((c) => minutos(c.hora_fin))) / 60) * 60;
  return { desde, hasta: Math.max(hasta, desde + 60) };
}

export interface Bloque<T> {
  clase: T;
  /** Columna dentro del día (0, 1, …) cuando hay clases que se pisan. */
  columna: number;
  /** Cuántas columnas comparte con las que se pisa. */
  columnas: number;
}

/**
 * Acomoda las clases de un día en columnas para que las que se pisan
 * queden lado a lado en lugar de taparse.
 */
export function acomodarDia<T extends ClaseHora>(clases: T[]): Bloque<T>[] {
  const orden = [...clases].sort((a, b) => minutos(a.hora_inicio) - minutos(b.hora_inicio) || minutos(a.hora_fin) - minutos(b.hora_fin));
  const res: Bloque<T>[] = [];
  let grupo: Bloque<T>[] = [];
  let finGrupo = -1;
  const cerrar = () => {
    const n = Math.max(0, ...grupo.map((b) => b.columna + 1));
    grupo.forEach((b) => { b.columnas = n; });
    res.push(...grupo);
    grupo = [];
  };
  for (const c of orden) {
    const ini = minutos(c.hora_inicio);
    if (grupo.length && ini >= finGrupo) cerrar();
    // Primera columna libre: la que tiene su última clase terminada.
    const ocupadas = new Set(grupo.filter((b) => minutos(b.clase.hora_fin) > ini).map((b) => b.columna));
    let col = 0;
    while (ocupadas.has(col)) col++;
    grupo.push({ clase: c, columna: col, columnas: 1 });
    finGrupo = Math.max(finGrupo, minutos(c.hora_fin));
  }
  if (grupo.length) cerrar();
  return res;
}

/** Opciones de aviso antes de clase, en minutos (null = sin aviso). */
export const OPCIONES_AVISO: (number | null)[] = [null, 10, 15, 30, 60];

/** Cuándo avisa una fecha de la agenda (parcial, entrega, final): de 1 hora a 1 semana antes. */
export const OPCIONES_AVISO_FECHA = [60, 180, 1440, 2880, 10080] as const;
/** El que pone la base si no se elige otro (24 h antes). */
export const AVISO_FECHA_POR_DEFECTO = 1440;

export function textoAvisoFecha(min: number): string {
  if (min > 0 && min % 10080 === 0) return min === 10080 ? '1 semana antes' : `${min / 10080} semanas antes`;
  if (min > 0 && min % 1440 === 0) return min === 1440 ? '1 día antes' : `${min / 1440} días antes`;
  return textoAviso(min);
}

/**
 * Línea "aviso" del detalle de una fecha de la agenda. En orden:
 * - la fecha ya pasó: el servidor solo avisa fechas futuras;
 * - recordatorios apagados en Perfil: no llega ningún aviso;
 * - el aviso ya salió (notificado);
 * - ya pasó el momento elegido pero no salió: procesar_notificaciones (cada
 *   minuto) avisa todo lo que tiene fecha futura y el momento cumplido;
 * - si no, "Te avisamos …".
 */
export function textoAvisoDeFecha(
  fechaIso: string, avisoMin: number, notificado: boolean, recordatoriosActivos = true, ahora: number = Date.now(),
): string {
  const cuando = textoAvisoFecha(avisoMin);
  const fecha = new Date(fechaIso).getTime();
  if (Number.isFinite(fecha) && fecha <= ahora) return 'Esta fecha ya pasó';
  if (!recordatoriosActivos) return 'Tenés los recordatorios apagados en Perfil';
  if (notificado) return `Ya te avisamos (${cuando})`;
  const momento = fecha - avisoMin * 60_000;
  if (Number.isFinite(momento) && momento <= ahora) return `Te avisamos pronto: ya falta menos de ${cuando.replace(/ antes$/, '')}`;
  return `Te avisamos ${cuando}`;
}

/**
 * Lo mismo que hace la base (reactivar_recordatorio) al cambiar una fecha:
 * ¿sigue marcada como ya avisada? Mover la fecha a una futura la vuelve a
 * programar; cambiar solo el aviso, si el momento nuevo todavía no pasó.
 * Lo usa el modo demo para no mostrar "Te avisamos…" de algo ya avisado.
 */
export function sigueAvisado(
  antes: { fecha: string; aviso_minutos: number; notificado: boolean },
  despues: { fecha: string; aviso_minutos?: number | null },
  ahora: number = Date.now(),
): boolean {
  if (!antes.notificado) return false;
  const fecha = new Date(despues.fecha).getTime();
  const aviso = despues.aviso_minutos ?? antes.aviso_minutos;
  if (new Date(antes.fecha).getTime() !== fecha) return !(fecha > ahora);
  if (antes.aviso_minutos !== aviso) return !(fecha - Math.max(aviso, 0) * 60_000 > ahora);
  return true;
}

export function textoAviso(min: number | null | undefined): string {
  if (min == null) return 'Sin aviso';
  if (min % 60 === 0) return min === 60 ? '1 hora antes' : `${min / 60} horas antes`;
  return `${min} min antes`;
}

/**
 * Nombre corto para los bloques angostos de la grilla: las palabras largas
 * se recortan ("Fisicoquímica I" → "Fisico. I") para no partirlas a la mitad.
 */
export function abreviar(nombre: string, largo = 8): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => (p.length > largo ? `${p.slice(0, largo - 2)}.` : p))
    .join(' ');
}

/** Lo que se dibuja en una columna de la semana: una clase, o varias que se pisan juntas en un solo bloque. */
export type ItemSemana<T> =
  | ({ tipo: 'clase' } & Bloque<T>)
  | { tipo: 'varias'; clases: T[]; inicio: number; fin: number };

/**
 * Bloques de un día para la grilla de la semana. En el celular, las clases que
 * se pisan quedaban partidas en columnas tan finas que el nombre se leía en
 * pedazos (M20, auditoría externa): con `unirSolapadas` van juntas en un solo
 * bloque ("2 clases") que abre el día, donde se ven una debajo de la otra.
 */
export function bloquesDelDia<T extends ClaseHora>(clases: T[], unirSolapadas: boolean): ItemSemana<T>[] {
  const bloques = acomodarDia(clases);
  if (!unirSolapadas) return bloques.map((b) => ({ tipo: 'clase' as const, ...b }));
  const res: ItemSemana<T>[] = [];
  let grupo: Bloque<T>[] = [];
  let fin = -1;
  const cerrar = () => {
    if (grupo.length === 1) res.push({ tipo: 'clase', ...grupo[0], columna: 0, columnas: 1 });
    else if (grupo.length > 1) res.push({ tipo: 'varias', clases: grupo.map((b) => b.clase), inicio: Math.min(...grupo.map((b) => minutos(b.clase.hora_inicio))), fin });
    grupo = [];
  };
  // acomodarDia ya los deja ordenados por hora de inicio.
  for (const b of bloques) {
    if (grupo.length && minutos(b.clase.hora_inicio) >= fin) cerrar();
    grupo.push(b);
    fin = Math.max(grupo.length === 1 ? -1 : fin, minutos(b.clase.hora_fin));
  }
  cerrar();
  return res;
}

/**
 * Clases que son del plan de ahora: las de una materia de ese plan y las que
 * cargaste con un título propio. Las de una carrera o plan que dejaste siguen en la Agenda
 * con su carrera al lado, pero no cuentan para Inicio, el widget ni los choques,
 * y el servidor no las avisa (migración 20261218020000_recordatorios_clases_del_plan)
 * (A3, auditoría externa del 16/12).
 */
export function clasesDelPlan<T extends { materia_id: string | null }>(clases: T[], materiasDelPlan: Set<string>): T[] {
  return clases.filter((c) => c.materia_id == null || materiasDelPlan.has(c.materia_id));
}

/**
 * Materias cuyas clases cuentan como tuyas: las del plan a la vista y las de los otros planes de tu lista
 * de carreras (si llevás dos a la vez, cursás las dos). `planes` null: no se pudo leer la lista; cuentan
 * todas, porque es peor decir que hoy no hay clases que mostrar una de más.
 */
export function materiasQueCuentan(delPlan: ReadonlySet<string>, ajenas: { id: string; plan_id: string }[], planes: ReadonlySet<string> | null): Set<string> {
  return new Set([...delPlan, ...ajenas.filter((m) => !planes || planes.has(m.plan_id)).map((m) => m.id)]);
}

/**
 * Las clases de materias que ya aprobaste no van en la agenda: ya no las cursás
 * (pedido de Josie 18/12). Las firmadas sí siguen, porque el semestre puede no
 * haber terminado.
 */
export function sinMateriasAprobadas<T extends { materia_id: string | null }>(clases: T[], aprobadas: Set<string>): T[] {
  return clases.filter((c) => c.materia_id == null || !aprobadas.has(c.materia_id));
}
