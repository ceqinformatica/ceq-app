import { medidasCapsula, RELLENO_CAPSULA } from './barra-flotante.ts';
/**
 * Recorrido de bienvenida: ventanitas que explican cada sección la primera
 * vez que una cuenta entra a la app. Acá solo hay datos y cálculos (sin
 * React) para poder probarlos.
 */

/** Subir este número hace que todos vuelvan a ver el recorrido (por ejemplo, si cambian mucho las secciones). */
export const VERSION_RECORRIDO = 1;

/** Clave en el celular, una por cuenta. */
export const claveRecorrido = (uid: string) => `ceq.recorrido.${uid}`;

/** Campo en los datos de la cuenta (Supabase Auth) para no repetirlo en otro celular. */
export const CAMPO_CUENTA = 'recorrido_visto';

export type Icono = 'sparkles' | 'home' | 'school' | 'calculator' | 'calendar' | 'people' | 'person-circle' | 'megaphone' | 'card' | 'chatbubbles' | 'bulb' | 'star' | 'heart' | 'notifications' | 'information-circle' | 'help-circle' | 'book';

/** Qué se resalta fuera de las pestañas: los íconos de arriba (Curie y perfil). */
export type ObjetivoCabecera = 'curie' | 'perfil';
export type FormaHueco = 'circulo' | 'redondeado';

export type PasoRecorrido = {
  id: string;
  titulo: string;
  texto: string;
  icono: Icono;
  /** Pestaña que se abre y se resalta (0 = Inicio … 4 = Facultad). Sin pestaña, la ventanita va al centro. */
  pestana?: number;
  /** Ruta que se abre antes de mostrar el paso. */
  ruta?: '/' | '/carrera' | '/firma' | '/agenda' | '/ceq';
  /** Ícono de la cabecera que se resalta (sin pestaña). */
  objetivo?: ObjetivoCabecera;
  /** Forma del hueco que encierra lo resaltado (círculo solo para los íconos de la cabecera). */
  forma?: FormaHueco;
};

export const PASOS_RECORRIDO: readonly PasoRecorrido[] = [
  {
    id: 'bienvenida',
    titulo: 'Te damos la bienvenida al Portal FCQ',
    texto: 'En un minuto te mostramos cómo usar la app. Podés saltar el recorrido cuando quieras y volver a verlo desde tu perfil.',
    icono: 'sparkles',
  },
  {
    id: 'inicio',
    titulo: 'Inicio',
    texto: 'Tu resumen del día: cuánto avanzaste en la carrera, tus clases de hoy, las próximas fechas y los avisos del CEQ. Tocá una clase o una fecha para ver su detalle.',
    icono: 'home',
    pestana: 0,
    ruta: '/',
  },
  {
    id: 'carrera',
    titulo: 'Mi carrera',
    texto: 'Tu malla completa. Para empezar, importá tu extracto del EALU o marcá varias aprobadas de una. Tocá una materia para ver su estado, sus parciales y sus finales: la app te dice qué se desbloquea y calcula tu progreso y tu promedio.',
    icono: 'school',
    pestana: 1,
    ruta: '/carrera',
  },
  {
    id: 'firma',
    titulo: 'Firma',
    texto: 'Cargá las notas de tus parciales, el Recu o la Regu y tu asistencia, y te mostramos cuánto te falta para firmar cada materia que estás cursando.',
    icono: 'calculator',
    pestana: 2,
    ruta: '/firma',
  },
  {
    id: 'agenda',
    titulo: 'Agenda',
    texto: 'Tu horario de clases y tus parciales, finales y entregas. Si el CEQ publicó el horario oficial, cargás tus clases de una desde ahí. Te avisamos antes de cada fecha, y acá también está el calendario académico de la FCQ.',
    icono: 'calendar',
    pestana: 3,
    ruta: '/agenda',
  },
  {
    id: 'ceq',
    titulo: 'Facultad',
    texto: 'Todo lo del Centro de Estudiantes y la Representación Estudiantil: avisos, tu carnet de socio, la guía de trámites, encuestas, los contactos de cada área y un buzón para mandarnos sugerencias.',
    icono: 'people',
    pestana: 4,
    ruta: '/ceq',
  },
  {
    id: 'curie',
    titulo: 'Conocé a Curie',
    texto: 'Curie es una inteligencia artificial que te ayuda con tus dudas de la FCQ: reglamentos, trámites, materias homologables y correlativas. También te dice qué clases tenés hoy y cuándo es tu próximo examen. Tocá su ícono arriba, junto a tu perfil, para preguntarle. Puede equivocarse: confirmá lo importante en Secretaría Académica.',
    icono: 'sparkles',
    ruta: '/',
    objetivo: 'curie',
    forma: 'circulo',
  },
  {
    id: 'perfil',
    titulo: 'Tu perfil',
    texto: 'Tocá el ícono de perfil arriba a la derecha para cambiar de carrera, elegir el modo oscuro, activar el desbloqueo con huella, manejar las notificaciones y ver este recorrido de nuevo.',
    icono: 'person-circle',
    ruta: '/',
    objetivo: 'perfil',
    forma: 'circulo',
  },
];

/** Pasos que se muestran: el de Curie sale solo si el asistente está encendido. */
export function pasosVisibles<T extends { id: string; objetivo?: string }>(pasos: readonly T[], asistenteActivo: boolean): T[] {
  return pasos.filter((p) => asistenteActivo || (p.id !== 'curie' && p.objetivo !== 'curie'));
}

/**
 * ¿Ya vio el recorrido? Alcanza con que lo diga el celular o la cuenta
 * (así no se repite al entrar desde otro celular).
 */
export function yaVioRecorrido(guardadoLocal: string | null | undefined, datosCuenta: unknown, version: number = VERSION_RECORRIDO): boolean {
  const local = Number(guardadoLocal);
  if (Number.isFinite(local) && local >= version) return true;
  if (datosCuenta && typeof datosCuenta === 'object') {
    const v = Number((datosCuenta as Record<string, unknown>)[CAMPO_CUENTA]);
    if (Number.isFinite(v) && v >= version) return true;
  }
  return false;
}

export type Rect = { x: number; y: number; ancho: number; alto: number };

/** Cantidad de pestañas de la barra. */
export const CANTIDAD_PESTANAS = 5;

/**
 * Medidas de la barra lateral (tablet horizontal). La cápsula de abajo se mide
 * con `medidasCapsula` (src/lib/barra-flotante.ts), la misma que usa la barra.
 */
export const BARRA = {
  /** Ancho de la barra lateral (tablet horizontal). */
  anchoLateral: 104,
  /** Dónde empieza la primera pestaña de la barra lateral (además del margen del sistema). */
  arribaLateral: 18,
  /** Distancia entre pestañas de la barra lateral y tamaño de cada una (medidos en la app). */
  pasoItemLateral: 72,
  altoItemLateral: 60,
  xItemLateral: 12,
  anchoItemLateral: 80,
};

/**
 * Dónde está la pestaña `i` en la pantalla, para resaltarla.
 * `inferior` es el margen inferior del área segura (insets.bottom); en la
 * cápsula flotante la zona coincide con la "lente" de la pestaña.
 */
export function zonaPestana(i: number, ancho: number, alto: number, opciones: { barraLateral: boolean; inferior: number; arriba: number }): Rect {
  if (opciones.barraLateral) {
    const y = opciones.arriba + BARRA.arribaLateral + i * BARRA.pasoItemLateral;
    return { x: BARRA.xItemLateral, y, ancho: BARRA.anchoItemLateral, alto: BARRA.altoItemLateral };
  }
  const c = medidasCapsula(ancho, opciones.inferior, CANTIDAD_PESTANAS);
  return {
    x: c.x + RELLENO_CAPSULA + c.anchoPestana * i,
    y: alto - c.separacion - c.alto + RELLENO_CAPSULA,
    ancho: c.anchoPestana,
    alto: c.alto - RELLENO_CAPSULA * 2,
  };
}

/**
 * Dónde va la ventanita: arriba de la pestaña resaltada (barra de abajo), a
 * su derecha (barra lateral) o en el centro. Devuelve la esquina superior
 * izquierda y el ancho; `alto` es una estimación para no salirse de la pantalla.
 * `flecha` es la posición de la flechita que apunta a la pestaña.
 */
export function posicionVentana(
  zona: Rect | null,
  ancho: number,
  alto: number,
  opciones: { barraLateral: boolean; altoVentana: number; arriba: number; /** Lo resaltado está arriba (íconos de la cabecera): la ventana va debajo. */ debajo?: boolean },
): { x: number; y: number; ancho: number; flecha: null | { lado: 'abajo' | 'izquierda' | 'arriba'; desplazamiento: number } } {
  const margen = 16;
  const anchoVentana = Math.min(ancho - margen * 2, 400);
  if (!zona) {
    return { x: (ancho - anchoVentana) / 2, y: Math.max(opciones.arriba + margen, (alto - opciones.altoVentana) / 2), ancho: anchoVentana, flecha: null };
  }
  if (opciones.debajo) {
    const centro = zona.x + zona.ancho / 2;
    const x = Math.min(Math.max(margen, centro - anchoVentana / 2), ancho - anchoVentana - margen);
    const y = Math.min(zona.y + zona.alto + 14, Math.max(margen, alto - opciones.altoVentana - margen));
    return { x, y, ancho: anchoVentana, flecha: { lado: 'arriba', desplazamiento: centro - x } };
  }
  if (opciones.barraLateral) {
    const x = zona.x + zona.ancho + 18;
    const centro = zona.y + zona.alto / 2;
    const y = Math.min(Math.max(opciones.arriba + margen, centro - 40), alto - opciones.altoVentana - margen);
    const anchoLado = Math.min(anchoVentana, ancho - x - margen);
    return { x, y, ancho: anchoLado, flecha: { lado: 'izquierda', desplazamiento: centro - y } };
  }
  const centro = zona.x + zona.ancho / 2;
  const x = Math.min(Math.max(margen, centro - anchoVentana / 2), ancho - anchoVentana - margen);
  const y = Math.max(opciones.arriba + margen, zona.y - 14 - opciones.altoVentana);
  return { x, y, ancho: anchoVentana, flecha: { lado: 'abajo', desplazamiento: centro - x } };
}
