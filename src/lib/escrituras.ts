/**
 * Cuándo fue el último cambio que hizo la persona en sus datos (guardar un
 * final, un parcial, una clase…). Las pantallas que recargan al volver lo
 * miran para mostrar que se están actualizando, en vez de presentar como
 * actuales los números de antes del cambio (auditoría de Codex, S1).
 */

/**
 * Funciones de la base que guardan algo. Es una lista de las que escriben (y
 * no de las que solo leen) para que una función de lectura nueva no prenda el
 * indicador en cada vuelta: lo peor que pasa con una de escritura que falte es
 * que no se avise. La prueba de escrituras exige clasificar cada función que
 * llama la app.
 */
export const RPC_QUE_GUARDAN: ReadonlySet<string> = new Set([
  'apelar_veto',
  'bloquear_tutor',
  'moderar_tutoria',
  'reportar_tutoria',
  'resolver_veto',
  'vetar_cuenta',
  'vetar_tutor',
  'aprobar_solicitud_carnet',
  'borrar_final',
  'borrar_historial_notificaciones',
  'borrar_parcial',
  'cambiar_estado_materia',
  'cambiar_rol',
  'cursar_semestre_opuesto',
  'deshacer_recursada',
  'guardar_asistencia',
  'eliminar_mi_cuenta',
  'guardar_clases_oficiales',
  'guardar_fechas_finales',
  'guardar_final',
  'guardar_materia_admin',
  'guardar_parcial',
  'invitar_admin',
  'poner_foto_carnet',
  'publicar_horario_clases',
  'publicar_horario_finales',
  'rechazar_solicitud_carnet',
  'recursar_materia',
  'reenviar_invitacion_admin',
  'renovar_codigo_carnet',
  'responder_invitacion_admin',
  'revocar_invitacion_admin',
  'solicitar_carnet',
  'votar',
]);

/** Funciones que solo leen, o que no cambian nada que se vea en pantalla. */
export const RPC_SIN_CAMBIOS_VISIBLES: ReadonlySet<string> = new Set([
  'alcance_notificacion',
  'apelaciones_por_revisar',
  'asistente_resumen',
  'buscar_estudiantes',
  'es_admin_original',
  'fotos_aviso_sin_uso',
  'listar_admins_originales',
  'listar_estudiantes',
  'listar_invitaciones_admin',
  'materia_en_uso',
  'mi_invitacion_admin',
  'mi_veto',
  'pendientes_panel',
  // Se llama al abrir la app y en Perfil: anota el celular, no datos que se ven.
  'registrar_dispositivo',
  'reportes_de_tutoria',
  'resumen_admin',
  'tutores_bloqueados',
  'tutorias_para_moderar',
  'tutorias_por_revisar',
  // Anota la consulta en el registro de verificaciones, que no se muestra.
  'carnet_vale_hasta',
  // La versión web: su clave y este navegador, igual que `registrar_dispositivo`.
  'clave_web_publica',
  'quitar_navegador',
  'registrar_navegador',
  'verificar_carnet',
  'vetos_para_panel',
  // Suma uno al contador de números pedidos del día, que no se muestra.
  'whatsapp_de_tutoria',
]);

/** ¿Este pedido a la API de datos de Supabase guarda algo? */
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
  if (rpc) return RPC_QUE_GUARDAN.has(rpc[1]);
  // Insertar, cambiar o borrar filas de una tabla.
  return m === 'POST' || m === 'PATCH' || m === 'PUT' || m === 'DELETE';
}

/** ¿Este pedido sube, cambia o borra un archivo? (Pedir una lista o un enlace firmado también es POST, y no.) */
export function esEscrituraDeArchivo(url: string, metodo: string | undefined): boolean {
  if (!['POST', 'PUT', 'DELETE'].includes((metodo ?? 'GET').toUpperCase())) return false;
  const ruta = /\/storage\/v1\/object\/([^/?]+)/.exec(url)?.[1];
  return ruta != null && !['sign', 'list', 'list-v2', 'info'].includes(ruta);
}

let ultima = 0;

export function marcarEscritura(ahora: number = Date.now()) {
  ultima = Math.max(ultima, ahora);
}

/** Momento (ms) del último cambio guardado, o 0 si no hubo ninguno. */
export const ultimaEscritura = () => ultima;
