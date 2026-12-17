/**
 * Espera antes del próximo reintento automático sin conexión: crece al doble
 * en cada intento (base, 2 × base, 4 × base…) hasta un tope, con un poco de
 * azar (±20 %) para que muchos celulares no vuelvan a pedir todos juntos
 * cuando vuelve la red. Función pura, para probarla con node --test.
 */
export function esperaReintento(intento: number, baseMs: number, topeMs: number, azar: () => number = Math.random): number {
  const n = Math.max(0, Math.floor(intento));
  const sinAzar = Math.min(topeMs, baseMs * 2 ** Math.min(n, 20));
  const factor = 0.8 + 0.4 * azar();
  return Math.round(Math.min(topeMs, sinAzar * factor));
}

/** Tope de espera entre reintentos automáticos: 5 minutos. */
export const TOPE_REINTENTO_MS = 5 * 60 * 1000;

/**
 * Corta una espera que nunca termina: si `p` no responde en `ms`, falla con un
 * error de red ("timeout"). El pedido de fondo puede seguir; solo se deja de esperarlo.
 */
export function conLimite<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
