import { Platform } from 'react-native';
import { MODO_DEMO } from '../datos/demo';
import { esVistaPrevia } from './editor-previa';

/**
 * true solo en la copia de ejemplo (modo demo) que el editor web muestra
 * dentro de un marco con ?editor=1. En cualquier otro caso la app se porta normal.
 */
export const ES_PREVIA: boolean =
  Platform.OS === 'web' && MODO_DEMO && typeof window !== 'undefined' && esVistaPrevia(window.location.search, window.self !== window.top);
