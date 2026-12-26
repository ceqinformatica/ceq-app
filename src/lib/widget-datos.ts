/**
 * Lo que muestra el widget de la pantalla de inicio del celular (Android):
 * tus próximas clases y tu próximo examen. La app guarda una "instantánea"
 * chica del horario y de las fechas (sin internet ni sesión abierta el widget
 * sigue andando) y acá se calcula, para la hora de ahora, qué se ve.
 * Los feriados y asuetos se guardan aparte (son del calendario de la
 * facultad, no de la persona) y se miran con las mismas funciones que Inicio.
 * Sin dependencias de React Native para poder probarlo con node --test.
 */
import { diaLibre, isoDeFecha, soloDiasLibres, textoDiaLibre, type EventoCalendario } from './calendario.ts';

export const CLAVE_WIDGET = 'ceq.widget.v1';
/** Los feriados y asuetos del calendario académico, para el widget. */
export const CLAVE_WIDGET_LIBRES = 'ceq.widget.libres.v1';

export interface ClaseWidget {
  /** 1 = lunes … 7 = domingo. */
  dia: number;
  /** "HH:MM". */
  inicio: string;
  fin: string;
  titulo: string;
  /** "Teoría", "RP", "Laboratorio" o ''. */
  tipo: string;
  aula: string;
}

export interface FechaWidget {
  titulo: string;
  /** Fecha y hora ISO. */
  fecha: string;
  /** true si se cargó sin hora (la app la guarda a las 12:00:01). */
  sinHora: boolean;
}

export interface InstantaneaWidget {
  /** Cuándo se guardó (ms). */
  guardada: number;
  clases: ClaseWidget[];
  fechas: FechaWidget[];
}

export interface ClaseVista extends ClaseWidget {
  /** Está dando clase ahora mismo. */
  enCurso: boolean;
}

export interface ExamenVisto {
  titulo: string;
  /** "Vie 18". */
  dia: string;
  /** "En 2 días" o "Hoy". */
  cuenta: string;
  /** "08:00" o ''. */
  hora: string;
}

export interface VistaWidget {
  /** Sin sesión o sin nada cargado: se invita a abrir la app. */
  vacio: boolean;
  /** "Mié 16 dic". */
  fecha: string;
  /** Si hoy es feriado o asueto: "Feriado: Año Nuevo". Ese día no hay clases. */
  libre: string | null;
  /** Lo que queda de hoy (en curso incluida). Vacío en un feriado o asueto. */
  hoy: ClaseVista[];
  /** Si hoy no queda nada: la primera clase del próximo día con clases (saltea feriados y asuetos). */
  siguiente: { etiqueta: string; clase: ClaseWidget } | null;
  examen: ExamenVisto | null;
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const minutosDe = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** 1 = lunes … 7 = domingo. */
const diaSemana = (f: Date) => ((f.getDay() + 6) % 7) + 1;
const inicioDelDia = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate());

/** Qué tipo de dato es una instantánea válida (lo guardado puede estar roto o ser de otra versión). */
export function leerInstantanea(texto: string | null | undefined): InstantaneaWidget | null {
  if (!texto) return null;
  try {
    const o = JSON.parse(texto) as Partial<InstantaneaWidget>;
    if (!o || !Array.isArray(o.clases) || !Array.isArray(o.fechas)) return null;
    return {
      guardada: Number(o.guardada) || 0,
      clases: o.clases.filter((c) => c && typeof c.dia === 'number' && /^\d{1,2}:\d{2}$/.test(c.inicio) && /^\d{1,2}:\d{2}$/.test(c.fin)),
      fechas: o.fechas.filter((f) => f && typeof f.fecha === 'string' && !Number.isNaN(new Date(f.fecha).getTime())),
    };
  } catch {
    return null;
  }
}

/** Los feriados y asuetos guardados. Si no hay, están rotos o son de otra versión, una lista vacía: el widget muestra el horario de siempre. */
export function leerDiasLibres(texto: string | null | undefined): EventoCalendario[] {
  if (!texto) return [];
  try {
    const o = JSON.parse(texto) as Partial<EventoCalendario>[];
    if (!Array.isArray(o)) return [];
    const dia = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
    return soloDiasLibres(o.filter((e): e is EventoCalendario => !!e && typeof e.titulo === 'string' && dia(e.desde) && dia(e.hasta)));
  } catch {
    return [];
  }
}

/** "Mié 16 dic". */
export const fechaCortaWidget = (f: Date) => `${DIAS[f.getDay()]} ${f.getDate()} ${MESES[f.getMonth()]}`;

/** Cuenta regresiva sin horas: "Hoy", "Mañana", "En 5 días". */
export function cuentaDias(dias: number): string {
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  return `En ${dias} días`;
}

/** Hasta cuántos días adelante se busca la próxima clase: alcanza aunque caigan feriados tres semanas seguidas. */
const DIAS_ADELANTE = 28;

export function armarVista(snap: InstantaneaWidget | null, ahora: Date = new Date(), diasLibres: readonly EventoCalendario[] = []): VistaWidget {
  const fecha = fechaCortaWidget(ahora);
  if (!snap) return { vacio: true, fecha, libre: null, hoy: [], siguiente: null, examen: null };

  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const porHora = (a: ClaseWidget, b: ClaseWidget) => minutosDe(a.inicio) - minutosDe(b.inicio);
  const delDia = (d: number) => snap.clases.filter((c) => c.dia === d).sort(porHora);

  // El día es el del celular, el mismo que elige las clases: los dos cambian juntos a la medianoche.
  const libreEl = (f: Date) => diaLibre(diasLibres, isoDeFecha(f));
  const libreHoy = libreEl(ahora);

  const hoy: ClaseVista[] = (libreHoy ? [] : delDia(diaSemana(ahora)))
    .filter((c) => minutosDe(c.fin) > min)
    .map((c) => ({ ...c, enCurso: minutosDe(c.inicio) <= min }));

  let siguiente: VistaWidget['siguiente'] = null;
  if (hoy.length === 0) {
    for (let i = 1; i <= DIAS_ADELANTE && !siguiente; i++) {
      const f = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i);
      const clase = libreEl(f) ? undefined : delDia(diaSemana(f))[0];
      // Más allá de una semana, "Vie" solo se confundiría con este viernes: va con el número.
      if (clase) siguiente = { etiqueta: i === 1 ? 'Mañana' : i <= 7 ? DIAS[f.getDay()] : `${DIAS[f.getDay()]} ${f.getDate()}`, clase };
    }
  }

  const hoyInicio = inicioDelDia(ahora).getTime();
  const proximo = snap.fechas
    .map((f) => ({ f, t: new Date(f.fecha) }))
    // Una fecha sin hora vale todo el día; con hora, hasta que pasa.
    .filter(({ f, t }) => (f.sinHora ? inicioDelDia(t).getTime() >= hoyInicio : t.getTime() >= ahora.getTime()))
    .sort((a, b) => a.t.getTime() - b.t.getTime())[0];
  const examen: ExamenVisto | null = proximo
    ? {
        titulo: proximo.f.titulo,
        dia: fechaCortaWidget(proximo.t).split(' ').slice(0, 2).join(' '),
        cuenta: cuentaDias(Math.round((inicioDelDia(proximo.t).getTime() - hoyInicio) / 86400000)),
        hora: proximo.f.sinHora ? '' : `${String(proximo.t.getHours()).padStart(2, '0')}:${String(proximo.t.getMinutes()).padStart(2, '0')}`,
      }
    : null;

  // En un feriado se dice aunque no haya nada cargado, igual que en Inicio.
  return { vacio: snap.clases.length === 0 && !examen && !libreHoy, fecha, libre: libreHoy ? textoDiaLibre(libreHoy) : null, hoy, siguiente, examen };
}
