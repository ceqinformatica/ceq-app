/**
 * Tutorial del diagrama de correlativas. Sale la primera vez que se abre el
 * diagrama después de cada inicio de sesión (o al abrir la app). Acá solo hay
 * datos y el recordatorio en memoria, sin React, para poder probarlos.
 */

export type IconoTutorial = 'git-network-outline' | 'color-filter-outline' | 'hand-left-outline' | 'resize-outline';

export interface PasoTutorial {
  id: string;
  icono: IconoTutorial;
  titulo: string;
  texto: string;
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
    texto: 'Celeste lleno con tilde: aprobada. Borde celeste: firmada. Borde gris azulado: cursando. Borde punteado: ya podés cursarla. Gris con candado: te falta algo. Las optativas llevan la etiqueta violeta Optativa.',
  },
  {
    id: 'tocar',
    icono: 'hand-left-outline',
    titulo: 'Tocá una materia',
    texto: 'Se marca toda la rama: en celeste lo que necesitás desde el inicio y en turquesa lo que depende de ella. Si mantenés apretada una materia, la ventana separa lo que podés cursar apenas la firmás o la aprobás de lo que también espera otras materias. Al soltar, se va.',
  },
  {
    id: 'mover',
    icono: 'resize-outline',
    titulo: 'Moverte y acercar',
    texto: 'Arrastrá con un dedo para moverte y pellizcá con dos para acercar o alejar. También tenés los botones + y − y el botón de la esquina para ver toda la carrera.',
  },
];

let visto = false;

/** ¿Ya se mostró en esta sesión? */
export const tutorialVisto = () => visto;
export const marcarTutorialVisto = () => { visto = true; };
/** Al cerrar sesión o entrar con otra cuenta, vuelve a salir la próxima vez. */
export const reiniciarTutorial = () => { visto = false; };
