import { Platform, StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Identidad visual del CEQ con el estilo de las apps de Apple: fondo gris
 * agrupado, fichas blancas sin bordes, títulos grandes en negro, el azul
 * del CEQ solo para lo que se toca (botones, enlaces, íconos) y separadores
 * finitos. Tipografía Inter con la escala de iOS. Sin verdes ni naranjas:
 * los estados se distinguen con tonos de azul y gris (la única excepción
 * es lo que habilita una materia en el Diagrama, ver `tonosRama`). Cambiar algo acá lo
 * cambia en toda la app.
 *
 * Hay dos temas (claro y oscuro). Cada color tiene dos usos:
 * - `colores.x` para texto, íconos y bordes (la "tinta").
 * - `fondos.x` para fondos y rellenos.
 * En el tema claro son casi idénticos (los rellenos claros usan el celeste exacto de la FCQ); en el oscuro, por ejemplo, `colores.marino`
 * es un celeste legible sobre fondo oscuro y `fondos.marino` sigue siendo un
 * azul marino para botones y cabeceras con texto blanco.
 *
 * Los estilos se crean con `crearEstilos(() => ({ ... }))` (no con
 * StyleSheet.create) para que se recalculen al cambiar de tema.
 */
const claro = {
  // Marca
  marino: '#1870A8',        // color principal de la web: títulos, botones, íconos
  marinoOscuro: '#0F5F94',  // texto secundario fuerte
  marinoProfundo: '#0F5F94', // fondos de cabecera y carnet
  azul: '#1870A8',          // acentos y enlaces
  azulHover: '#126599',
  cielo: '#DCEEFA',         // fondos destacados
  celeste: '#CDE7F8',
  celesteVivo: '#8FD0F3',   // detalles sobre fondo marino
  tarjeta: '#E8F4FC',       // relleno teñido de azul (íconos, avisos suaves)

  // Superficies y texto
  fondo: '#EFF7FD',         // fondo agrupado de iOS
  fondoSuave: '#F7F7FA',
  superficieBlanca: '#FFFFFF',
  texto: '#102F46',
  textoSuave: '#4F677A',
  textoTenue: '#63798B',
  linea: '#D5E4EF',         // separadores
  lineaSuave: '#DFEBF4',
  blanco: '#FFFFFF',

  // Estados (semáforo de firma, avisos)
  verde: '#1870A8',
  verdeFondo: '#E1F2FC',
  amarillo: '#3F5168',
  amarilloFondo: '#E9EEF4',
  // Aviso de riesgo (solo semáforo de firma): ámbar que se distingue del azul y del rojo
  alerta: '#A15C00',
  alertaFondo: '#FDF1DC',
  rojo: '#B23A3A',
  rojoFondo: '#FBE6E6',
  gris: '#6B7886',
  grisFondo: '#EEF2F5',

  // Alias usados por las pantallas
  primario: '#1870A8',
  primarioSuave: '#E8F4FC',
  superficie: '#E8F4FC',
  borde: '#D5E4EF',

  // Marino de marca que no cambia con el tema (texto sobre fondos blancos fijos: logo, QR, botón claro)
  marinoFijo: '#1870A8',

  // Celeste del CEQ: cabeceras y carnet (con texto blanco grande)
  celesteMarca: '#1A7BB8',

  // Diagrama de correlativas: las optativas (violeta suave). Los colores de las ramas están en `tonosRama`.
  optativa: '#6A58C7',
  optativaFondo: '#EEEAFB',

  // Franja superior de las pantallas (barra "Portal FCQ") y burbuja decorativa del título
  franja: '#CDE7F8',
  burbuja: '#E1F0FA',

  // Rellenos neutros al estilo iOS: pista de controles segmentados, chips, buscador
  relleno: '#DCECF8',
  // Segmento elegido / superficie elevada
  seleccion: '#FFFFFF',
  // Barra de pestañas (material casi opaco)
  barra: 'rgba(249, 249, 251, 0.94)',
  // Cápsula flotante de pestañas (material casi opaco: el contenido se adivina por debajo),
  // su borde finito y la "lente" gris que marca la pestaña elegida
  barraFlotante: 'rgba(255, 255, 255, 0.98)',
  bordeBarra: 'rgba(0, 0, 0, 0.06)',
  lente: '#1876AE',

  // Pantallas de acceso (portada, iniciar sesión, crear cuenta): cabecera celeste claro y marcas de regla
  cabeceraAcceso: '#C6E3F7',
  regla: '#8FBAD7',
};

type Paleta = { [K in keyof typeof claro]: string };

/** Tinta del tema oscuro: textos claros, celestes para la marca. */
const tintaOscura: Paleta = {
  marino: '#8CCDF2',
  marinoOscuro: '#B5DDF6',
  marinoProfundo: '#D0E9F9',
  azul: '#7CC3EE',
  azulHover: '#9AD2F2',
  cielo: '#D9EFFB',
  celeste: '#C6E6F8',
  celesteVivo: '#8FD0F3',
  tarjeta: '#12283A',

  fondo: '#000000',
  fondoSuave: '#0A0A0C',
  superficieBlanca: '#131B22',
  texto: '#F5F5F7',
  textoSuave: '#A1A1A8',
  textoTenue: '#7C7C83',
  linea: '#38383A',
  lineaSuave: '#1B2A37',
  blanco: '#FFFFFF',

  verde: '#7CC3EE',
  verdeFondo: '#0F2F47',
  amarillo: '#B7C3D2',
  amarilloFondo: '#1E2A37',
  alerta: '#F2B766',
  alertaFondo: '#3A2A10',
  rojo: '#F08A80',
  rojoFondo: '#3B1B19',
  gris: '#9AA8B5',
  grisFondo: '#1B2A37',

  primario: '#8CCDF2',
  primarioSuave: '#12283A',
  superficie: '#12283A',
  borde: '#38383A',
  marinoFijo: '#1879B4',
  celesteMarca: '#8CCDF2',
  optativa: '#B9AEF2',
  optativaFondo: '#2A2547',
  franja: '#112C40',
  burbuja: '#132A3D',
  relleno: '#1B2A37',
  seleccion: '#264A64',
  barra: 'rgba(22, 22, 24, 0.94)',
  barraFlotante: 'rgba(28, 28, 30, 0.98)',
  bordeBarra: 'rgba(255, 255, 255, 0.10)',
  lente: '#206894',
  cabeceraAcceso: '#163248',
  regla: '#35607F',
};

/** Fondos del tema oscuro: el marino sigue siendo marino (botones, cabeceras). */
const fondoOscuro: Paleta = {
  ...tintaOscura,
  marino: '#2878A8',
  marinoOscuro: '#126599',
  marinoProfundo: '#0F5F94',
  azul: '#2878A8',
  azulHover: '#126599',
  cielo: '#163248',
  celeste: '#1B3E58',
  celesteVivo: '#2A7FB0',
  texto: '#E4E9F1',
  verde: '#2878A8',
  amarillo: '#4A5A6E',
  rojo: '#B4453B',
  gris: '#4A5866',
  primario: '#2878A8',
  celesteMarca: '#236A94',
  alerta: '#A15C00',
  optativa: '#6A58C7',
};

/**
 * Fondos del tema claro: el celeste exacto de la FCQ (#299DE1, el del sitio oficial de la facultad)
 * para botones, tarjetas y carnet con texto blanco. El texto y los íconos siguen usando la tinta
 * (`claro`), un poco más profunda, para leerse sobre fondo claro.
 */
const fondoClaro: Paleta = {
  ...claro,
  marino: '#299DE1',
  marinoOscuro: '#1F86C4',
  marinoProfundo: '#1F86C4',
  azul: '#299DE1',
  azulHover: '#1F8BCB',
  verde: '#299DE1',
  primario: '#1776AD',
  celesteMarca: '#299DE1',
};

/** Paletas sueltas, para lo que se dibuja fuera de React (el widget del celular). */
export const paletas = { claro, oscuro: tintaOscura, fondoOscuro } as const;

export type Esquema = 'claro' | 'oscuro';
let esquema: Esquema = 'claro';

/** Tema con el que se están dibujando las pantallas. Lo fija TemaProvider. */
export function esquemaActual(): Esquema {
  return esquema;
}

/** Solo para TemaProvider (y pruebas): cambia el tema activo. */
export function fijarEsquema(e: Esquema) {
  esquema = e;
}

/** Objeto con un getter por color que devuelve el valor del tema activo. */
function vista(elegir: () => Paleta): Readonly<Paleta> {
  const o = {} as Paleta;
  for (const k of Object.keys(claro) as (keyof Paleta)[]) {
    Object.defineProperty(o, k, { enumerable: true, get: () => elegir()[k] });
  }
  return o;
}

/** Colores para texto, íconos y bordes. */
export const colores = vista(() => (esquema === 'oscuro' ? tintaOscura : claro));
/** Colores para fondos y rellenos. */
export const fondos = vista(() => (esquema === 'oscuro' ? fondoOscuro : fondoClaro));

/**
 * Como StyleSheet.create, pero los estilos se arman de nuevo (una vez por
 * tema) cuando cambia el tema. Uso: `const s = crearEstilos(() => ({ ... }))`.
 */
type Estilos = { [nombre: string]: ViewStyle | TextStyle | ImageStyle };

export function crearEstilos<T extends Estilos>(fabrica: () => T & Estilos): Readonly<T> {
  const cache: Partial<Record<Esquema, T>> = {};
  const actual = (): T => (cache[esquema] ??= StyleSheet.create(fabrica()));
  return new Proxy({} as T, {
    get: (_, k) => actual()[k as keyof T],
    has: (_, k) => k in actual(),
    ownKeys: () => Reflect.ownKeys(actual()),
    getOwnPropertyDescriptor: (_, k) => {
      const d = Reflect.getOwnPropertyDescriptor(actual(), k);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}


/** Familias de Inter cargadas en _layout.tsx (una por peso). */
export const fuentes = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

/**
 * Escala tipográfica con las proporciones de iOS (Large Title, Title,
 * Headline, Body, Footnote...). El espaciado entre letras depende del
 * tamaño: negativo en los títulos grandes y casi cero en el texto corrido.
 */
export const texto = {
  display: { fontFamily: fuentes.bold, fontSize: 35, lineHeight: 41, letterSpacing: -1.45 },
  titulo: { fontFamily: fuentes.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.45 },
  subtitulo: { fontFamily: fuentes.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  cuerpo: { fontFamily: fuentes.regular, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  cuerpoFuerte: { fontFamily: fuentes.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.25 },
  chico: { fontFamily: fuentes.regular, fontSize: 13, lineHeight: 18, letterSpacing: -0.05 },
  etiqueta: { fontFamily: fuentes.medium, fontSize: 12.5, lineHeight: 16, letterSpacing: 0.1, textTransform: 'uppercase' as const },
  numero: { fontFamily: fuentes.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
};

export const espacio = { xxs: 2, xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radio = { s: 8, m: 12, l: 21, xl: 26, pill: 9999 };

/** Sombras neutras y muy suaves, como en iOS (en las listas agrupadas casi no se ven). */
function sombra(altura: number, opacidad: number, desenfoque: number, elevacion: number): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation: elevacion, shadowColor: '#000000' },
    web: { boxShadow: `0px ${altura}px ${desenfoque}px rgba(0, 0, 0, ${opacidad})` } as ViewStyle,
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: altura },
      shadowOpacity: opacidad,
      shadowRadius: desenfoque / 2,
    },
  })!;
}

export const sombras = {
  suave: sombra(1, 0.04, 6, 1),
  media: sombra(6, 0.08, 24, 4),
  fuerte: sombra(14, 0.16, 40, 10),
};

const oscuro = () => esquema === 'oscuro';

/** Colores por estado de materia en la malla (se leen con el tema activo). */
export const coloresEstado = {
  aprobada: { get fondo() { return oscuro() ? '#0F2F47' : '#E1F2FC'; }, get borde() { return oscuro() ? '#2A7FB0' : '#9CD0EE'; }, get texto() { return oscuro() ? '#A9DAF6' : '#1879B4'; }, nombre: 'Aprobada', icono: 'checkmark-circle' },
  firmada: { get fondo() { return fondos.superficieBlanca; }, get borde() { return oscuro() ? '#5BB0DD' : '#2A8FCC'; }, get texto() { return oscuro() ? '#8CCDF2' : '#1879B4'; }, nombre: 'Firmada', icono: 'create' },
  cursando: { get fondo() { return oscuro() ? '#1A2436' : '#EEF2F7'; }, get borde() { return oscuro() ? '#8C9BAA' : '#3F5168'; }, get texto() { return oscuro() ? '#C9D3DC' : '#2E3F52'; }, nombre: 'Cursando', icono: 'time' },
  pendiente: { get fondo() { return fondos.superficieBlanca; }, get borde() { return colores.linea; }, get texto() { return colores.marino; }, nombre: 'Pendiente', icono: 'ellipse-outline' },
  bloqueada: { get fondo() { return fondos.grisFondo; }, get borde() { return oscuro() ? '#2A3642' : '#D5DEE5'; }, get texto() { return colores.gris; }, nombre: 'Bloqueada', icono: 'lock-closed' },
} as const;

/** Un tono de una rama del Diagrama: relleno de la caja, texto que se lee encima y su flecha. */
export interface TonoRama { fondo: string; texto: string; linea: string }

const tonos = (rellenos: [string, string, string, string], textos: [string, string, string, string], ultimaLinea: string): TonoRama[] =>
  rellenos.map((fondo, i) => ({ fondo, texto: textos[i], linea: i === 3 ? ultimaLinea : fondo }));
const TINTA = '#0B2436';
const RAMAS: Record<Esquema, { antes: TonoRama[]; despues: TonoRama[] }> = {
  claro: {
    antes: tonos(['#1870A8', '#4FAEE3', '#9CD0EE', '#E1F2FC'], ['#FFFFFF', TINTA, TINTA, TINTA], '#9CD0EE'),
    despues: tonos(['#C2530A', '#F0934F', '#FBC49E', '#FEE8DA'], ['#FFFFFF', TINTA, TINTA, TINTA], '#FBC49E'),
  },
  oscuro: {
    antes: tonos(['#8CCDF2', '#4F9CCB', '#2B6A92', '#1B3E58'], [TINTA, TINTA, '#FFFFFF', '#FFFFFF'], '#2B6A92'),
    despues: tonos(['#FFB27F', '#D07940', '#934E1E', '#5C341A'], [TINTA, TINTA, '#FFFFFF', '#FFFFFF'], '#934E1E'),
  },
};
/**
 * Tonos del Diagrama con una materia elegida, del más fuerte (directa) al más
 * suave (4 o más pasos): en celeste lo que se necesita antes y en naranja lo
 * que habilita: contra el celeste es el que mejor se distingue, también para
 * quien no ve bien los colores. Cada texto llega a 4,5 de contraste sobre su relleno.
 */
export const tonosRama = () => RAMAS[esquema];

/** Colores del semáforo de firma (se leen con el tema activo). */
export const coloresSemaforo = {
  verde: { get fondo() { return fondos.verdeFondo; }, get texto() { return colores.verde; }, nombre: 'Vas bien' },
  amarillo: { get fondo() { return fondos.alertaFondo; }, get texto() { return colores.alerta; }, nombre: 'En riesgo' },
  rojo: { get fondo() { return fondos.rojoFondo; }, get texto() { return colores.rojo; }, nombre: 'No alcanza' },
  sin_datos: { get fondo() { return fondos.grisFondo; }, get texto() { return colores.gris; }, nombre: 'Sin datos' },
} as const;
