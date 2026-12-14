/**
 * Cuándo fue el último cambio que hizo la persona en sus datos (guardar un
 * final, un parcial, una clase…). Las pantallas que recargan al volver lo
 * miran para mostrar que se están actualizando, en vez de presentar como
 * actuales los números de antes del cambio (auditoría de Codex, S1).
 */

/** Funciones de la base que solo leen: llamarlas no cambia nada. */
const RPC_DE_LECTURA = new Set([
  'verificar_carnet',
  'resumen_admin',
  'pendientes_panel',
  'materia_en_uso',
  'listar_estudiantes',
  'buscar_estudiantes',
  'alcance_notificacion',
  // Se llama al abrir la app y en Perfil: anota el celular, no datos que se ven.
  'registrar_dispositivo',
]);

/** ¿Este pedido a la API de datos de Supabase cambia algo? */
export function esEscritura(url: string, metodo: string | undefined): boolean {
  const m = (metodo ?? 'GET').toUpperCase();
  if (m === 'GET' || m === 'HEAD') return false;
  let ruta: string;
  try {
    ruta = new URL(url).pathname;
  } catch {
    return false;
  }
  if (!ruta.startsWith('/rest/v1/')) return false;
  const rpc = /^\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(ruta);
  if (rpc) return !RPC_DE_LECTURA.has(rpc[1]);
  return m === 'POST' || m === 'PATCH' || m === 'PUT' || m === 'DELETE';
}

let ultima = 0;

export function marcarEscritura(ahora: number = Date.now()) {
  ultima = Math.max(ultima, ahora);
}

/** Momento (ms) del último cambio guardado, o 0 si no hubo ninguno. */
export const ultimaEscritura = () => ultima;
