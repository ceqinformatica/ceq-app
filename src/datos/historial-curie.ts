import { almacenPersonal } from '../lib/almacen-web';
import { crearHistorialCurie } from '../lib/almacen-curie';

const historial = crearHistorialCurie(almacenPersonal);

/** La conversación abierta (ver lib/charla-curie). Se guarda sola. */
export const charlaCurie = historial.abierta;
export const guardarCharlaYa = historial.guardarYa;
export const cargarCharlasCurie = historial.cargar;
export const borrarCharlaCurie = historial.borrarUna;
export const borrarCharlasDe = historial.borrarLasDe;
export const borrarTodosLosHistorialesCurie = historial.borrarTodo;
