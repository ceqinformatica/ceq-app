/** En el celular no hace falta nada de esto: lo de la versión web está en `app-web.web.ts`. */
export type Instalacion = { iphone: boolean; enInicio: boolean; dentroDe: string | null };
export const INSTALACION: Instalacion = { iphone: false, enInicio: false, dentroDe: null };
export function prepararAppWeb(): () => void { return () => {}; }
export function pintarBordes(_color: string): void {}
export function useHuecoTeclado(): number { return 0; }
