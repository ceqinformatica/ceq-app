/** Dónde y de qué tamaño está el logo en la pantalla de bloqueo: la transición de desbloqueo parte de ahí. */
export type PosicionLogo = { x: number; y: number; tamano: number };
let ultima: PosicionLogo | null = null;
export const guardarPosicionLogo = (p: PosicionLogo | null) => { ultima = p; };
export const posicionLogo = () => ultima;
