/**
 * Cómo está el permiso de notificaciones de este celular. Sin dependencias,
 * para probarlo con node --test (auditoría externa del 16/12, B5).
 *  - concedido: llegan los avisos.
 *  - sin_pedir: todavía se puede mostrar el cartel del sistema; se pide recién
 *    cuando el estudiante activa un recordatorio, las notificaciones en Perfil
 *    o abre Avisos por primera vez.
 *  - bloqueado: el sistema ya no muestra el cartel; solo se activa desde los
 *    ajustes del teléfono.
 */
export type EstadoPermiso = 'concedido' | 'sin_pedir' | 'bloqueado';

export function clasificarPermiso(p: { status: string; canAskAgain?: boolean | null }): EstadoPermiso {
  if (p.status === 'granted') return 'concedido';
  if (p.status === 'undetermined' || p.canAskAgain !== false) return 'sin_pedir';
  return 'bloqueado';
}

/**
 * La primera vez que alguien con sesión abre Avisos se le pide el permiso,
 * una sola vez por celular: si dice que no, no se le vuelve a preguntar al
 * entrar (sí al activar un recordatorio o desde Perfil).
 */
export function debePedirAlAbrirAvisos(estado: EstadoPermiso, yaSePidio: boolean, conSesion: boolean): boolean {
  return conSesion && !yaSePidio && estado === 'sin_pedir';
}
