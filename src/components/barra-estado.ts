import { setStatusBarStyle } from 'expo-status-bar';
import { crearBarra } from '../lib/barra-estado';

/** Una sola para toda la app: nadie llama a setStatusBarStyle por su cuenta. */
export const barraEstado = crearBarra((e) => setStatusBarStyle(e, true));
