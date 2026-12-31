/** Las notificaciones de la versión web están en `avisos-web.web.ts`. En el celular las maneja `notificaciones.ts`. */
import type { Cuenta } from './cuenta-abierta';
import type { SituacionAvisos } from './navegador';
import type { EstadoRegistro } from './notificaciones';

export const situacionDeAvisos = (): SituacionAvisos => 'no_puede';
export async function anotarNavegador(_opciones: { pedirPermiso: boolean }): Promise<EstadoRegistro> { return 'no_disponible'; }
export async function olvidarNavegador(_miCuenta: Cuenta): Promise<void> {}
export function soltarNavegador(): void {}
export function alCambiarAvisos(_f: () => void): () => void { return () => {}; }
export function alTocarAviso(_f: (ruta: unknown, carrera: unknown) => void): () => void { return () => {}; }
