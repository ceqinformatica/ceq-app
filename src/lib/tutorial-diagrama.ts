/**
 * Tutorial del diagrama de correlativas. Sale la primera vez que se abre el
 * diagrama después de cada inicio de sesión (o al abrir la app). Acá solo hay
 * datos y el recordatorio en memoria, sin React, para poder probarlos.
 */

export type IconoTutorial = 'git-network-outline' | 'color-filter-outline' | 'hand-left-outline' | 'resize-outline';

/** Cómo se ve cada caja en el diagrama, para mostrarla de ejemplo en vez de describirla (auditoría externa). */
export type MuestraTutorial = 'aprobada' | 'firmada' | 'cursando' | 'pendiente' | 'recursar' | 'bloqueada' | 'optativa';

export interface PasoTutorial {
  id: string;
  icono: IconoTutorial;
  titulo: string;
  texto: string;
  /** Cajas de ejemplo con su significado, debajo del texto. */
  muestras?: readonly { tipo: MuestraTutorial; texto: string }[];
}

export const PASOS_TUTORIAL: readonly PasoTutorial[] = [
  {
    id: 'lienzo',
    icono: 'git-network-outline',
    titulo: 'Tu carrera en un solo lienzo',
    texto: 'Cada caja es una materia. Van por nivel, de arriba hacia abajo (un nivel puede ocupar más de una fila). Cada flecha va desde la correlativa hacia la materia que la pide.',
  },
  {
    id: 'estados',
    icono: 'color-filter-outline',
    titulo: 'Cómo leer los colores',
    texto: 'Así se ve cada materia en el diagrama.',
    muestras: [
      { tipo: 'aprobada', texto: 'Aprobada' },
      { tipo: 'firmada', texto: 'Firmada' },
      { tipo: 'cursando', texto: 'Cursando' },
      { tipo: 'pendiente', texto: 'Ya podés cursarla' },
      { tipo: 'recursar', texto: 'Tenés que recursarla (tres aplazos en el final)' },
      { tipo: 'bloqueada', texto: 'Te falta una correlativa' },
      { tipo: 'optativa', texto: 'Optativa sin cursar' },
    ],
  },
  {
    id: 'tocar',
    icono: 'hand-left-outline',
    titulo: 'Tocá una materia',
    texto: 'La flecha hacia arriba marca las que necesitás antes y hacia abajo, las que te habilita. Las directas van en el celeste más fuerte y, cuantos más pasos hay, más claro. Con "Ver detalles" ves las directas en una lista, por nivel.',
  },
  {
    id: 'mover',
    icono: 'resize-outline',
    titulo: 'Moverte y acercar',
    texto: 'Arrastrá con un dedo para moverte y pellizcá con dos para acercar o alejar. También tenés los botones + y −, el de ver toda la carrera y la lupa para buscar una materia por nombre.',
  },
];

let visto = false;

/** ¿Ya se mostró en esta sesión? */
export const tutorialVisto = () => visto;
export const marcarTutorialVisto = () => { visto = true; };
/** Al cerrar sesión o entrar con otra cuenta, vuelve a salir la próxima vez. */
export const reiniciarTutorial = () => { visto = false; };
